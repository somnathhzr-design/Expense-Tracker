import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { open, SQL } from './helper.mjs';
import { makeBackup, readBackup } from '../js/backup.js';
import { migrate, schemaVersion, SCHEMA_VERSION } from '../js/migrate.js';
import { postRecurring } from '../js/recurring.js';

const v1 = readFileSync(new URL('./schema-v1.sql', import.meta.url), 'utf8');

// Version 1 with an MSI plan and two recurring expenses, one of them paused.
function oldDatabase() {
  const sql = new SQL.Database();
  sql.exec(v1);
  sql.exec(`
    INSERT INTO msi_plans VALUES (1, '2026-12-26', 1200000, 12, 1, NULL, 'Washing machine', 1, 1);
    INSERT INTO recurring VALUES (1, 1, 5, NULL, 59900, 'card', 1, '2026-11-01', NULL, '2027-01-01', 1);
    INSERT INTO recurring VALUES (2, 1, NULL, 'Gym', 45000, 'cash', 2, '2026-12-10', '2027-06-30', '2027-02-01', 0);
    INSERT INTO expenses VALUES (1, '2026-12-26', 100000, 1, NULL, 'Washing machine', 'card', 1, 1, NULL, 'x');
    INSERT INTO expenses VALUES (2, '2026-11-01', 59900, 1, 5, NULL, 'card', NULL, NULL, 1, 'x');
    INSERT INTO expenses VALUES (3, '2026-12-01', 59900, 1, 5, NULL, 'card', NULL, NULL, 1, 'x');
    INSERT INTO expenses VALUES (4, '2026-12-10', 45000, 1, NULL, 'Gym', 'cash', NULL, NULL, 2, 'x');`);
  return sql;
}
const all = (sql, table) => JSON.stringify(sql.exec(`SELECT * FROM ${table}`));
const tables = (sql) => sql.exec("SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name")[0].values
  .map(([name, text]) => [name, text.replace(/--.*$/gm, '').replace(/"/g, '').replace(/\s+/g, ' ')]);

test('the upgrade keeps every row', () => {
  const sql = oldDatabase();
  const before = ['categories', 'items', 'msi_plans', 'expenses'].map((t) => all(sql, t));
  assert.equal(migrate(sql), true);
  assert.deepEqual(['categories', 'items', 'msi_plans', 'expenses'].map((t) => all(sql, t)), before);
  assert.deepEqual(sql.exec('SELECT * FROM recurring')[0].values, [
    [1, 1, 5, null, 59900, 'card', 'month', 1, '2026-11-01', null, '2027-01-01', 1],
    [2, 1, null, 'Gym', 45000, 'cash', 'month', 2, '2026-12-10', '2027-06-30', '2027-02-01', 0],
  ]);
  assert.equal(migrate(sql), false);
});

test('an upgraded database has the same tables as a new one', () => {
  const sql = oldDatabase();
  migrate(sql);
  assert.deepEqual(tables(sql), tables(open().sql));
  assert.equal(schemaVersion(open().sql), SCHEMA_VERSION);
});

test('the link from expenses to recurring still works', () => {
  const sql = oldDatabase();
  migrate(sql);
  assert.throws(() => sql.run('DELETE FROM recurring WHERE id = 1'), /FOREIGN KEY/);
  const db = open(sql.export());
  assert.equal(postRecurring(db, '2027-01-02 09:00:00'), 1);
});

test('a failed upgrade changes nothing', () => {
  const sql = oldDatabase();
  sql.run('CREATE TABLE recurring_new (id INTEGER)');
  const before = all(sql, 'recurring');
  assert.throws(() => migrate(sql));
  assert.equal(all(sql, 'recurring'), before);
  assert.equal(schemaVersion(sql), 1);
});

test('a backup from version 1 is upgraded when restored', () => {
  const backup = readBackup(SQL, makeBackup(SQL, oldDatabase().export(), '2026-12-31 09:00:00'));
  assert.equal(backup.expenses, 4);
  const sql = new SQL.Database(backup.bytes);
  assert.equal(schemaVersion(sql), SCHEMA_VERSION);
  assert.equal(sql.exec('SELECT COUNT(*) FROM recurring')[0].values[0][0], 2);
});
