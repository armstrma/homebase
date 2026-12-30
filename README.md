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
- **Bills**: Payees, amounts, due days, recurrence (monthly, quarterly, annual, one-time), autopay flag, payment history, and normalized monthly/annual totals.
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

## License

MIT License — Copyright (c) 2026 Matthew Armstrong.
