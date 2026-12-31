import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './helper.mjs';
import { monthToDate, saveExpense } from '../js/expenses.js';
import { listPlans, postDue, saveMsi } from '../js/plans.js';
import { listRecurring, postRecurring, saveRecurring } from '../js/recurring.js';
import { latestPurgeDate, purgeExpenses, purgePreview } from '../js/purge.js';

const NOW = '2026-12-31 09:00:00';
const TODAY = '2027-12-31'; // the purge happens a year later
const base = { amount: 10000, categoryId: 2, itemId: 9, text: null, saveToList: false, payment: 'card' };
const add = (db, date) => saveExpense(db, { ...base, id: null, date }, NOW);
const count = (db) => db.query('SELECT COUNT(*) AS n FROM expenses')[0].n;

test('deletes up to and including the date', () => {
  const db = open();
  ['2026-10-30', '2026-10-31', '2026-11-01'].forEach((d) => add(db, d));
  assert.deepEqual(purgePreview(db.query, '2026-10-31'), { expenses: 2, total: 20000, remaining: 1 });
  purgeExpenses(db, '2026-10-31', 2, TODAY);
  assert.equal(count(db), 1);
  assert.equal(monthToDate(db.query, '2026-11-30'), 10000);
});

test('an empty database gives zeros', () => {
  assert.deepEqual(purgePreview(open().query, TODAY), { expenses: 0, total: 0, remaining: 0 });
});

test('keeps everything else, and running plans carry on without repeating', () => {
  const db = open();
  saveMsi(db, { ...base, amount: 600000, date: '2026-11-10', months: 6 }, NOW);
  saveRecurring(db, { ...base, date: '2026-11-05', unit: 'month', every: 1, endDate: null }, NOW);
  const others = () => ['categories', 'items', 'msi_plans', 'recurring', 'settings'].map((t) => JSON.stringify(db.query(`SELECT * FROM ${t}`)));
  const before = others();
  purgeExpenses(db, '2026-12-31', 4, TODAY);
  assert.equal(count(db), 0);
  assert.deepEqual(others(), before);
  assert.equal(postDue(db, NOW) + postRecurring(db, NOW), 0);
  assert.equal(postDue(db, '2027-01-01 09:00:00') + postRecurring(db, '2027-01-01 09:00:00'), 2);
  assert.equal(listPlans(db.query)[0].installments_added, 3);
  assert.equal(listRecurring(db.query)[0].next_date, '2027-02-01');
});

test('the 12 months in the Summary are always kept', () => {
  assert.equal(latestPurgeDate('2026-12-31'), '2025-12-31');
  assert.equal(latestPurgeDate('2027-01-01'), '2026-01-31');
  assert.equal(latestPurgeDate('2028-01-15'), '2027-01-31');
  assert.equal(latestPurgeDate('2029-01-31'), '2028-01-31');
  assert.equal(latestPurgeDate('2029-02-01'), '2028-02-29');
});

test('refuses a date in the last 12 months, no date, or a count that changed', () => {
  const db = open();
  add(db, '2026-10-30');
  assert.throws(() => purgeExpenses(db, '2027-01-01', 1, TODAY), /up to 31 December 2026/);
  assert.throws(() => purgeExpenses(db, null, 1, TODAY), /Choose a date up to/);
  assert.throws(() => purgeExpenses(db, '2026-10-31', 5, TODAY), /changed/);
  assert.equal(count(db), 1);
});
