# Expense Tracker

A personal expense tracker for one person: a web app added to the iPhone Home Screen, with all data kept on the phone.

## Read first

| File | What it holds |
|---|---|
| `docs/BRIEF.md` | Scope, business rules, build steps, open points. The source of truth for behavior. |
| `docs/UI-SPEC.md` | Colors for light and dark, type, components, each screen in detail |
| `docs/schema.sql` | SQLite tables and starting categories and items |
| `docs/mockups/` | Images of every screen, light and dark. `html/` has the same screens as static HTML, for exact sizes and spacing. |

If two files disagree, `BRIEF.md` wins on behavior and the mockup images win on looks. Names and amounts in the mockups are sample data; do not load them into the app.

## How to work with the owner

- Explain web concepts briefly and in plain words, and use database terms where they fit.
- Build one step at a time, in the order in `BRIEF.md`. Before each step, say in a few lines what you will do and wait for approval.
- After each step, say how to check it on the phone, then stop.
- Ask about anything under "Open points" in `BRIEF.md` when its step arrives. Do not decide it silently.

## Technical rules

- Plain JavaScript, HTML and CSS with SQLite through sql.js. No framework and no server.
- Keep sql.js (including its `.wasm` file), fonts and icons inside the project. The app must open and work with no internet connection.
- sql.js keeps the database in memory only. Save the exported database to IndexedDB after every committed change, and load it at startup.
- `export()` in sql.js resets connection settings, so run `PRAGMA foreign_keys = ON` again after each export.
- Name the IndexedDB database `expense-tracker`. Other apps on the same github.io address share the same browser storage. Start every `localStorage` key and cache name with `expense-tracker` too.
- Use one transaction for each user action. A failure must never leave a half-saved MSI plan.
- Use bound parameters for every value in SQL. Insert user text into the page as text, never as HTML.
- Money is a whole number of centavos. Never store or add pesos as decimals.
- Dates are local `YYYY-MM-DD` text. Never build them with `toISOString()`: it uses UTC, which moves evening expenses to the next day.
- Keep the date and money rules in functions separate from the screens, with automated tests. `BRIEF.md` lists the cases to test.
- After any change to the app's files, raise the version in `js/app.js` and `package.json`, then run `npm run stamp`. It writes the file list in `sw.js`; without it, phones keep the old version. A test checks this.
- Never commit backup files or real expense data to Git.
