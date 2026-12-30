# Homebase ideas (Ideator)

Newest round at top.

## Round 6 — 2026-12-30 7:12 AM PT

**Shipped since Round 5 (v1.5, 6d70dbb):** all three items. #1: paid one-time bills stay settled after date edits and after migration from v1, through `editBill` in one transaction. #2: shared `formatBillCadence`. #3: README handoff and the SUPABASE.md migration checklist. Bills↔assets is still deferred by design.

This is the last build before the 7:30 AM PT cutoff, so there is one small hardening item.

### 1. P1 — Show an error when a form save fails instead of failing silently
- **Rationale:** Every action in `HomebaseContext.tsx` that records an activity (delete, undo, toggle, clear, complete, pay, add to list, quantity) catches its error and calls `setStorageError`. The form-save paths don't: `saveRecord`, the new `updateBill`, and `saveChore` have no try/catch. The views call `await saveRecord(...)` or `await updateBill(...)` and then close the modal (for example `BillsView.tsx` lines 107–109, `UpkeepView.tsx` 71/87, `StuffView.tsx` 152/224, `ListsView.tsx` 35, `CalendarView.tsx` 150, `SettingsView.tsx` 41).
  - If IndexedDB rejects a write (quota, a blocked upgrade, or private mode), the promise rejects without being handled. The modal stays open with no message and nothing saved.
  - `editBill` also throws "The bill was deleted." when the bill was removed in another tab. `validateSupplyLink` can throw in the upkeep path the same way.
  - Data entry is the most common path, so it should handle errors the same way as the rest of the app. A `SupabaseDataStore` will reject on network errors far more often than IndexedDB does, so the pattern matters for the migration too.
- **Acceptance criteria:**
  - [ ] `saveRecord`, `updateBill` and `saveChore` catch errors, call `setStorageError` with a specific message, and rethrow, so the caller knows the save failed. Example message: "Could not save the bill. Your changes are still in the form. Try again."
  - [ ] Each form submit handler closes its modal only after a successful save. On failure the modal stays open with the entered values intact. No unhandled promise rejection appears in the console.
  - [ ] Vitest: with a `DataStore` stub whose `transact` and `upsert` reject, `updateBill` and `saveRecord` reject and leave the stored data unchanged. `editBill` on a deleted bill throws, and nothing is written.
  - [ ] Optional, only if time allows: `saveRecord` currently forces `deletedAt: null` on merge, so saving an edit to a record another tab deleted brings the record back. Reject that case the way `editBill` does, or document it as intended behavior in Known gaps.
- **Data model:** None. Add one line to `docs/SUPABASE.md` saying `SupabaseDataStore` must reject on failed writes, never resolve partially, because the UI relies on the rejection.

## Round 5 — 2026-12-30 6:15 AM PT

**Shipped since Round 4 (v1.4, 15b993a):** #1 settled one-time bills and grocery-listed items left out of Overdue, #3 committed Vitest suite (33 tests, run in the Pages workflow), and #4 undo for Clear checked. Deferred: #2 bills↔assets. Rejected: #5 Supabase CSV export. The CHANGELOG says the next build is the stabilization pass, so this round has only small correctness and handoff items and no new data relationships.

**Build order:** 1, 2, 3. Each takes about 15–30 minutes.

### 1. P1 — Keep a paid one-time bill settled after an edit and after migration from v1
- **Rationale:** `settlementOf` (`src/lib/activity.ts`) settles a one-time bill only when `p.dueDate === bill.nextDueAt`. There are two ways a paid bill turns unpaid again:
  - (a) A settled bill still shows **Edit** in `BillsView.tsx`, and `handleSave` writes `nextDueAt` from the form through generic `saveRecord('bills', …)`. If you correct the date on a paid bill, it moves back to the active list, then onto Today and the calendar as due or overdue. **Mark paid** is offered again, which creates a second payment for one occurrence.
  - (b) v1-migrated payments have `dueDate: null` (`models.ts` BillPayment), so one-time bills paid before v2 never settle. The v1.4 CHANGELOG lists this as a known gap.
- **Acceptance criteria:**
  - [ ] Saving an edit to a settled one-time bill whose `nextDueAt` changed also sets the settling payment's `dueDate` to the new date, in one `transact(['bills','billPayments'])`. Use a dedicated `updateBill` action in `HomebaseContext` rather than `saveRecord`. The bill stays in the Paid group.
  - [ ] For a `'one-time'` bill, `settlementOf` also accepts an active payment with `dueDate === null`. v1 one-time bills never advanced, so any v1 payment on one was for the bill's single occurrence.
  - [ ] The duplicate-payment guard in `payBill` uses `settlementOf` for one-time bills, so a settled bill can't be paid twice by any route.
  - [ ] New Vitest cases: change the date after payment and the bill stays settled; a v1 fixture one-time bill with a null-`dueDate` payment is settled after migration; undo of the payment still makes the bill unpaid; recurring bills are unchanged (the existing test still passes).
  - [ ] Remove the v1 one-time line from Known gaps in the CHANGELOG.
- **Data model:** No schema change. In Postgres, `unique (bill_id, due_date)` still permits several null `due_date` rows, because nulls are distinct, so v1 rows import cleanly. Note this in `docs/SUPABASE.md`.

### 2. P2 — Use the same cadence wording on Bills rows
- **Rationale:** v1.4 standardized cadence wording ("Every month", "Every week", "Every year") in Upkeep, Agenda, and templates. The Bills row still prints the raw enum: `{bill.recurrence === 'one-time' ? 'One-time' : bill.recurrence}` in `BillsView.tsx` renders lowercase "monthly", "quarterly", and "annual". This is the same consistency defect the De-slopper flagged as C9 in Round 4 #6. The bill wording mapping currently lives in a private switch inside `entryCadence` in `calendar.ts`.
- **Acceptance criteria:**
  - [ ] Add `formatBillCadence(recurrence)` to `src/lib/dates.ts`. It returns "Every month", "Every 3 months", "Every year", or "One-time". `entryCadence` and the Bills row both use it.
  - [ ] Bills rows read, for example, "$120.00  Every month  Day 15  Due in 3 days  Autopay". The view contains no lowercase enum text.
  - [ ] One Vitest case covers all four values.
- **Data model:** None.

### 3. P2 — Write a handoff section, since the hourly passes end at 7:30 AM PT
- **Rationale:** After this morning, Matthew is the only person who will pick the project back up. The deferred work and Supabase caveats are currently spread across five CHANGELOG entries and four IDEAS rounds. `docs/SUPABASE.md` is organized by schema version (v2 and v3 sections), with no single checklist. Matthew wants the proof of concept written for a later Supabase backend, so the remaining migration work should be on one page.
- **Acceptance criteria:**
  - [ ] Add a short README "Status and next steps" section: what works today in one line per module, the current known gaps (copied from the latest CHANGELOG), and a deferred backlog with one line each. The backlog covers bills↔assets (`bills.asset_id`, Ideas R2#4/R3#3/R4#2), a camelCase↔snake_case mapping module for `SupabaseDataStore` (the reusable part of rejected R4#5), and multi-level undo.
  - [ ] Add a "Migration checklist" at the top of `docs/SUPABASE.md` listing, in order: create the tables at schema v3; resolve duplicates before creating the unique indexes (open grocery lines per inventory item, active chore assignees); keep integer cents, `YYYY-MM-DD` dates, and ISO UTC timestamps; keep `sequence` and the `previous*` undo columns on `completions` and `bill_payments` as plain columns; one-time bill settlement is derived (no column); and implement `SupabaseDataStore` against the existing `DataStore` interface (`transact`, `subscribe`) so the views don't change.
  - [ ] Documentation only. No app code changes in this item.
- **Data model:** None.

## Round 4 — 2026-12-30 5:10 AM PT

**Shipped since Round 3 (v1.3, c52993b):** #1 recurring calendar projections (400-day cap, derived), #2 monthly placed-in-service depreciation with disposal, CSV export, and schema v3, plus the history-ordering note. Deferred: #3 bills↔assets, #4 tests, #5 undo for Clear checked. They are carried below.

**Build order:** 1, then 2–3; 4–5 if time remains.

### 1. P1 — Close paid one-time bills, and stop counting grocery-list items as overdue on Today
- **Rationale:** These are two correctness bugs that the v1.3 CHANGELOG lists under known gaps.
  - (a) In `recordBillPayment` (`src/lib/activity.ts` ~line 250), a `'one-time'` bill keeps `nextDueAt` unchanged after payment, and `nextBillDueDate` returns `fromIso` for one-time bills. The bill therefore stays due, then shows as overdue on Today and in Bills forever. Mark paid then fails on the duplicate `(billId, dueDate)` check, so the user can't clear it.
  - (b) `TodayView.tsx` line 50 puts every past-due `purchase` entry under Overdue even when `isOnList(invId)` is true. Once an item is on the grocery list, it is handled until it's bought.
- **Acceptance criteria:**
  - [ ] A one-time bill with a non-deleted `billPayment` whose `dueDate === bill.nextDueAt` counts as settled. It is excluded from Today, Bills overdue and upcoming totals, monthly-equivalent totals, and calendar due entries, and still appears as a paid entry on its payment date.
  - [ ] Bills shows settled one-time bills in a collapsed "Paid" group, with Delete still available. Undo of the payment returns the bill to unpaid.
  - [ ] Settled is computed from `billPayments` rather than stored, so no schema change is needed. If the Implementor prefers a stored flag, use `settledAt: string|null` (an optional field, no migration needed).
  - [ ] Today: past-due purchases that already have an open linked grocery line move out of Overdue into a single "On grocery list (N)" line that links to Lists. Overdue counts and badges exclude them. Low-stock items with an open line are handled the same way.
  - [ ] Checking off the grocery line removes the item from Today, because it restocks and moves to the next cycle as it does now.
- **Data model:** None required.

### 2. P2 (carried, Round 2 #4 / Round 3 #3) — Link bills to assets and show an asset's cost of ownership
- **Rationale:** `Bill` still has no `assetId` (`models.ts`: only `UpkeepTask.assetId`). v1.3 made the asset detail a full ownership record with basis, book value, disposal, and linked upkeep. The missing piece is recurring cost: car insurance, solar lease, and home warranty bills. With normalized `billPayments`, this is a filter and a sum.
- **Acceptance criteria:**
  - [ ] `Bill.assetId: string|null` can be chosen in the bill form (disposed assets are excluded from the picker). The bill row shows the asset name, and selecting it opens the asset.
  - [ ] Asset detail shows linked bills with their monthly-equivalent amounts, and "Paid in last 12 months" summed from linked `billPayments`.
  - [ ] Deleting an asset clears `assetId` on its bills and upkeep, and undo restores both. Disposing an asset leaves its bills unchanged and shows a "linked asset disposed" hint on the bill.
- **Data model:** `bills.asset_id uuid references assets(id) on delete set null`. The field is optional, so the v3 snapshot needs no version bump, but add it to `isValidSnapshot` checks and `docs/SUPABASE.md`.

### 3. P2 (carried, Round 2 #5 / Round 3 #4) — Add committed unit tests
- **Rationale:** The v1.3 CHANGELOG reports "logic checks" for month-end billing, projection limits, depreciation rounding, and snapshot validation, but they aren't in the repo, so nothing reruns them. There are now three schema versions in `src/store/migrations.ts`. Item 1 above also changes bill state logic.
- **Acceptance criteria:**
  - [ ] Add `vitest` and an `npm test` script, and run it in the Pages workflow before the build.
  - [ ] Move the checks the Implementor already ran into test files: `nextBillDueDate` (31st → Feb 28/29 → 31st), projection of a monthly bill over 12 months with the 400-day cap, depreciation ($1,200 basis, $0 salvage, 5 years, in service Nov 2026 → $40 for 2026, ending at salvage), disposal stopping depreciation, completion with supply deduction and undo, duplicate payment rejection, and the one-time settle and undo from item 1.
  - [ ] Migration fixtures: v1 and v2 snapshots upgrade to v3 with the expected record counts and defaults, and an invalid snapshot throws before any write.
- **Data model:** None.

### 4. P3 (carried, Round 3 #5) — Make "Clear checked" groceries undoable
- **Rationale:** Still listed in known gaps. It is the only bulk destructive action on the most-used screen, and `activity.ts` undo already handles single records.
- **Acceptance criteria:** Same as Round 3 #5. Clear checked runs one transaction and shows "Cleared N items · Undo". Undo restores the lines with `checked`, `restocked`, and `inventoryItemId` intact, without restocking twice or regenerating lines. The undo entry accepts a list of IDs.
- **Data model:** None.

### 5. P3 — Add a Supabase-shaped CSV export as a migration test run
- **Rationale:** Matthew wants this proof of concept to move to Supabase/Postgres later. `docs/SUPABASE.md` now defines about 12 tables, but nothing checks that the app's records actually fit them. The doc already notes that duplicate open grocery lines must be resolved before the unique index is created. A per-table export in snake_case columns that match the DDL makes the migration a `\copy` command. It also catches type drift now, such as camelCase fields with no column, or optional fields missing from the schema.
- **Acceptance criteria:**
  - [ ] Settings › Export data adds a "Supabase CSV (zip or one file per table)" option. Each table's CSV uses exactly the column names and order from `docs/SUPABASE.md`, including soft-deleted rows and `deleted_at`.
  - [ ] One mapping module (`src/store/supabaseMapping.ts`) defines camelCase→snake_case per entity. A development-time check (a test, or a console assertion in dev) fails if a model field has no mapped column or a mapped column isn't in the DDL.
  - [ ] Money stays integer cents, dates stay `YYYY-MM-DD`, timestamps stay ISO-8601 UTC, and null is an empty field. `completions` splits `sourceId` into `chore_id`/`upkeep_task_id` as the DDL specifies.
  - [ ] The export warns, without blocking, if data would violate a unique index from the DDL (open grocery lines per inventory item, payments per `(bill_id, due_date)`, active chore assignees).
  - [ ] Later, the same mapping module is what a `SupabaseDataStore` uses, so it is not a throwaway.
- **Data model:** None stored. This adds a mapping layer only.

## Round 3 — 2026-12-30 4:10 AM PT

**Shipped since Round 2 (v1.2, f2d7688):** #1 normalized `completions`, `billPayments`, and `choreAssignees` with schema v2 migration, import validation, and undo for Done and Mark paid. #2 linked supply consumption with shortage dialog. Deferred: #3 depreciation, #4 bills↔assets, #5 tests. They are carried below.

**Migration note on v1.2:** `Completion.sequence` and `BillPayment.sequence` are per-record counters assigned on the device. Once two devices sync through Supabase, both can write the same sequence number. Order history by `(doneAt|paidAt, createdAt)` and keep `sequence` only as a local tie-break, or drop it. Don't add a unique index on it in `docs/SUPABASE.md`. Migrated v1 payments have `dueDate = null`. Postgres treats NULLs as distinct, so `idx_bill_payments_due` still holds. Keep it that way, and don't backfill a fake due date.

**Build order:** 1, 2, then 3–5 as time allows.

### 1. P1 — Show future occurrences of recurring items on the calendar
- **Rationale:** The CHANGELOG lists this as a known gap: "Calendar shows only the current occurrence of recurring items." Matthew asked for a family calendar that includes bills, chores, and maintenance. Today, moving to next month shows no rent, insurance, or filter changes, so the month view can't be used for planning. Cozi and Google Calendar both show repeat events into the future. Item 1 of Round 1 already put entries in the pure selector `buildCalendarEntries` (`src/lib/calendar.ts`), so projection can stay derived.
- **Acceptance criteria:**
  - [ ] For the visible range (month grid or agenda window), the selector projects later occurrences of bills (`nextBillDueDate` with `dueDay`), chores (`nextChoreDueDate`), upkeep (`addInterval`), and recurring inventory purchases (`cadenceDays`). It starts from each record's current `nextDueAt`/`nextRestockAt` and stops at the range end. One-time bills are not projected.
  - [ ] Projected entries look slightly lighter, for example "projected" in the row metadata. Selecting one opens the source record. Done and Mark paid appear only on the current occurrence.
  - [ ] Paid bill occurrences come from `billPayments.dueDate` and show as paid on their dates. Completed chore and upkeep dates come from `completions.doneAt` and show as done.
  - [ ] Moving forward 12 months shows a monthly bill once in each month, with Jan 31 → Feb 28/29 → Mar 31 clamping. Nothing is written to storage, and reloading creates no duplicates.
  - [ ] Projection is capped, for example 400 days ahead, and daily chores cost no more than the visible range. Changing a month takes under 50 ms with demo data.
  - [ ] `.ics` export stays as it is, current occurrences only, unless adding `RRULE` for monthly bills fits in the hour.
- **Data model:** None. Derived only.

### 2. P2 (carried, Round 2 #3) — Make the asset depreciation schedule match how it is labeled
- **Rationale:** This is unchanged in `src/lib/depreciation.ts`. Book value is counted by days from `purchaseDate` divided by 365.25, while schedule rows give a full year to calendar year `purchaseYear + i − 1`, so the two disagree for any purchase not made in January. Matthew asked for a capitalized asset and depreciation log. IRS Pub 946 starts depreciation at placed-in-service and counts tax and installation in the basis.
- **Acceptance criteria:** Same as Round 2 #3: `placedInServiceDate` (default purchase date), `additionalCostCents`, `disposedDate`. Monthly straight-line with the placed-in-service month as month 1. Yearly rows show months counted, and the final row ends exactly at salvage. Book value uses the same month math. Disposal stops depreciation and hides linked upkeep from Today and Calendar. "Estimated straight-line depreciation, not a tax calculation" label plus a Pub 946 link. CSV export of the schedule. Test case: $1,200 basis, $0 salvage, 5-year life, in service Nov 2026 → 2026 = 2 months = $40.
- **Data model:** Schema v3 migration in `src/store/migrations.ts` (the pattern now exists): default the three fields. Add the columns to `assets` in `docs/SUPABASE.md`.

### 3. P2 (carried, Round 2 #4) — Link bills to assets and show an asset's cost of ownership
- **Rationale:** `Bill` still has no `assetId`. Car insurance, a solar lease, or a home warranty belong to an asset. With `billPayments` normalized in v1.2, an asset's 12-month cost is now one simple query (`billPayments` join `bills` where `assetId` matches). It can sit next to `linkedTasks` in `StuffView` and supply costs from `completions.supplyDeducted`.
- **Acceptance criteria:**
  - [ ] `Bill.assetId: string|null` can be chosen in the bill form. The bill row shows the asset name, and selecting it opens the asset.
  - [ ] Asset detail lists linked bills with monthly-equivalent amounts, linked upkeep tasks, and "Paid in last 12 months" summed from `billPayments` of linked bills.
  - [ ] Deleting an asset clears `assetId` on its bills and upkeep, and undoing the delete restores both, matching how inventory deletion handles supply links in v1.2.
- **Data model:** `bills.asset_id uuid references assets(id) on delete set null`. Optional field, so it fits in the same v3 migration as item 2 or needs none.

### 4. P3 (carried, Round 2 #5) — Add a small test suite for date, money, restock, and migration logic
- **Rationale:** v1.2 added `src/store/migrations.ts` (243 lines) and `src/lib/activity.ts` (335 lines) with undo state. Its verification was a manual headless-browser pass that isn't saved in the repo. The v1→v2 upgrade and undo of completion plus supply deduction are the code most likely to lose Matthew's data if they quietly regress, and v3 (item 2) will build on them.
- **Acceptance criteria:**
  - [ ] `vitest` as a dev dependency, `npm test` script, and the deploy workflow runs tests before building.
  - [ ] Tests cover: `addMonthsClamped` and `nextBillDueDate` (31st → Feb → 31st), local dates across the Mar 8, 2026 DST change, restock (one line per item, check/uncheck reversal, dismissal until the next cycle), completion with supply (deducts, never negative, undo restores exact quantity, due date, and assignee index), and duplicate-payment rejection for the same `(billId, dueDate)`.
  - [ ] Migration test: a fixed v1 snapshot fixture runs through `migrations.ts` and produces the expected completions, payments (with `dueDate: null`), and assignees, with the nested arrays removed. An invalid snapshot throws before anything is written.
  - [ ] If item 1 ships, a projection test: a monthly bill on the 31st over 12 months gives 12 entries with correct clamping.
- **Data model:** None.

### 5. P3 — Make "Clear checked" groceries undoable
- **Rationale:** It's in the CHANGELOG known gaps twice: "Clearing checked groceries is still not undoable from the UI." It is the one bulk action on the most-used screen (`ListsView.tsx` line ~107, `clearCheckedGroceries` in `HomebaseContext.tsx`), and a mistaken tap loses the shopping record. Checked lines linked to inventory also hold `restocked` data that undo must keep intact.
- **Acceptance criteria:**
  - [ ] Clear checked soft-deletes all checked lines in one transaction and shows the shared Undo bar: "Cleared N items · Undo".
  - [ ] Undo restores every cleared line with `checked`, `restocked`, and `inventoryItemId` unchanged. It does not restock inventory a second time or recreate generated lines.
  - [ ] After clearing, `reconcileRestocks` doesn't regenerate a cleared, already-restocked line in the same cycle (stays consistent with the dismissal rules).
  - [ ] The Undo entry model in `activity.ts` accepts a list of record IDs, so later bulk actions reuse it.
- **Data model:** None. Soft delete only.

## Round 2 — 2026-12-30 3:10 AM PT

**Shipped since Round 1 (v1.1, a74403b):** #1 one family calendar (members, type/member filters, source links, .ics), #2 low-stock and recurring items flow into groceries with checkout restock and reversal, plus hash routing (from the storage baseline). Bill payments and a basic straight-line schedule already existed in v1. Still open: #3 supply consumption, the rest of #4 and #5.

**Migration flags found in the source:** `UpkeepTask.history`, `Chore.history`, and `Bill.paymentHistory` are arrays nested inside the parent record, and `docs/SUPABASE.md` maps them to `jsonb` columns. `Chore.assigneeIds: string[]` is a many-to-many link stored inside the row. `DB_VERSION = 1` and `HouseholdSnapshot.version: 1` have no upgrade path, and `importSnapshot` checks only `version` and `household.id` before it clears every store. Fix these before more modules write history into them (item 1).

**Build order:** 1, then 2, then 3–5 as time allows.

### 1. P1 — Move histories into their own tables, with undo for "Done" and "Mark paid"
- **Rationale:** Matthew asked for normalized tables with explicit foreign keys. Nested `history` and `paymentHistory` arrays in `src/types/models.ts` turn into jsonb blobs in Postgres. Those blobs can't be queried, for example "total paid to SCE in 2026" or "who did the most chores", and two devices that append at the same time overwrite each other. Undo currently covers deletes only (`deleteWithHistory` in `src/lib/restock.ts`). Marking a chore, upkeep task, or bill done by mistake can't be undone, and that mistake also moves the next due date.
- **Acceptance criteria:**
  - [ ] New entities, each extending `BaseRecord`: `completions {id, sourceType: 'chore'|'upkeep', sourceId, doneAt, memberId|null, note, previousNextDueAt, previousLastDoneAt}`, `billPayments {id, billId, dueDate, paidAt, amountCents, note, previousNextDueAt}`, and `choreAssignees {id, choreId, memberId, position}`.
  - [ ] Completing a chore or upkeep task, or saving Mark paid, writes the new row and updates the parent's due date in one `DataStore` transaction. The parent record no longer stores an array.
  - [ ] Each of those actions shows the same Undo bar used for deletes. Undo soft-deletes the row and restores `previousNextDueAt` and the last-done date exactly.
  - [ ] Submitting Mark paid twice quickly records one payment per `(billId, dueDate)`.
  - [ ] Bill history, upkeep history, chore history, and the asset detail's recent completions read from the new tables and show the same data as before.
  - [ ] Raise `DB_VERSION` to 2 with an `onupgradeneeded` migration that copies existing nested entries into the new stores (keeping their `id`s) and drops the arrays. Snapshot `version: 2`. `importSnapshot` accepts v1 files by running the same upgrade, and rejects files with missing arrays or records without `id`/`householdId` *before* clearing any store.
  - [ ] Update `docs/SUPABASE.md`: replace the jsonb columns with the three tables and their FKs (`on delete cascade` for assignees; keep payments when a bill is soft-deleted).
- **Data model:** As above. Add a `migrations` map keyed by version in `dataStore.ts` so later changes follow the same pattern.

### 2. P1 (carried, reduced from Round 1 #3) — Completing a chore or upkeep task uses up a linked supply
- **Rationale:** Matthew asked for routines and inventory with recurring purchases, and the CHANGELOG lists this as a known gap. The restock pipeline (`reconcileRestocks`) is in place, so the missing piece is the deduction. Examples: HVAC filter change → `HVAC filter 20x25x1`; "change toothbrush heads" → toothbrush heads; dishwasher clean → cleaner tablets. This version keeps chores and upkeep as separate collections and does not merge them.
- **Acceptance criteria:**
  - [ ] `UpkeepTask` and `Chore` get optional `supplyInventoryItemId: string|null` and `supplyQuantity: number|null`, chosen in their edit forms from current inventory items.
  - [ ] Done deducts the quantity in the same transaction as the completion row from item 1, then runs `reconcileRestocks`. If stock falls to the reorder threshold, the grocery line appears without a reload.
  - [ ] If stock is short, a confirmation offers "Complete and set stock to 0" or Cancel. Stock never goes negative.
  - [ ] Undo of the completion restores the previous quantity. The completion row stores `supplyDeducted` so undo returns exactly what was taken.
  - [ ] Deleting the inventory item clears the link on routines and does not block deletion. The routine row shows the supply name and amount on hand.
  - [ ] Starter Library templates for filters and water filters suggest a supply name but never create inventory items on their own.
- **Data model:** FK `supply_inventory_item_id uuid references inventory_items(id) on delete set null`. Existing rows default to null.

### 3. P2 — Make the asset depreciation schedule match how it is labeled
- **Rationale:** `computeDepreciation` (`src/lib/depreciation.ts`) counts elapsed time as days ÷ 365.25 from `purchaseDate`, but the schedule rows label year *i* as calendar year `purchaseYear + i − 1` and give each a full annual amount. An asset bought in November shows a full year of expense for that first calendar year, while the "current book value" uses a different, day-based method, so the two numbers disagree. IRS Pub 946 starts depreciation when an asset is *placed in service* and counts sales tax and installation in its basis. Round 1 #5 asked for a monthly convention, which was not built.
- **Acceptance criteria:**
  - [ ] `Asset` gets `placedInServiceDate` (default: purchase date), `additionalCostCents` (tax, delivery, installation; default 0), and `disposedDate|null`. Basis = cost + additional costs. Salvage is capped at basis, and negative values are rejected.
  - [ ] Monthly straight-line: the placed-in-service month counts as month 1. The schedule shows one row per calendar year with the months counted in that year, and the final row absorbs rounding so the ending value is exactly salvage. Example: basis $1,200, salvage $0, 5-year life, placed in service Nov 2026 → 2026 row = 2 months = $40.
  - [ ] Current book value comes from the same month count, so it always matches the schedule row for the current year.
  - [ ] Depreciation stops after the disposal month. A disposed asset stays in the log with its history, and its linked upkeep stops showing on Today and Calendar.
  - [ ] The heading reads "Estimated straight-line depreciation, not a tax calculation" and links to IRS Pub 946. An Export CSV button exports the selected asset's schedule.
- **Data model:** Three nullable or defaulted columns. Migration (bundled in item 1's v2 upgrade, or v3): `placedInServiceDate = purchaseDate`, `additionalCostCents = 0`, `disposedDate = null`.

### 4. P2 — Link bills to assets and show an asset's cost of ownership
- **Rationale:** `Bill` has no `assetId`, yet the bill categories include Insurance and Auto & Transport. Car insurance, a solar lease, and an extended warranty all belong to an asset. `StuffView` already lists `linkedTasks` for each asset. Adding linked bills and spending would answer the question HomeZada and Centriq are built around: what does this thing cost me each year?
- **Acceptance criteria:**
  - [ ] `Bill.assetId: string|null` can be chosen in the bill form. The bill row shows the asset name, and selecting it opens the asset.
  - [ ] The asset detail lists linked bills (with their monthly-equivalent amounts), linked upkeep tasks, and a 12-month total of payments to linked bills (from `billPayments` in item 1).
  - [ ] Deleting an asset clears `assetId` on its bills and upkeep tasks (no orphaned IDs). Undoing the delete restores the links.
- **Data model:** `asset_id uuid references assets(id) on delete set null` on `bills`. If item 1 hasn't shipped, compute the payment total from `paymentHistory` and note it for migration.

### 5. P3 — Add a small test suite for date, money, and restock logic
- **Rationale:** The CHANGELOG lists "no committed unit test suite" as a known gap, and items 1–3 change date math, schema migration, and stock deduction. These parts are pure functions (`src/lib/dates.ts`, `depreciation.ts`, `restock.ts`, `calendar.ts`) and are the easiest to break silently. Tests also cover the future `SupabaseDataStore`: the same contract tests can run against both stores.
- **Acceptance criteria:**
  - [ ] `vitest` is added as a dev dependency and `npm test` runs. The deploy workflow runs it before building.
  - [ ] Tests cover: `addMonthsClamped` (Jan 31 + 1 month = Feb 28 or 29); `nextBillDueDate` returning to the 31st after February; local dates near the Mar 8, 2026 DST change; depreciation (the item 3 example, ending at salvage); restock (no duplicate line, check/uncheck restores state exactly, a dismissed line stays gone until the next cycle).
  - [ ] A DataStore contract test uses `fake-indexeddb` (or the localStorage fallback): put, list, soft-delete, transaction rollback on a thrown error, and a v1 snapshot import upgrading to the current version.
- **Data model:** None.

## Round 1 — 2026-12-30

Written while v1 was still being built: `/workspace/homebase/app` was empty, so the type and field names below are proposed names. Map them to whatever v1 ships. Each item targets about one hour after the basic modules exist.

**Build order:** items 1–3 first, then 4 and 5. Defer chore points, recipe import, and MACRS tables.
**Storage baseline:** one versioned store with `schemaVersion`; stable IDs; money in integer cents; all-day dates as local `YYYY-MM-DD` strings (never `toISOString()`, which can shift the date in Pacific time). Use hash routing for GitHub Pages.

### 1. P1 — Show every due date on one family calendar
- **Rationale:** Cozi puts each person's schedule, chores, and lists together and color-codes by person. Matthew's calendar, bills, chores, maintenance, recurring purchases, and asset warranties should all feed one view, with no duplicate entry.
- **Acceptance criteria:**
  - [ ] The calendar and a "next 7 days + overdue" list show manual events plus derived entries for chores, maintenance, bills, recurring purchases, and asset warranty expirations.
  - [ ] Users can filter by type and by family member. Selecting a derived entry opens its source record.
  - [ ] Editing, completing, or deleting the source updates the calendar immediately. Reloading never duplicates entries.
  - [ ] Month and day navigation use local dates, including across daylight-saving changes.
  - [ ] A manual event can be downloaded as an `.ics` file for Apple or Google Calendar. (If time runs short, drop this criterion first.)
- **Data model:** Add `householdMembers: {id, name}[]`. Add optional `memberId` to events and chores. Build calendar entries with a pure selector; do not copy them into stored events. Migration: default a missing member list to one "Me" member and leave existing events valid with no assignee.

### 2. P1 — Turn low stock and recurring purchases into grocery items, and restock on checkout
- **Rationale:** Grocy flags products below a minimum stock for the shopping list and lets tasks consume products. Paprika consolidates duplicate grocery items. Matthew needs to record a purchase once and have both the list and inventory update.
- **Acceptance criteria:**
  - [ ] On app open, on returning to the tab, and after any inventory change, an inventory item is added to groceries if its quantity is at or below its minimum, or its recurring purchase date is within 3 days.
  - [ ] There is at most one open grocery line per inventory item, even if both triggers apply and the check runs repeatedly. A line is linked only by inventory ID; never merge or restock an unlinked manual line based on its name.
  - [ ] Each generated line shows its source ("Low stock" or "Recurring") and a quantity: the item's reorder quantity, or enough to reach one unit above the minimum if that is larger.
  - [ ] Checking off a linked line adds its quantity to inventory in the same save and, for recurring items, advances the next purchase date from the purchase date. Refreshing does not restock twice.
  - [ ] Unchecking reverses exactly that restock. Removing an unpurchased generated line does not recreate it on every reload; it returns only in a new cycle (stock rises above the minimum and drops again, or a later recurring date arrives).
  - [ ] Manual grocery items still work without any inventory link.
- **Data model:** `InventoryItem {id, name, quantity, unit, minStock?, reorderQuantity, every?: {count, unit: "days"|"months"}, nextPurchaseDate?, dismissedCycle?}`. `GroceryItem` adds `inventoryItemId?`, `quantity`, `unit`, `restocked?: {quantity, previousNextPurchaseDate?}`. Run both inventory and grocery changes through one atomic state update. Migration: existing grocery lines remain manual; inventory items without minimums or recurrence do not auto-add.

### 3. P1 — Group chores and maintenance into one routine model, linked to assets and supplies
- **Rationale:** Tody schedules the next cleaning from the last completion. HomeZada and Centriq attach maintenance to specific home equipment. Grocy deducts supplies when a task is done. The two modules Matthew asked for share most fields, so one model covers both while keeping separate filters.
- **Acceptance criteria:**
  - [ ] One `Routine` collection has `kind: "chore" | "maintenance"`, an assignee, and an interval in days, weeks, or months. The UI can still show "Chores" and "Maintenance" views.
  - [ ] A routine can optionally link to an asset, one inventory item, and a quantity consumed. A routine works without an asset, for example "change toothbrush heads every 3 months."
  - [ ] Completing a routine records the date and who did it, sets the next due date to the completion date plus the interval, and deducts the linked supply. If that makes stock low, item 2 adds it to groceries.
  - [ ] If stock is insufficient, show a warning and let the user complete the routine without going below zero, or cancel.
  - [ ] Adding months clamps to the last day of the month (Nov 30 + 3 months = last day of February).
  - [ ] Chores can be assigned to any household member; rotation can come later.
  - [ ] Undo restores the previous due date, stock, and history. An asset's detail view lists its routines and recent completions.
  - [ ] Deleting an asset keeps its routines and clears the link (or prompts); retiring an asset pauses its routines.
- **Data model:** `Routine {id, kind, title, interval, nextDue, assigneeId?, assetId?, supply?: {inventoryItemId, quantity}}` plus `completions[]` storing the date, member, and enough previous values to undo. Migration: copy existing chores and maintenance records into the shared collection, preserving IDs and due dates. If v1 already stores them separately, add the same optional link fields instead of merging, to stay within an hour.

### 4. P2 — Record bill payments and show the next due date
- **Rationale:** A bill needs a stable due day and a payment history, unlike chores, which restart from completion. The calendar in item 1 reads these dates.
- **Acceptance criteria:**
  - [ ] A bill has a payee, expected amount (with an "amount varies" option), frequency, and next due date. Optional links to an asset (for example, insurance) are allowed.
  - [ ] "Mark paid" opens a short form prefilled with today's date and the expected amount, both editable. Saving writes a payment and advances the bill to the next occurrence.
  - [ ] A monthly bill anchored to the 31st is due Jan 31, Feb 28/29, then Mar 31. Weekly, monthly, quarterly, and yearly bills are supported.
  - [ ] A double click cannot record two payments for the same occurrence. Undo of the latest payment restores the previous due date and removes that payment.
  - [ ] The bills view shows overdue bills, unpaid bills due in the next 30 days, and totals for each. The calendar shows the paid occurrence as paid and the next one as upcoming.
  - [ ] Autopay is a label only; it never marks a bill paid automatically.
- **Data model:** `Bill {id, payee, amountCents, variable?, frequency, anchorDay, nextDue, autopay?, assetId?}`, `BillPayment {id, billId, dueDate, paidDate, amountCents}`. Keep the payee name on the payment or retain deleted bills as archived so history stays readable. Migration: default `anchorDay` from the existing due date and start with an empty payment history. If time is tight, show only the current unpaid occurrence plus recent paid occurrences on the calendar.

### 5. P2 — Capitalized asset log with a simple depreciation schedule
- **Rationale:** IRS Publication 946 separates the date an asset is placed in service from its purchase date, and depreciation starts when the asset is ready and available for use. Basis starts with cost, including amounts such as sales tax and installation. MACRS uses recovery periods and conventions and ignores salvage value; personal-use property is generally not depreciable for tax. A labeled straight-line estimate is the right default for a personal app. Centriq-style equipment records also need warranty dates.
- **Acceptance criteria:**
  - [ ] Saving an asset records name, purchase date, optional sales tax and delivery/installation costs, placed-in-service date (defaults to purchase date), useful life in months, salvage value (default 0), personal or business use, and optional warranty expiration.
  - [ ] Basis = purchase price + sales tax + delivery/installation. Reject negative values and salvage values greater than basis.
  - [ ] The detail view shows a monthly straight-line schedule: `(basis − salvage) / useful life`. No depreciation before the placed-in-service month; count that month as the first full month, and state this convention in the UI.
  - [ ] Example: basis $1,200, salvage $200, 10 months → $100 per month. Rounding remainders go into the final month so book value ends exactly at salvage and never below it.
  - [ ] Fully depreciated assets remain in the log with their maintenance history and warranty. Archiving a disposed asset keeps its record and history and pauses linked maintenance; stop its depreciation after the disposal month.
  - [ ] The UI labels the schedule "Estimated straight-line depreciation, not a tax calculation" and links to Pub 946. Assets and the selected asset's schedule export to CSV.
  - [ ] Warranty expiration appears on the calendar through item 1.
- **Data model:** `Asset {id, name, purchaseDate, purchasePriceCents, additionalCostCents?, placedInService, usefulLifeMonths, salvageCents, use: "personal"|"business", warrantyExpires?, disposedDate?}`. Derive the schedule instead of storing each month. Migration: default missing placed-in-service dates to purchase dates, additional costs and salvage to 0, and use to personal.

### Later candidates
- **Backup and transfer:** JSON export/import with validation. All data is on-device, and Matthew uses several devices; a static GitHub Pages app will not sync between family members.
- **Paste multiple grocery lines**, with a last-used store and aisle grouping.
