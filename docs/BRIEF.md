# Expense Tracker brief

Status: design approved, ready to build. 30 December 2026.

The goal is to log an expense in under 10 seconds and see where the month's money went.

## Scope

- **Version 1:** expense capture, MSI, recurring expenses, monthly summary, categories and items, backup and restore, CSV export, light and dark mode.
- **Later:** budget per category, search, yearly view, receipt photos.
- **Not planned:** other currencies, shared or household use, sync between devices.

One user, one phone, Mexican pesos (MXN) only. The app language is English.

## Screens

Four tabs: Capture, Summary, Setup, Backup. Looks and layout are in `UI-SPEC.md`.

### 1. Capture

- Today's date and weekday at the top. The expense date defaults to today. It can be moved back, but never into the future.
- Entry order: amount, category, item, payment, save. Clear, beside save, empties the form.
- Category and item are two dropdown lists side by side. The item list shows only active items of the chosen category, and ends with "Other…".
- "Other…" opens a text field and a "Save to my list" checkbox. If checked, saving the expense also creates the item in that category.
- Cash or card is a two-icon toggle that remembers the last choice.
- The MSI toggle appears only when card is selected. Switching to cash turns MSI off.
- The Recurring toggle is always available. MSI and Recurring cannot both be on.
- The lower half shows the current month's total to date and every expense of the month, newest first. If there are fewer than 8, older ones follow under "Earlier months". Each shows its payment method with the same cash or card icon as the form.
- Tapping an expense offers edit, delete and repeat. Swiping it left shows the same three as icons, in every list of expenses (requested by the owner on 31 December 2026). Delete always asks first. Repeat fills the form with the same amount, category, item and payment, dated today.

### 2. Monthly summary

- Month chooser, set to the current month. Past months can be selected; future months cannot.
- Month total, and the difference from the previous month. For the current month, compare with the previous month up to the same day. For a past month, compare full months.
- Donut chart by category. With more than eight categories, show the top seven and group the remainder as "Rest".
- Amount and percentage per category, largest first. Tap a category, or cash or card, to see its expenses for that month, and tap one of those to edit, delete or repeat it. Amounts here are rounded to whole pesos; the expenses behind them show centavos.
- A switch shows the month either summed up or by payment method (cash and card). Requested by the owner on 31 December 2026. Layout approved the same day: `docs/mockups/2b-summary-payment`.
- Bar chart of 12 months ending with the current month. Tap a bar to open that month.

### 3. Setup

- **Categories:** add, rename, change icon, color and order, deactivate. Each category opens to show its items.
- **Items:** add, rename, deactivate.
- **Recurring:** add, edit, pause, resume, end-date, delete.
- **MSI plans:** installments recorded, amount left, stop or delete a plan.
- A category or item already used is deactivated, not deleted. History keeps it.

### 4. Backup and app info

- Back up to a file, and restore from one. Restore replaces everything, so it asks for confirmation first.
- Date of the last backup and the number of expenses added since. Show a reminder on Capture after 7 days if there are new expenses.
- Purge (requested by the owner on 31 December 2026): deletes the expenses up to and including a chosen date, and nothing else. The 12 months in the Summary chart, the current one included, can never be purged. It shows the count and total first, offers a backup, and asks for confirmation. MSI plans and recurring expenses keep their counters, so nothing purged is posted again.
- CSV export for Excel.
- The app opens and works without internet. When a new version has been downloaded, a bar offers "Update"; nothing changes until it is tapped or the app is fully closed.
- Appearance: Light or Dark.
- App version, number of expenses, date of the first expense.

## Rules

### MSI (interest-free monthly installments)

- The user enters the full amount and picks 3, 6, 9, 12, 18 or 24 months.
- Saving creates the plan and records only installment 1, on the purchase date.
- Installments 2 to N are each dated the 1st of the following months, through monthly posting. A purchase on 31 January has its second installment on 1 February.
- Each installment is the total divided by the months, rounded down to the centavo. The last one takes the remainder: $1,000.00 over 3 months is 333.33, 333.33 and 333.34.
- Installments show as "MSI 2/12" in lists.
- Stopping a plan cancels the remaining installments and keeps those recorded. Deleting a plan also deletes every installment it recorded.

### Recurring expenses

- Saving from Capture records the first expense on the chosen date and creates the recurring definition. Later ones are added through posting.
- Each one is monthly or weekly. Monthly is the default.
- Monthly: repeats every N months, from 1 to 12, on the 1st, counted from the month of the first expense.
- Weekly (requested by the owner on 31 December 2026): repeats every N weeks, from 1 to 5, on the weekday of the first expense.
- The end date is optional. An expense is posted only if its date is on or before the end date.
- A paused expense skips the paused months when it resumes. Giving an ended one a later end date also skips the months in between.
- Deleting a recurring expense keeps the expenses it already recorded, as normal expenses.
- A new amount applies to future expenses only. To correct one month, edit that month's expense.

### Posting

- Runs when the app opens, when it returns to the foreground, and right after saving an MSI or recurring expense with a past date.
- Adds every MSI installment and recurring expense that is due, up to today.
- Each keeps its scheduled date, the 1st of its month or its weekday, even if the app is opened later. Missed months and weeks are all filled in.
- Running it twice adds nothing the second time. MSI plans count `installments_added`; recurring definitions move `next_date` forward, in the same transaction as the insert.
- Deleting a posted expense does not bring it back.

### Totals, dates and money

- Totals add up recorded expenses only. The app never holds a planned or future-dated expense.
- Amounts are greater than zero and stored as whole centavos.
- Dates are the phone's local date, stored as `YYYY-MM-DD`.

## Data

`schema.sql` has the six tables: `categories`, `items`, `expenses`, `msi_plans`, `recurring` and `settings`, plus the starting categories and items.

- An expense has either an `item_id` or a free-text `description`.
- `msi_plan_id` and `installment_no` are filled only for MSI. `recurring_id` is filled only for recurring.
- `settings` holds the theme, last payment method, last backup date and schema version.

CSV columns: date, category, item, amount, payment method, type (normal, MSI, recurring), installment ("2 of 6", because Excel reads "2/6" as a date). Save as UTF-8 with a byte order mark, so Excel shows accents correctly.

## Build steps

Each step ends with a check on the phone before the next one starts.

1. App shell with four tabs, light and dark mode, database and starting data
2. Setup: categories and items
3. Capture, last expenses, edit, delete and repeat
4. Backup and restore, before real data goes in
5. MSI, monthly posting and the MSI plans list
6. Recurring expenses
7. Monthly summary and charts
8. CSV export, offline use and final checks

## Cases to test automatically

| Case | Expected |
|---|---|
| $1,000.00 over 3 months | 333.33, 333.33, 333.34 |
| MSI bought 31 January, app opened 1 February | Installment 2 dated 1 February |
| MSI over 12 months bought 26 December, app next opened 15 March | Installments 2, 3 and 4 dated 1 January, 1 February and 1 March |
| Monthly posting run twice in a row | Nothing added the second time |
| Recurring every 2 months, first expense 10 January | Next ones on 1 March, 1 May, 1 July |
| Recurring with end date 30 June | Posted on 1 June, not on 1 July |
| Posted installment deleted, app reopened | It does not come back |
| Expense saved at 8 pm local time (UTC-6) | Keeps that day's date |
| Current month viewed on 31 March | Compared with all of February |
| Backup, then restore | Same data, and nothing posted twice |

## Assumptions to correct if wrong

These details were not discussed with the owner. They are sensible defaults, not decisions.

- The backup reminder appears after 7 days.
- The app starts in light mode until the owner changes it.

## Open points

- [x] **Hosting:** GitHub Pages, from the `main` branch of this public repository. Decided 30 December 2026.
- [x] **Preselected item:** choosing a category preselects the item used last in it, if that item is still on. Built this way in step 3 as the suggested default; the owner can still change it.
