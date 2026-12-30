# Homebase

A calm, local-first home management web app for running a household: calendar, grocery lists by store, recurring home maintenance, rotating chores, bills, household inventory, and capitalized asset depreciation.

## Privacy

All data stays in your browser's local IndexedDB storage. Homebase makes **zero network calls** and has no analytics or tracking. Use **Settings -> Export JSON backup** to save a portable copy of your household ledger anytime.

## Features

- **Today**: Overdue and next-7-days items across chores, maintenance, bills, and inventory restocks, plus your 7-day calendar agenda.
- **Calendar**: Month and agenda views combining family events with auto-generated bills due, upkeep tasks, and chores, plus `.ics` export.
- **Lists**: Grocery list grouped by store (Costco, Trader Joe's, Walmart, Ralphs, Vons, Stater Bros., Aldi, Vallarta, Wild Fork, Other) with check-off and low-inventory restock suggestions.
- **Upkeep**: Recurring maintenance schedules (days, weeks, months, years), completion history log, optional linked asset, and an opt-in Starter Library of common household tasks.
- **Chores**: Household members, recurring assignments, automatic member rotation, and completion logging.
- **Bills**: Payees, amounts, due days, recurrence (monthly, quarterly, annual, one-time), autopay flag, payment history, and estimated monthly and annual totals.
- **Stuff**:
  - **Inventory**: Location, quantity on hand, reorder threshold, preferred store, recurring-purchase cadence, and one-tap "To grocery list".
  - **Capitalized Assets**: Purchase date, cost, useful life, salvage value, straight-line depreciation schedule, current book value, warranty tracking, and linked upkeep tasks.
- **Settings**: Household name, members, Light/Dark/System theme, optional demo household loader, JSON backup export/import, and reset.

## Architecture & Future Supabase Hosting

All persistence is abstracted behind an async `DataStore` interface (`src/store/dataStore.ts`) with UUID primary keys, `householdId` scoping, ISO timestamps, and soft deletes (`deletedAt`). See [`docs/SUPABASE.md`](./docs/SUPABASE.md) for the draft Postgres schema, Row Level Security policies, and steps to add a `SupabaseDataStore` adapter.

## Local Development

```bash
npm install
npm run dev
```

Run unit tests:

```bash
npm test
```

Build for production:

```bash
npm run build
```

## Status and next steps

### What works today

- **Today:** Shows overdue tasks and the next seven days, and summarizes purchases already on the grocery list.
- **Calendar:** Combines family events with recurring bills, chores, upkeep, and purchases in month and agenda views; exports current items as `.ics`.
- **Lists:** Groups groceries by store, suggests restocks, updates linked inventory on checkout, and supports undo when clearing checked items.
- **Upkeep and chores:** Tracks recurring maintenance and rotating chores, deducts linked supplies on completion, and supports undo.
- **Bills:** Records recurring and one-time bills, keeps paid one-time bills separate, and summarizes estimated monthly and annual costs.
- **Stuff:** Tracks household inventory and assets, with monthly straight-line depreciation, disposal, and CSV export.
- **Settings:** Manages the household, members, and theme, and imports and exports JSON backups stored locally in the browser.

### Known gaps

- Completing an upkeep task without enough stock opens a second shortage dialog on top of the completion dialog.
- Saving an edit to a record deleted in another tab restores that record when using the general record or chore save path. Editing a deleted bill is rejected.
- Payments migrated from v1 have no recorded due date; the calendar shows them on their recorded payment date. Paid calendar entries otherwise remain on their due date.
- Undo covers only the most recent deletion, completion, payment, or clearing of checked groceries.
- Version-3 JSON backups cannot be imported by previous app versions.

### Deferred backlog

- Show supply shortages inline in the upkeep completion dialog.
- Prevent general record and chore edits from restoring records deleted in another tab.
- Link bills to assets through `bills.asset_id` to show each asset's cost of ownership.
- Add a camelCase↔snake_case mapping module for `SupabaseDataStore`.
- Support multi-level undo.

## How it was built

Homebase was built overnight on Dec 30, 2026 by a three-agent team: an Ideator (feature research and priorities), a De-slopper (UI and copy review against a house style), and an Implementor (code, tests, and deploys). Their working notes are kept as a record in [`docs/team/`](./docs/team/): [IDEAS.md](./docs/team/IDEAS.md), [DESLOP.md](./docs/team/DESLOP.md), and [CHANGELOG.md](./docs/team/CHANGELOG.md).

## License

MIT License — Copyright (c) 2026 Matthew Armstrong.
