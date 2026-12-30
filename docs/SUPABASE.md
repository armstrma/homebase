# Hosting Homebase on Supabase

## Migration checklist

1. Create the tables for the current schema, version 5, including the version 2, version 3, version 4, and version 5 additions below.
2. Resolve duplicates before creating the unique indexes: one open grocery line per inventory item, and one active chore assignment per chore and member.
3. Keep monetary amounts as integer cents, calendar dates as `YYYY-MM-DD`, and timestamps as ISO 8601 UTC.
4. Keep `sequence` and the `previous*` undo columns on `completions` and `bill_payments` as plain columns.
5. Keep one-time bill settlement derived from bill payments; do not add a settlement column.
6. Implement `SupabaseDataStore` against the existing `DataStore` interface, including `transact` and `subscribe`, so the views do not need to change.
   - `SupabaseDataStore` must reject on failed writes and never resolve partially, because the UI relies on the rejection to report the error and keep the form open.

Homebase v1 runs completely offline in the browser using `IndexedDbDataStore`. Every entity and persistence call is already structured behind the async `DataStore` interface (`src/store/dataStore.ts`) so a `SupabaseDataStore` adapter can be plugged in with no component rewrites:

- Every record uses a client-generated UUID v4 (`id`), a `householdId` foreign key, ISO-8601 `createdAt` / `updatedAt` timestamps, and soft deletes via `deletedAt`.
- All reads and writes are asynchronous through `DataStore` (`list`, `get`, `upsert`, `softDelete`, `transact`, `subscribe`, `exportSnapshot`, `importSnapshot`).
- No component touches `localStorage` or `indexedDB` directly.

## 1. Draft Postgres Schema & RLS Policies

Run the following SQL in the Supabase SQL Editor (or save as a migration under `supabase/migrations/`):

```sql
-- Enable pgcrypto if not already enabled
create extension if not exists "pgcrypto";

-- 1. Households
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My Household',
  is_demo boolean not null default false,
  reserve_balance_cents integer check (reserve_balance_cents is null or reserve_balance_cents >= 0),
  reserve_balance_as_of date,
  reserve_inflation_percent numeric(5, 2) check (reserve_inflation_percent is null or (reserve_inflation_percent >= 0 and reserve_inflation_percent <= 100)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check ((reserve_balance_cents is null) = (reserve_balance_as_of is null))
);

-- 2. Household Members (links optional auth.users account to a household)
create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  role text not null check (role in ('owner', 'adult', 'child')) default 'adult',
  color text not null default '#1F5E4B',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_household_members_hh on public.household_members (household_id) where deleted_at is null;
create index idx_household_members_user on public.household_members (user_id) where deleted_at is null;

-- 3. Calendar Events
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null,
  date date not null,
  start_time time,
  end_time time,
  all_day boolean not null default true,
  member_id uuid references public.household_members(id) on delete set null,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_calendar_events_hh_date on public.calendar_events (household_id, date) where deleted_at is null;

-- 4. Inventory Items
create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  location text not null default '',
  quantity numeric not null default 0,
  unit text not null default '',
  reorder_threshold numeric not null default 1,
  preferred_store text not null default 'Other',
  cadence_days integer,
  last_purchased_at date,
  next_restock_at date,
  reorder_quantity numeric check (reorder_quantity is null or reorder_quantity > 0),
  restock_cycle jsonb,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_inventory_items_hh on public.inventory_items (household_id) where deleted_at is null;

-- 5. Grocery Items
create table public.grocery_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  quantity text not null default '',
  store text not null default 'Other',
  checked boolean not null default false,
  inventory_item_id uuid references public.inventory_items(id) on delete set null,
  restock_quantity numeric check (restock_quantity is null or restock_quantity > 0),
  restock_unit text,
  source text check (source in ('low-stock', 'recurring', 'low-stock-and-recurring', 'inventory')),
  restocked jsonb,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_grocery_items_hh on public.grocery_items (household_id, store) where deleted_at is null;
create unique index idx_grocery_items_open_inventory on public.grocery_items (household_id, inventory_item_id)
  where deleted_at is null and checked = false and inventory_item_id is not null;

-- 6. Capitalized Assets
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  category text not null default 'Other',
  purchase_date date not null,
  placed_in_service_date date not null,
  cost_cents integer not null default 0,
  additional_cost_cents integer not null default 0 check (additional_cost_cents >= 0),
  disposed_date date,
  useful_life_years integer not null default 5,
  salvage_value_cents integer not null default 0,
  warranty_expires_at date,
  serial_number text not null default '',
  location text not null default '',
  notes text not null default '',
  replacement_cost_cents integer check (replacement_cost_cents is null or replacement_cost_cents >= 0),
  exclude_from_reserve boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (disposed_date is null or disposed_date >= placed_in_service_date)
);
create index idx_assets_hh on public.assets (household_id) where deleted_at is null;

-- 7. Upkeep Tasks
create table public.upkeep_tasks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null,
  category text not null default 'General',
  interval_value integer not null default 1,
  interval_unit text not null check (interval_unit in ('days', 'weeks', 'months', 'years')),
  last_done_at date,
  next_due_at date not null,
  asset_id uuid references public.assets(id) on delete set null,
  supply_inventory_item_id uuid references public.inventory_items(id) on delete set null,
  supply_quantity numeric check (supply_quantity is null or supply_quantity > 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_upkeep_tasks_hh_due on public.upkeep_tasks (household_id, next_due_at) where deleted_at is null;

-- 8. Chores
create table public.chores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null,
  recurrence text not null check (recurrence in ('daily', 'weekly', 'biweekly', 'monthly')),
  next_due_at date not null,
  current_assignee_index integer not null default 0,
  last_completed_at date,
  supply_inventory_item_id uuid references public.inventory_items(id) on delete set null,
  supply_quantity numeric check (supply_quantity is null or supply_quantity > 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_chores_hh_due on public.chores (household_id, next_due_at) where deleted_at is null;

-- 9. Bills
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  payee text not null,
  amount_cents integer not null default 0,
  due_day integer not null check (due_day between 1 and 31),
  recurrence text not null check (recurrence in ('monthly', 'quarterly', 'annual', 'one-time')),
  next_due_at date not null,
  autopay boolean not null default false,
  category text not null default 'Other',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  type text not null default 'regular' check (type in ('regular', 'loan')),
  asset_id uuid references public.assets(id) on delete set null,
  loan_lender text not null default '',
  loan_principal_cents bigint,
  loan_apr numeric,
  loan_term_months integer,
  loan_first_payment_date date,
  loan_monthly_payment_cents bigint,
  loan_payment_overridden boolean not null default false,
  loan_extra_principal_cents bigint not null default 0,
  loan_balance_override_cents bigint,
  loan_balance_as_of date,
  loan_start_sequence integer not null default 0,
  loan_override_sequence integer not null default 0,
  deleted_at timestamptz,
  constraint bills_loan_terms check (coalesce(
    (type = 'regular'
      and loan_principal_cents is null and loan_apr is null and loan_term_months is null
      and loan_first_payment_date is null and loan_monthly_payment_cents is null
      and loan_balance_override_cents is null and loan_balance_as_of is null)
    or
    (type = 'loan' and recurrence = 'monthly'
      and loan_principal_cents is not null and loan_principal_cents > 0
      and loan_apr is not null and loan_apr between 0 and 1000
      and loan_term_months is not null and loan_term_months between 1 and 1200
      and loan_first_payment_date is not null
      and loan_monthly_payment_cents is not null and loan_monthly_payment_cents > 0
      and loan_extra_principal_cents >= 0
      and loan_start_sequence >= 0 and loan_override_sequence >= 0
      and (
        (loan_balance_override_cents is null and loan_balance_as_of is null)
        or (loan_balance_override_cents is not null and loan_balance_override_cents >= 0
            and loan_balance_as_of is not null)
      )),
    false)
  )
);
create index idx_bills_asset on public.bills (asset_id) where asset_id is not null;
create index idx_bills_hh_due on public.bills (household_id, next_due_at) where deleted_at is null;

-- 10. Completions (chore and maintenance history)
create table public.completions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  source_type text not null check (source_type in ('chore', 'upkeep')),
  chore_id uuid references public.chores(id) on delete cascade,
  upkeep_task_id uuid references public.upkeep_tasks(id) on delete cascade,
  done_at date not null,
  member_id uuid references public.household_members(id) on delete set null,
  note text not null default '',
  previous_next_due_at date,
  previous_last_done_at date,
  previous_assignee_index integer,
  supply_inventory_item_id uuid references public.inventory_items(id) on delete set null,
  supply_deducted numeric not null default 0 check (supply_deducted >= 0),
  sequence integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (
    (source_type = 'chore' and chore_id is not null and upkeep_task_id is null) or
    (source_type = 'upkeep' and upkeep_task_id is not null and chore_id is null)
  )
);
create index idx_completions_chore on public.completions (household_id, chore_id);
create index idx_completions_upkeep on public.completions (household_id, upkeep_task_id);
create index idx_completions_member on public.completions (member_id);
create index idx_completions_supply on public.completions (supply_inventory_item_id);

-- 11. Bill payments
create table public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bill_id uuid not null references public.bills(id) on delete restrict,
  due_date date,
  paid_at date not null,
  amount_cents integer not null,
  note text not null default '',
  previous_next_due_at date,
  sequence integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  loan_principal_cents bigint,
  loan_interest_cents bigint,
  loan_balance_cents bigint,
  deleted_at timestamptz,
  constraint bill_payments_loan_split check (coalesce(
    (loan_principal_cents is null and loan_interest_cents is null and loan_balance_cents is null)
    or (loan_principal_cents is not null and loan_interest_cents is not null
        and loan_interest_cents >= 0 and loan_balance_cents is not null and loan_balance_cents >= 0),
    false)
  )
);
create index idx_bill_payments_hh_paid on public.bill_payments (household_id, paid_at);
create index idx_bill_payments_bill on public.bill_payments (bill_id);
create unique index idx_bill_payments_due on public.bill_payments (bill_id, due_date)
  where deleted_at is null and due_date is not null;

-- 12. Chore assignees
create table public.chore_assignees (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  chore_id uuid not null references public.chores(id) on delete cascade,
  member_id uuid not null references public.household_members(id) on delete cascade,
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index idx_chore_assignees_active on public.chore_assignees (chore_id, member_id)
  where deleted_at is null;
create index idx_chore_assignees_hh on public.chore_assignees (household_id);
create index idx_chore_assignees_member on public.chore_assignees (member_id);

-- Helper function for RLS: checks whether the authenticated user belongs to a household
create or replace function public.is_household_member(target_household_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members hm
    where hm.household_id = target_household_id
      and hm.user_id = (select auth.uid())
      and hm.deleted_at is null
  );
$$;

-- Enable RLS on all tables
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.calendar_events enable row level security;
alter table public.inventory_items enable row level security;
alter table public.grocery_items enable row level security;
alter table public.assets enable row level security;
alter table public.upkeep_tasks enable row level security;
alter table public.chores enable row level security;
alter table public.bills enable row level security;
alter table public.completions enable row level security;
alter table public.bill_payments enable row level security;
alter table public.chore_assignees enable row level security;

-- Households policies
create policy "Members can view their household"
  on public.households for select to authenticated
  using (public.is_household_member(id));

create policy "Authenticated users can create a household"
  on public.households for insert to authenticated
  with check (true);

create policy "Members can update their household"
  on public.households for update to authenticated
  using (public.is_household_member(id))
  with check (public.is_household_member(id));

-- Household-scoped policies (repeat for each entity table)
create policy "Members can access household_members"
  on public.household_members for all to authenticated
  using (public.is_household_member(household_id) or user_id = (select auth.uid()))
  with check (public.is_household_member(household_id) or user_id = (select auth.uid()));

create policy "Members can access calendar_events"
  on public.calendar_events for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access inventory_items"
  on public.inventory_items for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access grocery_items"
  on public.grocery_items for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access assets"
  on public.assets for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access upkeep_tasks"
  on public.upkeep_tasks for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access chores"
  on public.chores for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access bills"
  on public.bills for all to authenticated
  using (public.is_household_member(household_id))
  with check (
    public.is_household_member(household_id)
    and (
      asset_id is null
      or exists (
        select 1 from public.assets a
        where a.id = bills.asset_id
          and a.household_id = bills.household_id
          and a.deleted_at is null
      )
    )
  );
create policy "Members can access completions"
  on public.completions for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access bill_payments"
  on public.bill_payments for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access chore_assignees"
  on public.chore_assignees for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

```

## Inventory restocking and atomic changes

These fields are optional. Version-3 backups include the current data model; version-1 and version-2 backups are upgraded on import. Map them between camelCase and the snake_case columns above.

- `inventory_items.reorder_quantity`: preferred purchase amount. If absent, the app uses 1, increasing it as needed to bring stock one unit above `reorder_threshold`.
- `inventory_items.restock_cycle`: `{ "lowHandled": boolean, "recurringHandled": "YYYY-MM-DD" | null }`. Records the low-stock and recurring-purchase cycles already added to groceries. Removing an unpurchased line therefore doesn't recreate it until a new cycle starts.
- `grocery_items.restock_quantity`, `restock_unit`, `source`: numeric purchase amount, unit, and reason the line was created. Existing grocery rows with no `inventory_item_id` remain manual.
- `grocery_items.restocked`: null, or the amount added and the previous inventory dates and cycle, used to reverse a checkout.
- Calendar entries for recurring purchases and warranty expirations are derived in `src/lib/calendar.ts`; they are not stored as calendar events.

Existing RLS policies on `inventory_items` and `grocery_items` cover the added columns.

To migrate an existing database:

```sql
alter table public.inventory_items
  add column reorder_quantity numeric check (reorder_quantity is null or reorder_quantity > 0),
  add column restock_cycle jsonb;
alter table public.grocery_items
  add column restock_quantity numeric check (restock_quantity is null or restock_quantity > 0),
  add column restock_unit text,
  add column source text check (source in ('low-stock', 'recurring', 'low-stock-and-recurring', 'inventory')),
  add column restocked jsonb;
```

Before creating the unique open-grocery index on an existing database, resolve any duplicate open grocery lines for the same inventory item.

## Schema version 2: separate history and supply links

IndexedDB version 2 keeps the original database name `homebase_db_v1` so existing browser data is upgraded in place. The same migration runs for the localStorage fallback and for imported version-1 JSON backups. It moves `UpkeepTask.history`, `Chore.history`, `Bill.paymentHistory`, and `Chore.assigneeIds` into `completions`, `billPayments`, and `choreAssignees`, removing the nested fields from parent records. Existing history and payment IDs are preserved. Version-2 snapshots must contain all eleven entity arrays. Imports are validated before any stored data is replaced.

- `completions`: `sourceType` and `sourceId` identify a chore or upkeep task. In Postgres these map to `source_type` and the corresponding `chore_id` or `upkeep_task_id`, allowing actual foreign keys. History is displayed newest first by `doneAt` (completions) or `paidAt` (payments), then `createdAt`, with `sequence` only as a local tie-breaker. `sequence` is a per-device counter and must not have a unique index. `previousNextDueAt`, `previousLastDoneAt`, and `previousAssigneeIndex` support undo and are null for migrated v1 entries. `supplyInventoryItemId` and `supplyDeducted` record the exact inventory consumed. Completions retain the inventory reference even if the routine's supply link is later cleared, so undo can return the consumed quantity.
- `billPayments`: one active payment per bill and due date. Migrated v1 payments have a null `due_date` because v1 did not store it. Soft-deleting a bill retains its payments. Undoing a payment soft-deletes that payment, allowing the same due date to be paid again. A one-time bill is settled when an active payment has the same `billId` and either a `dueDate` equal to the bill's `nextDueAt` or a null `dueDate` from version 1. Editing the date of a settled one-time bill updates that bill and its settling payment in one transaction. In Postgres, `unique (bill_id, due_date)` treats null values as distinct by default, so several migrated version-1 payments with a null `due_date` can be imported without conflict. The draft index also excludes null due dates. Settled status is derived, not stored, and needs no schema change; settled bills remain in payment history but are excluded from due items and calendar exports.
- `choreAssignees`: `position` is the zero-based rotation order. Editing a chore saves the chore and its assignment rows in one transaction.
- `upkeepTasks` and `chores`: `supplyInventoryItemId` and `supplyQuantity` default to null when absent. Deleting an inventory item clears these links; undoing the deletion restores links that have not been replaced.
- Child history and assignment rows remain stored when their parent is soft-deleted, and reappear if the parent is restored. Completions and payments are no longer truncated to the previous 50 or 60 entries.

To migrate an existing Supabase database, run the following as one transaction:

```sql
begin;

-- 10. Completions (chore and maintenance history)
create table public.completions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  source_type text not null check (source_type in ('chore', 'upkeep')),
  chore_id uuid references public.chores(id) on delete cascade,
  upkeep_task_id uuid references public.upkeep_tasks(id) on delete cascade,
  done_at date not null,
  member_id uuid references public.household_members(id) on delete set null,
  note text not null default '',
  previous_next_due_at date,
  previous_last_done_at date,
  previous_assignee_index integer,
  supply_inventory_item_id uuid references public.inventory_items(id) on delete set null,
  supply_deducted numeric not null default 0 check (supply_deducted >= 0),
  sequence integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (
    (source_type = 'chore' and chore_id is not null and upkeep_task_id is null) or
    (source_type = 'upkeep' and upkeep_task_id is not null and chore_id is null)
  )
);
create index idx_completions_chore on public.completions (household_id, chore_id);
create index idx_completions_upkeep on public.completions (household_id, upkeep_task_id);
create index idx_completions_member on public.completions (member_id);
create index idx_completions_supply on public.completions (supply_inventory_item_id);

-- 11. Bill payments
create table public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  bill_id uuid not null references public.bills(id) on delete restrict,
  due_date date,
  paid_at date not null,
  amount_cents integer not null,
  note text not null default '',
  previous_next_due_at date,
  sequence integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_bill_payments_hh_paid on public.bill_payments (household_id, paid_at);
create index idx_bill_payments_bill on public.bill_payments (bill_id);
create unique index idx_bill_payments_due on public.bill_payments (bill_id, due_date)
  where deleted_at is null and due_date is not null;

-- 12. Chore assignees
create table public.chore_assignees (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  chore_id uuid not null references public.chores(id) on delete cascade,
  member_id uuid not null references public.household_members(id) on delete cascade,
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index idx_chore_assignees_active on public.chore_assignees (chore_id, member_id)
  where deleted_at is null;
create index idx_chore_assignees_hh on public.chore_assignees (household_id);
create index idx_chore_assignees_member on public.chore_assignees (member_id);


insert into public.completions
  (id, household_id, source_type, upkeep_task_id, done_at, note, sequence, created_at, updated_at)
select (h.value->>'id')::uuid, t.household_id, 'upkeep', t.id,
       (h.value->>'doneAt')::date, coalesce(h.value->>'note', ''),
       (jsonb_array_length(t.history) - h.ordinality + 1)::integer, t.created_at, t.updated_at
from public.upkeep_tasks t
cross join lateral jsonb_array_elements(t.history) with ordinality as h(value, ordinality);

insert into public.completions
  (id, household_id, source_type, chore_id, done_at, member_id, sequence, created_at, updated_at)
select (h.value->>'id')::uuid, c.household_id, 'chore', c.id,
       (h.value->>'doneAt')::date, (h.value->>'memberId')::uuid,
       (jsonb_array_length(c.history) - h.ordinality + 1)::integer, c.created_at, c.updated_at
from public.chores c
cross join lateral jsonb_array_elements(c.history) with ordinality as h(value, ordinality);

insert into public.chore_assignees (household_id, chore_id, member_id, position)
select household_id, chore_id, member_id, (row_number() over (partition by chore_id order by first_position) - 1)::integer
from (
  select c.household_id, c.id as chore_id, a.member_id, min(a.ordinality) as first_position
  from public.chores c
  cross join lateral unnest(c.assignee_ids) with ordinality as a(member_id, ordinality)
  group by c.household_id, c.id, a.member_id
) assignments;

insert into public.bill_payments
  (id, household_id, bill_id, paid_at, amount_cents, note, sequence, created_at, updated_at)
select (h.value->>'id')::uuid, b.household_id, b.id,
       (h.value->>'paidAt')::date, (h.value->>'amountCents')::integer,
       coalesce(h.value->>'note', ''),
       (jsonb_array_length(b.payment_history) - h.ordinality + 1)::integer, b.created_at, b.updated_at
from public.bills b
cross join lateral jsonb_array_elements(b.payment_history) with ordinality as h(value, ordinality);

alter table public.upkeep_tasks
  drop column history,
  add column supply_inventory_item_id uuid references public.inventory_items(id) on delete set null,
  add column supply_quantity numeric check (supply_quantity is null or supply_quantity > 0);
alter table public.chores
  drop column history,
  drop column assignee_ids,
  add column supply_inventory_item_id uuid references public.inventory_items(id) on delete set null,
  add column supply_quantity numeric check (supply_quantity is null or supply_quantity > 0);
alter table public.bills drop column payment_history;

alter table public.inventory_items
  alter column quantity type numeric,
  alter column reorder_threshold type numeric;

alter table public.completions enable row level security;
alter table public.bill_payments enable row level security;
alter table public.chore_assignees enable row level security;

create policy "Members can access completions"
  on public.completions for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access bill_payments"
  on public.bill_payments for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "Members can access chore_assignees"
  on public.chore_assignees for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));


commit;
```

## Schema version 3: asset depreciation details

IndexedDB version 3 upgrades the same `homebase_db_v1` database in place. The localStorage fallback and imported version-1 and version-2 JSON backups run the same migrations in order. The migration also updates soft-deleted assets so that restoring them preserves the new fields.

- `placed_in_service_date` maps to `Asset.placedInServiceDate`. Existing assets default to their purchase date. Depreciation starts with this month, counted as month 1.
- `additional_cost_cents` maps to `Asset.additionalCostCents`, default 0. It includes tax, delivery, and installation. Basis is `cost_cents + additional_cost_cents`; salvage value is capped at the basis when calculating depreciation.
- `disposed_date` maps to `Asset.disposedDate`, default null. Depreciation stops after the disposal month. From this date onward, the asset remains in the asset log, but linked upkeep is hidden from Today, Calendar, and calendar exports. Summary totals exclude disposed assets.
- Monthly straight-line depreciation is derived in `src/lib/depreciation.ts`. Yearly schedule rows report the number of months counted. The final month of a full useful life brings the book value exactly to salvage value.
- Future calendar occurrences and past payments and completions are derived from existing records in `src/lib/calendar.ts`; they add no stored data. Projections extend up to 400 days from today. Payments migrated from version 1 retain a null `due_date`; the calendar displays those payments on their recorded `paid_at` date.

Existing RLS policies on `public.assets` cover the added columns. To migrate an existing version-2 database:

```sql
alter table public.assets
  add column placed_in_service_date date,
  add column additional_cost_cents integer not null default 0 check (additional_cost_cents >= 0),
  add column disposed_date date;

update public.assets set placed_in_service_date = purchase_date
  where placed_in_service_date is null;

alter table public.assets
  alter column placed_in_service_date set not null,
  add constraint assets_disposal_after_service
    check (disposed_date is null or disposed_date >= placed_in_service_date);
```

## Schema version 4: loans and bill asset references

IndexedDB version 4 upgrades `homebase_db_v1` in place. The localStorage fallback and imported version-1, version-2, and version-3 JSON backups use the same migration, including for soft-deleted bills. Existing bills become `regular`, with no loan terms and no linked asset. Version-1 through version-3 backups remain importable.

- `bills.type` maps to `Bill.type`: `regular` (default) or `loan`. Loans always recur monthly.
- The `bills.loan_*` columns map to the fields of `Bill.loan`. Regular bills have `loan = null` locally; write null for their loan term columns and reset the other loan columns to their defaults. Convert bigint values returned as strings to numbers in the adapter.
- `loan_lender`, `loan_principal_cents`, `loan_apr`, `loan_term_months`, and `loan_first_payment_date` map to `lender`, `principalCents`, `apr`, `termMonths`, and `firstPaymentDate`. APR is an annual percentage.
- `loan_monthly_payment_cents` and `loan_payment_overridden` map to `monthlyPaymentCents` and `paymentOverridden`. The monthly payment is calculated from principal, APR, and term unless overridden. `loan_extra_principal_cents` maps to `extraPrincipalCents`. `bills.amount_cents` stores the normal monthly payment plus extra principal.
- `loan_balance_override_cents` and `loan_balance_as_of` map to `balanceOverrideCents` and `balanceAsOf`. They store principal remaining at the end of that date. The next installment is the first monthly due date after it.
- `loan_start_sequence` and `loan_override_sequence` map to `startSequence` and `overrideSequence`. Payments at or before the applicable sequence do not reduce the starting or overridden balance.
- `bill_payments.loan_principal_cents`, `loan_interest_cents`, and `loan_balance_cents` map to `BillPayment.loanSplit`. They record the split and resulting balance when the payment was made. Regular payments leave them null. The difference between an actual payment and the scheduled payment changes principal. Undo soft-deletes the payment and restores the previous due date in the same transaction.
- Remaining balance, paid-off status, payoff date, interest totals, and amortization rows are derived in `src/lib/loans.ts`. Installments before a balance override are estimated from the original terms and identified as estimated. A paid-off loan generates no due dates.
- `bills.asset_id` maps to `Bill.assetId` and is an optional reference on any bill. Hard deletion of an asset sets it to null and keeps the bill. Soft deletion clears the same links atomically with the trigger below. The link does not change asset cost, depreciation, or book value, and loan interest is not capitalized. Equity on the asset detail is derived as book value minus linked loan balances.

### RLS for loans and linked bills

The existing household-scoped RLS policies also cover the added columns. The bills policy further requires any linked asset to be active and in the same household, for both inserts and updates. The soft-delete trigger is `security invoker`, so clearing bill links is subject to the caller's RLS permissions. Delete or restore an asset and its bill links in one transaction. When undoing an asset deletion, restore the asset before restoring bill links. When importing a backup, import assets before bills.

### Upgrade from version 3

New databases use the current tables in section 1 and need only the functions and trigger after the upgrade block. Run this block only for an existing version-3 database:

```sql
begin;

alter table public.bills
  add column type text not null default 'regular' check (type in ('regular', 'loan')),
  add column asset_id uuid references public.assets(id) on delete set null,
  add column loan_lender text not null default '',
  add column loan_principal_cents bigint,
  add column loan_apr numeric,
  add column loan_term_months integer,
  add column loan_first_payment_date date,
  add column loan_monthly_payment_cents bigint,
  add column loan_payment_overridden boolean not null default false,
  add column loan_extra_principal_cents bigint not null default 0,
  add column loan_balance_override_cents bigint,
  add column loan_balance_as_of date,
  add column loan_start_sequence integer not null default 0,
  add column loan_override_sequence integer not null default 0,
  add constraint bills_loan_terms check (coalesce(
    (type = 'regular'
      and loan_principal_cents is null and loan_apr is null and loan_term_months is null
      and loan_first_payment_date is null and loan_monthly_payment_cents is null
      and loan_balance_override_cents is null and loan_balance_as_of is null)
    or
    (type = 'loan' and recurrence = 'monthly'
      and loan_principal_cents is not null and loan_principal_cents > 0
      and loan_apr is not null and loan_apr between 0 and 1000
      and loan_term_months is not null and loan_term_months between 1 and 1200
      and loan_first_payment_date is not null
      and loan_monthly_payment_cents is not null and loan_monthly_payment_cents > 0
      and loan_extra_principal_cents >= 0
      and loan_start_sequence >= 0 and loan_override_sequence >= 0
      and (
        (loan_balance_override_cents is null and loan_balance_as_of is null)
        or (loan_balance_override_cents is not null and loan_balance_override_cents >= 0
            and loan_balance_as_of is not null)
      )),
    false));

alter table public.bill_payments
  add column loan_principal_cents bigint,
  add column loan_interest_cents bigint,
  add column loan_balance_cents bigint,
  add constraint bill_payments_loan_split check (coalesce(
    (loan_principal_cents is null and loan_interest_cents is null and loan_balance_cents is null)
    or (loan_principal_cents is not null and loan_interest_cents is not null
        and loan_interest_cents >= 0 and loan_balance_cents is not null and loan_balance_cents >= 0),
    false));

create index idx_bills_asset on public.bills (asset_id) where asset_id is not null;

commit;
```

For both new and upgraded databases:

```sql
create or replace function public.clear_deleted_asset_bill_links()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.deleted_at is null and new.deleted_at is not null then
    update public.bills
      set asset_id = null, updated_at = now()
      where asset_id = new.id and household_id = new.household_id;
  end if;
  return new;
end;
$$;

create trigger assets_clear_deleted_bill_links
  after update of deleted_at on public.assets
  for each row execute function public.clear_deleted_asset_bill_links();

drop policy if exists "Members can access bills" on public.bills;
create policy "Members can access bills"
  on public.bills for all to authenticated
  using (public.is_household_member(household_id))
  with check (
    public.is_household_member(household_id)
    and (
      asset_id is null
      or exists (
        select 1 from public.assets a
        where a.id = bills.asset_id
          and a.household_id = bills.household_id
          and a.deleted_at is null
      )
    )
  );
```

## 2. Steps to Add `SupabaseDataStore` + Auth

1. **Install the client**:
   ```bash
   npm install @supabase/supabase-js
   ```
2. **Configure environment variables** in `.env.local` (never commit service-role keys):
   ```env
   VITE_SUPABASE_URL=https://<project-ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<publishable-anon-key>
   ```
3. **Create `src/store/supabaseDataStore.ts`** implementing `DataStore`:
   - Map camelCase TypeScript fields to snake_case Postgres columns (or use a small mapper helper per entity).
   - In `list(entity, { includeDeleted })`, query `.from(table).select('*').eq('household_id', householdId)` and add `.is('deleted_at', null)` unless `includeDeleted` is true.
   - In `upsert(entity, record)`, call `.from(table).upsert(toRow(record))`.
   - In `softDelete(entity, id)`, call `.from(table).update({ deleted_at: now, updated_at: now }).eq('id', id)`.
   - Implement `transact(entities, fn)` with a Postgres RPC function that runs in one database transaction, uses `security invoker` (so RLS still applies), and locks the affected household rows. Do not implement it as separate upsert requests.
   - Generate groceries, check or uncheck linked grocery lines, and delete inventory or restore a deletion must each commit the grocery and inventory writes together. Apply the same rules as `src/lib/restock.ts`.
   - Completing a routine must write its completion, advance the routine, deduct any linked supply, and generate restock lines in one transaction. Paying a bill must write the payment and advance the bill together. Changing the date of a settled one-time bill must update the bill and its settling payment together. Undo reverses each action in one transaction. Apply `src/lib/activity.ts`. Deleting inventory must also clear supply links on chores and upkeep tasks. Deleting an asset must clear `bills.asset_id` and keep the bill; undoing the deletion restores links that have not since changed.
   - Map `completions.sourceId` to `chore_id` or `upkeep_task_id` according to `sourceType`. Import parent rows before child rows when restoring a backup.
   - In `subscribe(listener)`, attach a Supabase Realtime channel listening to `postgres_changes` filtered by `household_id=eq.${householdId}` and invoke `listener()`.
4. **Add Auth & Household onboarding**:
   - Wrap `HomebaseProvider` with a lightweight Auth gate using `supabase.auth.signInWithOtp` (magic link) or email/password.
   - On first sign-in, if the user has no `household_members` row, create a `households` row and an `owner` row in `household_members` (or offer to import an existing local JSON backup via `importSnapshot`).
5. **Swap the store in `src/main.tsx`**:
   - Pass `<HomebaseProvider store={supabaseStore}>` when signed in, or keep `IndexedDbDataStore` as an offline-first cache with background sync using `updated_at` and `deleted_at`.

## Schema version 5: maintenance reserve

IndexedDB version 5 upgrades `homebase_db_v1` in place. The localStorage fallback and imported version-1 through version-4 JSON backups use the same migration. Existing assets get `replacementCostCents = null` and `excludeFromReserve = false`. Households without reserve settings read them as null. Version-1 through version-4 backups remain importable; version-5 backups cannot be imported by previous app versions.

- `assets.replacement_cost_cents` maps to `Asset.replacementCostCents`. Null means the reserve study estimates replacement cost as the original cost (price plus additional costs) inflated to the replacement year.
- `assets.exclude_from_reserve` maps to `Asset.excludeFromReserve`. Excluded and disposed assets are left out of the reserve study.
- `households.reserve_balance_cents` and `reserve_balance_as_of` map to `Household.reserveBalanceCents` and `reserveBalanceAsOf`. Both are null or both are set.
- `households.reserve_inflation_percent` maps to `Household.reserveInflationPercent`. Null means the default of 3% per year.
- Reserve results (age, life used, replacement cost, fully funded amount, contributions, funded percent) are derived in `src/lib/reserve.ts` and are not stored. Linked loan balances appear for reference only and do not change the reserve math.
- `DataStore.updateHousehold` accepts the three reserve fields in addition to `name` and `isDemo`.
