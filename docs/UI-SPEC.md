# UI specification

Designed for an iPhone in portrait, 390 px wide. The layout must also work from 360 to 430 px. Images are in `mockups/`, and `mockups/html/` has each screen as static HTML with exact sizes.

## Light and dark

The owner picks Light or Dark in the Backup tab, under Appearance. The choice is saved in `settings.theme`. Also keep a copy in `localStorage`, so the right colors show before the database loads.

Define the colors once as CSS variables, and switch them with an attribute on the root element. Set `color-scheme` to match, so dropdowns, checkboxes and the keyboard follow the theme.

| Token | Use | Light (Slate blue) | Dark |
|---|---|---|---|
| `bg` | Page background | `#e8ebee` | `#10161c` |
| `surface` | Cards, fields, tab bar | `#f7f8f9` | `#1a232c` |
| `chip` | Item chips in Setup | `#ffffff` | `#0b1220` |
| `ink` | Main text | `#15202b` | `#e8edf2` |
| `muted` | Secondary text | `#5d6b78` | `#9aa7b3` |
| `line` | Borders, unfilled MSI segments | `#cfd5db` | `#2c3844` |
| `divider` | Lines between rows | `#dfe3e7` | `#2c3844` |
| `accent` | Links, icons, current tab, selected month | `#2b59d6` | `#ffd60a` |
| `main` | Large filled buttons and the swipe edit icon. Softer in dark mode, at the owner's request | `#2b59d6` | `#e0b422` |
| `on-accent` | Text on the main button | `#ffffff` | `#0b1220` |
| `tint` | Background of the reminder and update bars | `#dfe7fb` | `#4a3f00` |
| `glow` | Outline of the field or button in focus | `#2b59d6` | `#ffd60a` |
| `edge` | Thin line inside that outline | `#cfd5db` | `#10161c` |
| `pick` | Background of anything selected | `#dfe7fb` | `#4a3f00` |
| `pick-ink` | Text on it | `#2b59d6` | `#ffd60a` |
| `pick-line` | Its border | `#2b59d6` | `#ffd60a` |
| `keep` | Background of the chosen cash or card icon | `#dfe3e7` | `#33414e` |
| `bar` | Past months in the bar chart | `#a9b6c6` | `#4a5a6a` |
| `disabled` | Unavailable arrows | `#a9b3bc` | `#4f5c68` |

**One accent color, two uses.** Solid `main` is only for the main action on a screen ("Save", "Back up now"), and solid `accent` for chart data. Anything selected uses a `pick` background with `pick-ink` text: blue in light mode, yellow in dark mode (the owner's choice of 31 December 2026, like the yellow `accent` in dark mode, so the dark mockups still show both in blue). The card icon and the category colors keep their blue, because it has a meaning there. Do not use black for selected buttons.

### Category colors

`categories.color` stores the key, and the theme supplies the value.

| Key | Category | Light | Dark | Lucide icon |
|---|---|---|---|---|
| `blue` | House Upkeep | `#2b59d6` | `#6d93ff` | `house` |
| `green` | Groceries | `#23795a` | `#4fbf92` | `shopping-cart` |
| `amber` | Child | `#a86200` | `#e0a043` | `smile` |
| `red` | Medical | `#b3372f` | `#f07a70` | `cross` |
| `purple` | Transport | `#6b4fb3` | `#a98cf0` | `car` |
| `teal` | Eating out | `#0f7a93` | `#45b8d4` | `utensils` |
| `gray` | Others | `#5d6b78` | `#9aa7b3` | `layers` |

Always show a category's name with its color, never the color alone.

## Type and icons

- **Barlow** 400, 500 and 600 for text. **Barlow Semi Condensed** 600 and 700 for headings, the amount and totals. Bundle both in the project.
- Sizes: amount 38, screen title 28, month total 24 to 32, section heading 20, main button 18, body 16, secondary 14 to 15, tab labels 13, bar values 12.
- Text fields are at least 16 px, or iOS zooms in when they are tapped.
- Numbers in columns use `font-variant-numeric: tabular-nums` and align right.
- Icons are from Lucide, 2 px stroke, bundled in the project. The mockup icons are close drawings of them; use the real ones. Others: `banknote`, `credit-card`, `circle-plus`, `chart-pie`, `sliders-horizontal`, `archive`, `chevron-left`, `chevron-right`, `chevron-down`, `chevron-up`, `plus`, `rotate-ccw`, `table`. No emoji.

## Shared components

- **Card:** `surface` background, 1 px `line` border, 10 px corners.
- **Main button:** full width, 50 px high, solid `accent`, 10 px corners.
- **Toggle button:** 44 to 46 px high, 10 px corners. Off: `surface`, `ink` text, `line` border. On: `pick`, `pick-ink` text, `pick-line` border.
- **Two-part switch** (Setup sections, Appearance): 44 px high, selected half in `pick` with `pick-ink` text.
- **List row:** 46 px high at least, 60 px with a second line.
- **Tab bar:** fixed at the bottom, four tabs with icon and label, selected tab in `accent`. Add the iPhone's bottom safe area to its height.
- Every tappable element is at least 44 px high. Icon-only buttons need a spoken label, such as "Cash" or "Previous month".
- Show a visible focus outline (`glow` with an `edge` line), and respect the phone's Reduce Motion setting.

## Formats

- Amounts: `$12,000.00`. The donut center and category list show whole pesos: `$14,850`.
- Capture header: `Wednesday, 30 Dec`. Lists: `30 Dec`. Month chooser: `December 2026`.
- 12-month bars: thousands of pesos, rounded, with the exact amount in the spoken label.

## Screens

### Capture

Images: `1-capture`, `1b-capture-msi`, `1c-capture-recurring`, `1d-capture-other-item`

Top to bottom:

1. Date title, with "Change date" on the right. It opens the phone's date picker, limited to today or earlier.
2. Amount field with `$` and `MXN`. It opens the decimal keypad.
3. Category and Item dropdowns, native `select` elements, with widths in the ratio 1.2 to 1. The category icon shows inside its field.
4. If "Other…" is chosen: text field and "Save to my list" checkbox.
5. Cash and card icons, MSI (card only), Recurring. Cash is always green (`green`) and card blue (`blue`), here, in lists and in the Summary. The chosen one keeps its color on a `keep` background, and the other is `muted`. It has no outline, so nothing looks active when Capture opens.
6. If MSI is on: six month buttons, and a preview such as "12 × $1,000.00 · first today, then on the 1st". If the last installment differs, show it too.
7. If Recurring is on: a Monthly and Weekly switch, "Every month" with minus and plus, and an end date.
8. "Clear" (plain, `eraser` icon) and "Save" (filled, `check` icon) side by side, the same size. Clear empties the form and sets the date to today; cash or card stays. Requested by the owner on 31 December 2026.
9. Month total to date and the month's expenses, on a `surface` panel that scrolls by itself.

Swiping an expense left uncovers three 56 px icon buttons: edit (`main`), repeat (`gray`) and delete (`red`). One row is open at a time, and touching anything else closes it.

After saving: clear the amount, turn MSI and Recurring off, set the date back to today, update the list and total, and confirm with a short message. If the amount or the free-text name is missing, say so next to the field.

Popups, on every tab, open in the middle of the visible screen. When the keypad opens they move up to stay above it, and scroll inside if they are too tall.

### Monthly summary

Images: `2-summary`, `2b-summary-payment`

- Month title between two arrows. The right arrow is disabled on the current month.
- Donut 208 px across with a 28 px ring and small gaps between slices, largest first, starting at the top. The center shows the total and the comparison with the previous month.
- Category rows: color square, name, percentage, amount, chevron.
- Bar chart card: value above each bar, month initial below, selected month in `accent`, the others in `bar`.
- A two-part switch under the title: "Summed up" and "By payment method". By payment method, the donut and its rows show cash and card, a second card lists the categories with a split bar and both amounts, and the 12 bars are stacked with a key (cash at the bottom).
- A month with no expenses shows "No expenses in this month" in place of the donut and list.

### Setup

Images: `3-setup-categories`, `3b-setup-recurring-msi`

- Two-part switch: "Categories" and "Recurring and MSI".
- Categories: one open at a time, showing its items as chips, then "Add item" and "Edit category". "Add category" is the last row.
- Recurring: name, schedule and amount. Paused ones show "Paused" in `muted`.
- MSI plans: name, monthly amount, a bar with one segment per installment, installments recorded and amount left.

### Backup and app info

Image: `4-backup-and-app-info`

- Backup card with the time since the last backup, the date, the expenses added since, and "Back up now". Before the first backup it says "No backup yet".
- Rows for "Restore from a backup", "Export to CSV" and "Purge old expenses".
- Appearance: Light or Dark. The change applies immediately.
- App info: version, whether the app works offline, expenses recorded, first expense.

## Not drawn yet

These have no mockup. Build them from the same components, and show the owner before moving on: the edit, delete and repeat menu, the edit forms in Setup, the expenses of one category, and the confirmation messages.
