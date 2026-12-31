// Upgrades a database made by an older version of the app. Used for the data on the
// phone and for older backup files. `sql` is an open sql.js database.
//
// For a change to the tables: update docs/schema.sql, add the upgrade from the previous
// version to UPGRADES, and raise SCHEMA_VERSION.

export const SCHEMA_VERSION = 2;

const UPGRADES = {
  // Version 2: recurring expenses can be weekly. SQLite cannot change a check constraint,
  // so the table is built again under a new name and takes the place of the old one.
  1: `
CREATE TABLE recurring_new (
  id             INTEGER PRIMARY KEY,
  category_id    INTEGER NOT NULL REFERENCES categories (id),
  item_id        INTEGER,
  description    TEXT,
  amount         INTEGER NOT NULL CHECK (amount > 0),
  payment_method TEXT    NOT NULL CHECK (payment_method IN ('cash', 'card')),
  unit           TEXT    NOT NULL DEFAULT 'month' CHECK (unit IN ('month', 'week')),
  every_n        INTEGER NOT NULL DEFAULT 1,
  start_date     TEXT    NOT NULL,
  end_date       TEXT,
  next_date      TEXT    NOT NULL,
  active         INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  FOREIGN KEY (category_id, item_id) REFERENCES items (category_id, id),
  CHECK (typeof(amount) = 'integer'),
  CHECK (start_date IS date(start_date)),
  CHECK (end_date IS date(end_date)),
  CHECK ((item_id IS NULL) <> (description IS NULL)),
  CHECK (end_date IS NULL OR end_date >= start_date),
  CHECK (next_date IS date(next_date)),
  CHECK (every_n BETWEEN 1 AND CASE unit WHEN 'week' THEN 5 ELSE 12 END),
  CHECK (unit = 'week' OR next_date LIKE '____-__-01')
);
INSERT INTO recurring_new (id, category_id, item_id, description, amount, payment_method,
                           unit, every_n, start_date, end_date, next_date, active)
  SELECT id, category_id, item_id, description, amount, payment_method,
         'month', every_n_months, start_date, end_date, next_month, active FROM recurring;
DROP TABLE recurring;
ALTER TABLE recurring_new RENAME TO recurring;`,
};

export function schemaVersion(sql) {
  return Number(sql.exec("SELECT value FROM settings WHERE key = 'schema_version'")[0]?.values[0][0]);
}

// Returns true if it changed anything. If an upgrade fails, the database stays as it was.
export function migrate(sql) {
  let version = schemaVersion(sql);
  if (version === SCHEMA_VERSION) return false;
  if (!UPGRADES[version]) throw new Error(`This version of the app cannot read database version ${version}.`);
  sql.run('PRAGMA foreign_keys = OFF'); // or dropping the old table would touch its expenses
  try {
    sql.run('BEGIN');
    while (version < SCHEMA_VERSION) {
      sql.exec(UPGRADES[version]);
      version += 1;
      sql.run("UPDATE settings SET value = ? WHERE key = 'schema_version'", [String(version)]);
    }
    if (sql.exec('PRAGMA foreign_key_check').length) throw new Error('The upgrade check failed.');
    sql.run('COMMIT');
  } catch (err) {
    try { sql.run('ROLLBACK'); } catch { /* SQLite already rolled back */ }
    throw err;
  } finally {
    sql.run('PRAGMA foreign_keys = ON');
  }
  return true;
}
