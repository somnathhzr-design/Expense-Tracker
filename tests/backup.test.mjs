import test from 'node:test';
import assert from 'node:assert/strict';
import { open, SQL } from './helper.mjs';
import { backupStatus, makeBackup, readBackup } from '../js/backup.js';
import { saveExpense } from '../js/expenses.js';

const add = (db, now) => saveExpense(db, {
  id: null, date: now.slice(0, 10), amount: 8500, categoryId: 2, itemId: 9, text: null, saveToList: false, payment: 'cash',
}, now);
const dump = (sql) => ['categories', 'items', 'msi_plans', 'recurring', 'expenses', 'settings']
  .map((t) => JSON.stringify(sql.exec(`SELECT * FROM ${t}`)));

test('backup, then restore, gives the same data', () => {
  const db = open();
  add(db, '2026-12-29 10:00:00');
  add(db, '2026-12-30 20:00:00');
  const backup = readBackup(SQL, makeBackup(SQL, db.sql.export(), '2026-12-31 09:00:00'));
  assert.deepEqual([backup.expenses, backup.latest, backup.madeAt], [2, '2026-12-30', '2026-12-31 09:00:00']);
  db.run("UPDATE settings SET value = '2026-12-31 09:00:00' WHERE key = 'last_backup_at'");
  assert.deepEqual(dump(new SQL.Database(backup.bytes)), dump(db.sql));
});

test('making a backup does not change the database in use', () => {
  const db = open();
  makeBackup(SQL, db.sql.export(), '2026-12-31 09:00:00');
  assert.equal(backupStatus(db.query, '2026-12-31').last, null);
});

test('refuses files that are not a backup', () => {
  const bytes = (text) => new TextEncoder().encode(text);
  assert.throws(() => readBackup(SQL, bytes('')), /not an Expense Tracker/);
  assert.throws(() => readBackup(SQL, bytes('date,category\n')), /not an Expense Tracker/);
  assert.throws(() => readBackup(SQL, bytes(`SQLite format 3\0${'x'.repeat(5000)}`)), /not an Expense Tracker/);
  const other = new SQL.Database();
  other.run('CREATE TABLE notes (id INTEGER)');
  assert.throws(() => readBackup(SQL, other.export()), /not an Expense Tracker/);
});

test('refuses a cut-off, altered or newer backup', () => {
  const change = (sql) => { const db = open(); db.sql.exec(sql); return db.sql.export(); };
  const whole = change('SELECT 1');
  assert.throws(() => readBackup(SQL, whole.slice(0, whole.length / 2)));
  assert.throws(() => readBackup(SQL, change('ALTER TABLE expenses DROP COLUMN created_at')), /not an Expense Tracker/);
  assert.throws(() => readBackup(SQL, change('CREATE TRIGGER t AFTER INSERT ON expenses BEGIN DELETE FROM items; END')), /not an Expense Tracker/);
  assert.throws(() => readBackup(SQL, change('PRAGMA foreign_keys = OFF; UPDATE items SET category_id = 99 WHERE id = 1')), /damaged/);
  assert.throws(() => readBackup(SQL, change("UPDATE settings SET value = '99' WHERE key = 'schema_version'")), /newer version/);
});

test('reminds after 7 days, and only with new expenses', () => {
  const db = open();
  assert.deepEqual(backupStatus(db.query, '2026-12-30'), { last: null, added: 0, days: null, due: false });
  add(db, '2026-12-20 10:00:00');
  assert.equal(backupStatus(db.query, '2026-12-26').due, false);
  assert.equal(backupStatus(db.query, '2026-12-27').due, true);
  db.run("UPDATE settings SET value = '2026-12-27 12:00:00' WHERE key = 'last_backup_at'");
  assert.deepEqual(backupStatus(db.query, '2027-01-05'), { last: '2026-12-27 12:00:00', added: 0, days: 9, due: false });
  add(db, '2026-12-28 10:00:00');
  assert.deepEqual(backupStatus(db.query, '2027-01-02'), { last: '2026-12-27 12:00:00', added: 1, days: 6, due: false });
  assert.equal(backupStatus(db.query, '2027-01-03').due, true);
});
