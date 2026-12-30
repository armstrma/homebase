# Hosting Homebase on Supabase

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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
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
  quantity integer not null default 0,
  unit text not null default '',
  reorder_threshold integer not null default 1,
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
  cost_cents integer not null default 0,
  useful_life_years integer not null default 5,
  salvage_value_cents integer not null default 0,
  warranty_expires_at date,
  serial_number text not null default '',
  location text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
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
  notes text not null default '',
  history jsonb not null default '[]'::jsonb,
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
  assignee_ids uuid[] not null default '{}',
  current_assignee_index integer not null default 0,
  last_completed_at date,
  notes text not null default '',
  history jsonb not null default '[]'::jsonb,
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
  payment_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index idx_bills_hh_due on public.bills (household_id, next_due_at) where deleted_at is null;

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
  with check (public.is_household_member(household_id));
```

## Inventory restocking and atomic changes

These fields are optional in the local version-1 JSON backup, so v1 backups import without a migration. Map them between camelCase and the snake_case columns above.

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
   - In `subscribe(listener)`, attach a Supabase Realtime channel listening to `postgres_changes` filtered by `household_id=eq.${householdId}` and invoke `listener()`.
4. **Add Auth & Household onboarding**:
   - Wrap `HomebaseProvider` with a lightweight Auth gate using `supabase.auth.signInWithOtp` (magic link) or email/password.
   - On first sign-in, if the user has no `household_members` row, create a `households` row and an `owner` row in `household_members` (or offer to import an existing local JSON backup via `importSnapshot`).
5. **Swap the store in `src/main.tsx`**:
   - Pass `<HomebaseProvider store={supabaseStore}>` when signed in, or keep `IndexedDbDataStore` as an offline-first cache with background sync using `updated_at` and `deleted_at`.
