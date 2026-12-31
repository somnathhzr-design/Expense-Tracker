-- Expense Tracker: SQLite schema, version 2
-- After a change here, add the upgrade for existing databases to js/migrate.js.
-- Money is stored as whole centavos. Dates are local 'YYYY-MM-DD' text.
-- Category and item names ignore upper and lower case (unaccented letters only).
-- Run on every connection: SQLite leaves foreign keys off by default.
PRAGMA foreign_keys = ON;

CREATE TABLE categories (
  id          INTEGER PRIMARY KEY,
  name        TEXT    NOT NULL COLLATE NOCASE UNIQUE,
  icon        TEXT    NOT NULL,              -- icon name, see UI-SPEC.md
  color       TEXT    NOT NULL,              -- color key, see UI-SPEC.md (not a hex value)
  sort_order  INTEGER NOT NULL,
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE items (
  id          INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories (id),
  name        TEXT    NOT NULL COLLATE NOCASE,
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  UNIQUE (category_id, name),
  UNIQUE (category_id, id)                    -- target of the composite foreign keys below
);

CREATE TABLE msi_plans (
  id                 INTEGER PRIMARY KEY,
  purchase_date      TEXT    NOT NULL,
  total_amount       INTEGER NOT NULL CHECK (total_amount > 0),
  months             INTEGER NOT NULL CHECK (months IN (3, 6, 9, 12, 18, 24)),
  category_id        INTEGER NOT NULL REFERENCES categories (id),
  item_id            INTEGER,
  description        TEXT,
  installments_added INTEGER NOT NULL DEFAULT 0,
  active             INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  FOREIGN KEY (category_id, item_id) REFERENCES items (category_id, id),
  CHECK (purchase_date IS date(purchase_date)),
  CHECK (typeof(total_amount) = 'integer'),
  CHECK (installments_added BETWEEN 0 AND months),
  CHECK ((item_id IS NULL) <> (description IS NULL))
);

CREATE TABLE recurring (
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
  next_date      TEXT    NOT NULL,           -- monthly: always the 1st of a month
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

CREATE TABLE expenses (
  id             INTEGER PRIMARY KEY,
  expense_date   TEXT    NOT NULL,
  amount         INTEGER NOT NULL CHECK (amount > 0),
  category_id    INTEGER NOT NULL REFERENCES categories (id),
  item_id        INTEGER,
  description    TEXT,
  payment_method TEXT    NOT NULL CHECK (payment_method IN ('cash', 'card')),
  msi_plan_id    INTEGER REFERENCES msi_plans (id) ON DELETE CASCADE,
  installment_no INTEGER,
  recurring_id   INTEGER REFERENCES recurring (id),
  created_at     TEXT    NOT NULL,
  FOREIGN KEY (category_id, item_id) REFERENCES items (category_id, id),
  CHECK (typeof(amount) = 'integer'),
  CHECK (expense_date IS date(expense_date)),
  CHECK ((item_id IS NULL) <> (description IS NULL)),
  CHECK ((msi_plan_id IS NULL) = (installment_no IS NULL)),
  CHECK (msi_plan_id IS NULL OR recurring_id IS NULL),
  CHECK (msi_plan_id IS NULL OR payment_method = 'card'),
  UNIQUE (msi_plan_id, installment_no)
);

CREATE INDEX expenses_date_ix     ON expenses (expense_date);
CREATE INDEX expenses_category_ix ON expenses (category_id, expense_date);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

INSERT INTO settings (key, value) VALUES
  ('schema_version', '2'),
  ('theme', 'light'),
  ('last_payment_method', 'card'),
  ('last_backup_at', NULL);

INSERT INTO categories (id, name, icon, color, sort_order) VALUES
  (1, 'House Upkeep', 'house',         'blue',   1),
  (2, 'Groceries',    'shopping-cart', 'green',  2),
  (3, 'Child',        'smile',         'amber',  3),
  (4, 'Medical',      'cross',         'red',    4),
  (5, 'Transport',    'car',           'purple', 5),
  (6, 'Eating out',   'utensils',      'teal',   6),
  (7, 'Others',       'layers',        'gray',   7);

INSERT INTO items (category_id, name) VALUES
  (1, 'Rent or mortgage'), (1, 'Electricity'), (1, 'Water'), (1, 'Gas'),
  (1, 'Internet'), (1, 'Maintenance'), (1, 'Cleaning'), (1, 'Repairs'),
  (2, 'Supermarket'), (2, 'Market'), (2, 'Bakery'), (2, 'Drinking water'),
  (3, 'School fees'), (3, 'School supplies'), (3, 'Clothes'), (3, 'Activities'), (3, 'Toys'),
  (4, 'Doctor'), (4, 'Medicines'), (4, 'Lab tests'), (4, 'Dentist'), (4, 'Insurance'),
  (5, 'Fuel'), (5, 'Taxi or app ride'), (5, 'Parking'), (5, 'Tolls'), (5, 'Car service'),
  (6, 'Restaurant'), (6, 'Coffee'), (6, 'Delivery'),
  (7, 'Phone'), (7, 'Subscriptions'), (7, 'Clothes'), (7, 'Gifts');
