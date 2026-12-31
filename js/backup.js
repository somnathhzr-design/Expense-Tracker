// Rules for backup and restore. No screen code here, so the rules can be tested.
// A backup file is the complete SQLite database. `SQL` is the sql.js library.
import { RuleError } from './catalog.js';
import { SCHEMA_VERSION, migrate, schemaVersion } from './migrate.js';
import { daysBetween } from './rules.js';

export const REMIND_AFTER_DAYS = 7;

const COLUMNS = {
  categories: 'id name icon color sort_order active',
  items: 'id category_id name active',
  msi_plans: 'id purchase_date total_amount months category_id item_id description installments_added active',
  recurring: 'id category_id item_id description amount payment_method unit every_n start_date end_date next_date active',
  expenses: 'id expense_date amount category_id item_id description payment_method msi_plan_id installment_no recurring_id created_at',
  settings: 'key value',
};
// Tables that were different in older versions.
const OLD_COLUMNS = {
  1: { recurring: 'id category_id item_id description amount payment_method every_n_months start_date end_date next_month active' },
};

// Settings from the storage test in step 1, no longer used.
export const removeTestSettings = (run) => run("DELETE FROM settings WHERE key LIKE 'storage_test%'");

// The file records its own date as the last backup, so that stays right after a restore.
export function makeBackup(SQL, bytes, now) {
  const copy = new SQL.Database(bytes);
  try {
    copy.run("UPDATE settings SET value = ? WHERE key = 'last_backup_at'", [now]);
    return copy.export();
  } finally {
    copy.close();
  }
}

// Checks a file before it may replace anything. Returns its data and what it holds.
export function readBackup(SQL, bytes) {
  const wrong = () => new RuleError('This is not an Expense Tracker backup file.');
  if (new TextDecoder().decode(bytes.subarray(0, 15)) !== 'SQLite format 3') throw wrong();
  const file = new SQL.Database(bytes);
  try {
    const list = (sql) => (file.exec(sql)[0]?.values ?? []);
    let version;
    try {
      if (list('PRAGMA integrity_check')[0][0] !== 'ok') throw new RuleError('This backup file is damaged.');
      version = schemaVersion(file);
    } catch (err) {
      throw err instanceof RuleError ? err : wrong();
    }
    if (version > SCHEMA_VERSION) {
      throw new RuleError('This backup is from a newer version of the app. Update the app first.');
    }
    const extras = list("SELECT name FROM sqlite_master WHERE type IN ('trigger', 'view')");
    const complete = Object.entries({ ...COLUMNS, ...OLD_COLUMNS[version] }).every(([table, columns]) =>
      list(`PRAGMA table_info(${table})`).map((c) => c[1]).join(' ') === columns);
    if (!(version >= 1) || extras.length || !complete) throw wrong();
    if (list('PRAGMA foreign_key_check').length) throw new RuleError('This backup file is damaged.');

    migrate(file); // a backup from an older version of the app
    removeTestSettings((sql) => file.run(sql));
    const [[expenses, latest]] = list('SELECT COUNT(*), MAX(expense_date) FROM expenses');
    const madeAt = list("SELECT value FROM settings WHERE key = 'last_backup_at'")[0]?.[0] ?? null;
    return { bytes: file.export(), expenses, latest, madeAt };
  } finally {
    file.close();
  }
}

// days: since the last backup, or null if there was none.
// due: time to remind. Without a backup, the days count from the first expense entered.
export function backupStatus(query, today) {
  const last = query("SELECT value FROM settings WHERE key = 'last_backup_at'")[0]?.value ?? null;
  const [{ added, first }] = query(`SELECT COUNT(*) AS added, MIN(created_at) AS first
                                      FROM expenses WHERE created_at > ?`, [last ?? '']);
  const since = last ?? first;
  const days = since ? daysBetween(since.slice(0, 10), today) : 0;
  return { last, added, days: last ? days : null, due: added > 0 && days >= REMIND_AFTER_DAYS };
}
