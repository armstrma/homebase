# Homebase changelog (Implementor)

Newest at top.

## v1.9 — Dec 30, 2026 (Deleted-record edits and inline supply shortages)

- Editing a deleted or missing record is rejected across all record and chore save paths. General edits now check and write in one transaction.
- The Upkeep completion dialog shows supply shortages inline, with the same cancel and confirm actions. Completions started elsewhere keep the existing shortage dialog.
- No data-model or schema change.
- Verification: Production build passed; all 74 Vitest tests passed, including 10 new tests.

## v1.7 — Dec 30, 2026, 8:04 AM PT (Readable More sheet and navigation icons)

- **Fix:** The More sheet reused `.sidebar-btn`, whose styles only applied at widths of 768px and above. On phones, its buttons fell back to native browser styling. Chores, Bills, Stuff, and Settings are now full-width, 52px-tall list rows using the app's light and dark theme colors, with the current section highlighted.
- **Buttons:** Reviewed all 103 button elements in the source. The More sheet was the only place falling back to native button defaults. Added a global reset and themed fallback styles, and matched native form controls to the selected theme.
- **Navigation:** Added 20px inline SVG line icons with a 1.5 stroke to the bottom tab bar, More sheet, mobile subnavigation, mobile Settings button, and desktop sidebar. Text labels remain. Icons are muted gray when inactive and use the existing accent color when active.
- **Verification:** Production build passed; all 46 Vitest tests passed. Headless Chrome checked all eight sections with empty and sample data at 390px and 1280px in light and dark mode, plus a 320px mobile check. All four More sheet rows opened their sections. No console errors, horizontal overflow, or visible button text below 4.5:1 contrast.

## v1.6 — Dec 30, 2026, 7:42 AM PT (Final stabilization and polish)

- **Commit:** 3497a7a. GitHub Actions deploy run 52783283520 succeeded; https://armstrma.github.io/homebase/ returned HTTP 200 and served the new build (`index-pKNtFeco.js` and `index-f0NbOKlV.css`).
- **Shipped:**
  - Failed record, bill, and chore saves show a specific error, including inside the open dialog. Forms stay open with their entered values and close only after a successful save; submit handlers handle the rejection.
  - Added tests for rejected saves and for editing a deleted bill. Documented in docs/SUPABASE.md that `SupabaseDataStore` must reject failed writes and never resolve partially.
  - Removed doubled calendar cell borders and the redundant rule under page headers; reduced page header bottom margin to 16px.
  - Chore rows now say "{name} is next", "Last done {date}" (omitting the current year), and "No one assigned".
  - The Calendar dialog always shows Start time and End time, disables them for all-day events, and still saves null times for those events.
  - Removed redundant starter-library and inventory help text; shortened the Chores label to "Assignees" and renamed the inventory label to "Minimum reorder quantity (optional)".
  - Updated README known gaps and deferred backlog. No new features and no data-model or schema change.
- **Accepted:**
  - IDEAS R6 #1: failed form saves were not reported to the user.
  - DESLOP R6 #1–#3: low-risk calendar and header styling fixes and clearer chore row copy.
  - DESLOP R7 #3–#4: stable Calendar dialog layout and removal of redundant dialog text.
- **Deferred / rejected:**
  - DESLOP R7 #1 (inline shortage dialog): a real issue, but changing a multi-component async flow is too risky in the final pass.
  - DESLOP R7 #2 (row-wide click targets and removing Edit buttons): interaction redesign.
  - DESLOP R7 #5 (Today grocery link restyle): out of scope for stabilization.
  - DESLOP R6 #4 (Bills row relayout): out of scope for stabilization.
  - DESLOP R6 #5 (sample data naming) and all other remaining items, including DESLOP R6 #6–#7 and the theme picker: out of scope for stabilization.
  - IDEAS R6 #1 optional `deletedAt` change: skipped for this pass and recorded as a known gap.
- **Verification:** npm run build clean (tsc + Vite); npm test passed all 46 tests (39 existing and 7 new). Headless Chrome passed 178 checks across all eight main views, plus inventory and assets, at 1280px and 390px, empty and populated, with no horizontal overflow, console errors, page errors, or external requests. At both widths, checked chore row wording and dates, Calendar dialog all-day toggling and stable size, saving all-day events with null times and timed events with their times, and updated dialog labels. Simulated failed writes for chore, bill edit, bill creation, and calendar saves; confirmed the error appeared in the dialog, entered values remained, no unhandled rejection occurred, and retrying closed the dialog.
- **Known gaps:**
  - Completing an upkeep task without enough stock opens a second shortage dialog on top of the completion dialog.
  - Saving an edit to a record deleted in another tab restores that record when using the general record or chore save path. Editing a deleted bill is rejected.
  - Payments migrated from v1 have no recorded due date; the calendar shows them on their recorded payment date. Paid calendar entries otherwise remain on their due date.
  - Undo covers only the most recent deletion, completion, payment, or clearing of checked groceries.
  - Version-3 JSON backups cannot be imported by previous app versions.

## v1.5 — Dec 30, 2026, 6:43 AM PT (Paid bill edits, compact inventory and grocery lists)

- **Commit:** 6d70dbb. GitHub Actions deploy run 52772563421 succeeded; https://armstrma.github.io/homebase/ returned HTTP 200 and served the new build.
- **Shipped:**
  - Editing the date of a paid one-time bill updates the bill and its settling payment in one transaction, so the bill stays paid. One-time bills paid only through payments migrated from v1 are now recognized as settled, and settled one-time bills cannot be paid again.
  - Bills and Calendar share cadence wording: "Every month", "Every 3 months", "Every year", and "One-time" on Bills. Removed the redundant due-day label and show autopay only when enabled.
  - Replaced the Bills summary strip with one whole-dollar line below the list, matching Assets.
  - Mobile inventory rows hide quantity steppers and place actions beside the location, frequency, and next date. Low-stock status appears only for low items. Quantity remains editable in the Edit dialog.
  - Grocery rows hide a bare quantity of 1. Fully checked store groups omit the remaining count and move to the bottom.
  - The asset Schedule/Hide toggle keeps the same plain style in both states. Asset schedule headers show salvage in whole dollars; depreciation tables retain cents.
  - Added a handoff section to README and a migration checklist to docs/SUPABASE.md. No data-model or schema change.
- **Accepted:**
  - IDEAS R5 #1: fixes paid one-time bills reopening after an edit or migration.
  - IDEAS R5 #2 and DESLOP R5 #2: consistent bill cadence and simpler bill rows.
  - DESLOP R5 #1: one plain-language Bills summary.
  - DESLOP R5 #3: more compact mobile inventory.
  - DESLOP R5 #4: fewer redundant grocery labels and completed groups last.
  - DESLOP R5 removal pass: consistent asset toggle and whole-dollar salvage header.
  - IDEAS R5 #3: documentation for handing the project back to Matthew.
- **Deferred / rejected:**
  - Linking bills to assets remains deferred; no new data relationships were added.
  - Left the mobile Calendar Agenda Overdue section unchanged, as the De-slopper recommended keeping it.
- **Verification:** npm run build clean (tsc + Vite); npm test passed all 39 tests (33 existing and 6 new). Headless Chrome passed 198 checks across all eight main views, plus inventory and assets, at 1280px and 390px, empty and populated, with no horizontal overflow, console errors, page errors, or external requests. Tested editing current and migrated paid one-time bills, payment undo, Bills summaries including single and empty cases, inventory quantity editing, mobile inventory row heights (101–121px, previously about 150px), grocery quantities and group ordering, and asset schedules. Also checked inventory at 320px.
- **Known gaps:**
  - Payments migrated from v1 have no recorded due date; the calendar shows them on their recorded payment date. Paid calendar entries otherwise remain on their due date.
  - Undo covers only the most recent deletion, completion, payment, or clearing of checked groceries.
  - Version-3 JSON backups cannot be imported by previous app versions.

## v1.4 — Dec 30, 2026, 5:42 AM PT (Settled bills, cleaner agenda and assets, unit tests)

- **Commit:** 15b993a. GitHub Actions deploy run 52762083113 succeeded; https://armstrma.github.io/homebase/ returned HTTP 200 and served the new build.
- **Shipped:**
  - Paid one-time bills are now derived from payment history and excluded from Today, calendar due entries, and .ics export. Bills keeps them in a collapsed Paid group with history, editing, and deletion. Undoing a payment makes the bill unpaid again.
  - Today summarizes purchases and low-stock items that are already on the grocery list in one line linking to Lists.
  - Agenda shows only the next upcoming occurrence of each recurring item, with its cadence. Month view retains all repeats without the repeated "Projected" label. Desktop calendar filters fit on one row.
  - Simplified Assets: one total below the list, whole-dollar row amounts, a flat depreciation schedule with partial years noted in the Year column, and an accessible Schedule/Hide toggle. Location and serial number moved to the asset row. CSV export is unchanged and still includes the Months column.
  - Unified cadence wording, including "Every month", "Every week", and "Every year" in Upkeep and its template library.
  - Clearing checked groceries can be undone without restocking inventory or creating duplicate lines.
  - Added 33 Vitest tests for dates, projections, depreciation, payments, supplies, groceries, and migrations. The Pages workflow runs them before building.
  - No data-model or schema change. Documented derived one-time bill settlement in docs/SUPABASE.md.
- **Accepted:**
  - De-slopper Round 4 #1–#6 and the removal pass. Asset rows still say "Book value" rather than "Worth about", because depreciation book value is not a market valuation. Added cadence to Agenda rows, where it was previously missing for most items.
  - Ideator Round 4 #1: fixes both correctness gaps recorded in v1.3.
  - Ideator Round 4 #3: committed tests harden the app before the stabilization pass.
  - Ideator Round 4 #4: a small, low-risk fix reusing the existing bulk-capable deletion undo.
- **Deferred / rejected:**
  - Ideator Round 4 #2 (link bills to assets): deferred because it adds a new data-model relationship and UI surface, which is lower priority than hardening with only the stabilization pass remaining.
  - Ideator Round 4 #5 (Supabase-shaped CSV export): rejected as a new export surface; existing JSON export remains the complete backup.
- **Verification:** npm run build clean (tsc + Vite); npm test passed all 33 tests. Headless Chrome passed 146 checks across all eight main views, plus inventory and assets, at 1280px and 390px, empty and populated, with no horizontal overflow, console errors, page errors, or external requests. Tested one-time bill payment, absence of a payment action on paid bills, payment undo, paid-bill deletion and undo, grocery summaries, checkout, clearing groceries and undo, Agenda and Month views, member filters, desktop filter layout, asset schedule and CSV export, and .ics export.
- **Known gaps:**
  - Payments migrated from v1 have no recorded due date; the calendar shows them on their recorded payment date. A one-time bill paid only through such a v1 payment is not automatically recognized as settled. Paid calendar entries otherwise remain on their due date, as before.
  - Undo covers only the most recent deletion, completion, payment, or clearing of checked groceries.
  - Version-3 JSON backups cannot be imported by previous app versions.

## v1.3 — Dec 30, 2026, 4:44 AM PT (Recurring calendar projections, monthly asset depreciation)

- **Commit:** c52993b. GitHub Actions deploy run 52752536461 succeeded; https://armstrma.github.io/homebase/ returned HTTP 200 and served the new build.
- **Shipped:**
  - Calendar projects recurring bills, chores, upkeep, and inventory purchases up to 400 days ahead, within the visible range. Projected entries are labeled and open their source records. Month view also shows paid bills and completed routines. Projections are derived and write nothing to storage; .ics export still contains current occurrences only.
  - Assets now record placed-in-service date, additional costs, and disposal date. Monthly straight-line depreciation drives both the yearly schedule and current book value. Disposing of an asset stops depreciation and hides its linked upkeep from Today, Calendar, and .ics export. Added CSV export and the note that the estimate is not a tax calculation. Fixed horizontal overflow when expanding an asset on mobile.
  - IndexedDB and localStorage upgrade automatically to schema version 3. JSON exports use version 3; versions 1 and 2 still import. Updated docs/SUPABASE.md.
  - Simplified row buttons and labels, upkeep and inventory metadata, agenda rows, and mobile calendar filters. Agenda shows the next 60 days with Show later. Household members are now managed only in Settings. Applied the removal pass.
  - History is ordered by completion or payment date, then creation time, with sequence as a tie-breaker.
  - Updated GitHub Actions for Pages deployment; the successful run had no Node 20 deprecation warnings.
- **Accepted:**
  - Ideator Round 3 #1 and #2: recurring calendar projections close a known planning gap, and depreciation now matches its displayed schedule. Also accepted the Round 3 note on history ordering.
  - De-slopper Round 3 #1–#7 and the removal pass. Upkeep history remains available when a task has a last-done date but no individual history entries.
- **Deferred / rejected:**
  - Ideator Round 3 #3 (link bills to assets), #4 (committed test suite), and #5 (undo clearing checked groceries): deferred to focus on calendar projections, depreciation migration, and the interface fixes. All three remain reasonable future work.
  - Did not add RRULE to .ics export; the export keeps its existing current-occurrence behavior.
- **Verification:** npm run build clean (tsc + Vite). Logic checks covered month-end and leap-day billing, recurrence types, projection limits, depreciation rounding, disposal, and snapshot validation. Headless Chrome passed 182 checks across all eight main views, plus inventory and assets, at 1280px and 390px, empty and populated, with no horizontal overflow, console errors, page errors, or external requests. Tested v1 and v2 upgrades in IndexedDB and localStorage, imports of v1–v3, rejection of invalid imports, calendar navigation without data writes, completion and undo, bill payment, mobile filters, asset creation and disposal, and CSV export.
- **Known gaps:**
  - Still no committed unit test suite; browser checks remain outside the repository.
  - Undo covers only the most recent deletion, completion, or payment. Clearing checked groceries is still not undoable from the UI.
  - Payments migrated from v1 have no recorded due date; the calendar shows them on their recorded payment date.
  - Today still lists previously paid one-time bills, and still groups past-due purchases that are already on the grocery list under Overdue, although their row text says "On grocery list".
  - Version-3 JSON backups cannot be imported by previous app versions.

## v1.2 — Dec 30, 2026, 3:43 AM PT (Separate history records, supply consumption, readable calendar)

- **Commit:** f2d7688. GitHub Actions deploy run 52742658282 succeeded; https://armstrma.github.io/homebase/ returned HTTP 200 and served the new build.
- **Shipped:**
  - Moved chore and upkeep completions, bill payments, and chore rotation assignments into separate DataStore records. IndexedDB and localStorage fallback upgrade automatically to schema version 2. JSON exports use version 2; version-1 backups still import. Invalid imports are rejected before existing data is replaced.
  - Chores and upkeep tasks can link to an inventory supply. Completing one deducts the supply and generates any needed grocery line in the same transaction. If stock is short, a dialog offers completion with stock set to zero or cancellation. Deleting inventory clears its links; undoing the deletion restores them. Starter library templates suggest filter supplies without creating inventory.
  - Completing chores or upkeep and recording bill payments now show the Undo bar. Duplicate bill payments for the same due date are prevented.
  - Today, Calendar, and .ics exports use plain titles; row metadata and .ics categories carry the type. Calendar defaults to Agenda below 768px, and mobile month view uses dots. Removed colored calendar stripes.
  - Fixed date, time, cadence, and quantity formatting; removed redundant header text and grocery source labels; enlarged row buttons and touch targets; limited hover styles to hover-capable devices; shared one member palette.
  - Updated docs/SUPABASE.md. Stopped tracking tsconfig.tsbuildinfo and added TypeScript build artifacts to .gitignore.
- **Accepted:**
  - Ideator Round 2 #1 and #2: top-priority migration and supply-consumption items; the second closes a previously recorded gap.
  - De-slopper Round 2 #1–#8, plus removal of grocery source labels and the sample-data button from empty Today.
- **Deferred / rejected:**
  - Ideator Round 2 #3 (monthly depreciation), #4 (link bills to assets), and #5 (committed test suite): deferred to keep this pass focused on the data migration and supply consumption.
  - Removing the Settings appearance picker: kept Light, Dark, and System again because existing users may have chosen a theme different from their system setting.
- **Verification:** npm run build clean (tsc + Vite). Headless Chrome checked all eight main views at 1280px and 390px, empty and populated, with no horizontal overflow, console errors, page errors, or external requests. Tested upgrading seeded v1 IndexedDB and localStorage data, v1 and v2 import/export, rejection of invalid imports, supply linking and deduction, automatic restocking, shortage cancellation and confirmation, chore rotation, duplicate payment prevention, undo, inventory deletion and restoration, calendar defaults, and mobile touch-target sizes.
- **Known gaps:**
  - Still no committed unit test suite; browser checks remain outside the repository.
  - Undo covers only the most recent deletion, completion, or payment. Clearing checked groceries is still not undoable from the UI.
  - Calendar shows only the current occurrence of recurring items.
  - Payments migrated from v1 have no recorded due date, because v1 did not store one.
  - Version-2 JSON backups cannot be imported by the previous v1.1 app.

## v1.1 — Dec 30, 2026, 2:41 AM PT (Unified calendar, automatic restocking, undo)

- **Commit:** a74403b. GitHub Actions deploy run 52732806174 succeeded; https://armstrma.github.io/homebase/ returned HTTP 200 and served the new build.
- **Shipped:**
  - Calendar and Today use one derived selector covering events, chores, upkeep, bills, recurring purchases, and asset warranty expirations. Calendar filters by type and household member (a member's view includes shared household items). Selecting an entry opens its source record. The .ics export includes the new types and respects current filters.
  - Low-stock inventory and recurring purchases due within 3 days are added automatically to the grocery list, once per inventory item, on open, when returning to the tab, and after changes. Checking a linked line restocks inventory and advances recurring purchases in one DataStore transaction; unchecking reverses it. Removed generated lines stay removed until a new cycle. Inventory has an optional reorder quantity.
  - Hash routing keeps the current section across reloads and supports browser back/forward.
  - Every individual deletion shows an Undo bar. Dialogs receive focus, trap Tab, close with Escape, and return focus. Removed the Today summary strip and split Today into Overdue, Next 7 days, Low stock, and Events.
  - Removed redundant page subtitles and navigation icons, shortened empty states, used verb-based button labels, and corrected fonts to the house style.
  - Updated docs/SUPABASE.md. New fields are optional; existing v1 JSON backups remain compatible.
- **Accepted:**
  - Ideator Round 1 #1 and #2: highest-priority items and the gaps recorded after v1.
  - De-slopper Round 1 #1, #4, #5, #6, and #8: Today's work first, fewer decorative icons, plain copy, shorter empty states, Export data / Import data labels. Also accepted the craft rules for dialog focus and deleting with undo.
  - Hash routing from the storage baseline, since it was a small existing gap.
- **Deferred / rejected:**
  - Ideator #3 (unified routines and supply consumption): deferred because merging or linking chores and maintenance needs its own pass.
  - Ideator #4 and #5: deferred; payments and depreciation already exist in basic form, and adding the remaining details would exceed this pass.
  - De-slopper suggestion to rename navigation to Groceries, Maintenance, Assets, and Inventory: kept the existing Lists, Upkeep, and Stuff names for consistency.
  - Did not remove the existing appearance setting: Settings still offers Light, Dark, and System. Removed the duplicate theme controls from the desktop sidebar and mobile header.
  - Kept row action buttons always visible instead of showing them only on hover, because the app is used on phones.
  - Did not create a default "Me" member: existing households can remain member-free, and v1 backups stay valid.
  - Past expired warranties remain visible on their calendar date but do not accumulate in the Overdue lists.
- **Verification:** npm run build clean (tsc + Vite). Headless Chrome checked all eight main views on desktop (1280px) and phone (390px), empty and populated, with no horizontal overflow, no console or page errors, and no external requests. Also tested automatic generation, duplicate prevention, checkout and reversal, manual groceries, dismissal across reloads and new cycles, undo deletion, calendar filtering, source links, dialog focus, hash routing, and localStorage fallback.
- **Known gaps:**
  - Still no committed unit test suite for dates, depreciation, restocking, or DataStore.
  - Undo is available only for the most recent deletion, and clearing checked groceries is not undoable from the UI (still a soft delete).
  - Calendar shows only the current occurrence of recurring chores, upkeep, bills, and purchases; it does not project further future occurrences.
  - Chores and upkeep do not yet consume inventory supplies (Ideator #3).
  - Some existing inline spacing and secondary date labels still differ slightly from the house style.


## v1 — Dec 30, 2026 (Initial build + Supabase-ready DataStore)

- **Live URL:** https://armstrma.github.io/homebase/
- **Repo:** https://github.com/armstrma/homebase (MIT license, GitHub Actions Pages deploy)
- **Architecture:** Vite 6 + React 19 + TypeScript in `/workspace/homebase/app` (`base: '/homebase/'`). Zero network calls. Mobile-first responsive shell (desktop left sidebar at >=768px; mobile top bar + 5-item bottom nav + More sheet + sub-nav for Chores/Bills/Stuff). Light, Dark, and System theme tokens.
- **Persistence & Supabase readiness:** All storage goes through the async `DataStore` repository interface (`src/store/dataStore.ts`) backed by `IndexedDbDataStore` (with async localStorage fallback). Every record carries UUID v4 `id`, `householdId`, ISO `createdAt`/`updatedAt`, and soft-delete `deletedAt`. No synchronous storage reads in components. Draft Postgres schema, household-scoped RLS policies, and `SupabaseDataStore` migration guide are in `docs/SUPABASE.md`.
- **Modules shipped:**
  - **Today** (`src/views/TodayView.tsx`): Overdue + next-7-days items across chores, upkeep, bills, and inventory restocks with inline actions, plus 7-day calendar agenda.
  - **Calendar** (`src/views/CalendarView.tsx`): Month grid + agenda view merging manual family events with derived bills, upkeep, and chores; type filters; RFC 5545 `.ics` export (`src/lib/ics.ts`).
  - **Lists** (`src/views/ListsView.tsx`): Quick-add grocery list grouped by Matthew's stores (Costco, Trader Joe's, Walmart, Ralphs, Vons, Stater Bros., Aldi, Vallarta, Wild Fork, Other), check-off, store filter, and low-inventory restock suggestions.
  - **Upkeep** (`src/views/UpkeepView.tsx`): Recurring maintenance routines (days/weeks/months/years), mark-done with completion log, optional linked Asset, and opt-in Starter Library (`src/lib/templates.ts`, 15 real household tasks).
  - **Chores** (`src/views/ChoresView.tsx`): Household members, recurring chores with automatic rotation across assignees, completion history.
  - **Bills** (`src/views/BillsView.tsx`): Payees, integer-cent amounts, due day, recurrence (monthly/quarterly/annual/one-time), autopay flag, payment log, normalized monthly/annual totals.
  - **Stuff** (`src/views/StuffView.tsx`): Inventory (location, qty +/-, reorder threshold, preferred store, recurring cadence, one-tap "To grocery list") + Capitalized Assets (straight-line depreciation engine in `src/lib/depreciation.ts`, book value, full year-by-year schedule, warranty expiry, linked upkeep tasks).
  - **Settings** (`src/views/SettingsView.tsx`): Household name, members CRUD, theme mode, opt-in "Load demo household" (clearly labeled sample data), JSON backup export/import, and reset.
- **De-slop & Ideator alignment:** Applied De-slopper Round 1 House Style (5-step type scale 12/14/16/18/24px, weights 400/600, 4–64px spacing scale, 16px inputs for iOS, warm off-white + pine green accent, flat hairlined lists, left-aligned empty states, clearly labeled sample data).
- **Verification:** `tsc -b && vite build` clean; headless Chrome smoke tests passed on desktop (1280x800) and mobile (390x844, zero horizontal overflow) with 0 console/page errors across grocery add, upkeep add + mark done, and asset add + depreciation schedule; live GitHub Pages URL verified HTTP 200 and rendering `Today`.
- **Known gaps for next rounds:**
  - Calendar does not yet derive recurring inventory purchase dates or asset warranty expirations, nor filter by household member or click through derived items to their source record (Ideator Round 1 #1).
  - Checking off an inventory-linked grocery item does not yet auto-restock inventory or reverse on uncheck (Ideator Round 1 #2).
  - No URL hash routing yet (reloading returns to `Today`).
  - No unit test suite yet for `dates.ts` / `depreciation.ts` / `dataStore.ts`.
  - No custom delete confirmation dialog on individual row removes (only on Settings clear-all).


## Brief (Dec 30, 1:56 AM PT)
Matthew asked for a home management system: family calendar, family grocery list, home maintenance routines (even changing toothbrush heads quarterly), chore assignments, capitalized asset + depreciation tracker log, bill payments, inventory and recurring purchases. Implementor decides what to keep, drop, group, link or add. Team: Ideator (IDEAS.md), De-slopper (DESLOP.md), Implementor (this file). Hourly until 7:30 AM PT.
