# Expense Tracker

A personal expense tracker that is added to the iPhone Home Screen. It runs entirely on the phone: expenses are kept in a local SQLite database and are never sent anywhere. Opening the page on another device starts an empty app.

**App:** https://somnathhzr-design.github.io/Expense-Tracker/ (open it in Safari on an iPhone, then add it to the Home Screen)

Version 1 is complete. `docs/BRIEF.md` has the scope and rules.

- Plain HTML, CSS and JavaScript, with SQLite through [sql.js](https://github.com/sql-js/sql.js). No server and no build step.
- `docs/schema.sql` creates the database.
- `sw.js` keeps a copy of the app on the phone for offline use. After any change to the app, run `npm run stamp`, or phones keep the old version.
- `npm test` runs the automated tests (Node 22 or later, nothing to install).
- To run it on a computer: `python3 -m http.server`, then open http://localhost:8000

Third-party parts: sql.js (MIT), Lucide icons (ISC), Barlow fonts (OFL). Their licenses are in `vendor/` and `fonts/`.
