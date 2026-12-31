import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './helper.mjs';
import { monthExpenses, saveExpense } from '../js/expenses.js';
import { comparison, firstMonth, monthSummary, percent, thousands, wholePesos, yearTotals } from '../js/summary.js';

const NOW = '2027-12-31 09:00:00';
const add = (db, date, amount, categoryId = 2, payment = 'card') => saveExpense(db, {
  id: null, date, amount, categoryId, itemId: null, text: 'Test', saveToList: false, payment,
}, NOW);

test('the current month is compared up to the same day, a past month in full', () => {
  assert.deepEqual(comparison('2026-12-01', '2026-12-15'), { from: '2026-11-01', to: '2026-11-15', label: '1–15 November' });
  assert.deepEqual(comparison('2026-12-01', '2026-12-31'), { from: '2026-11-01', to: '2026-11-30', label: '1–30 November' });
  assert.deepEqual(comparison('2027-03-01', '2027-03-30'), { from: '2027-02-01', to: '2027-02-28', label: '1–28 February' });
  assert.deepEqual(comparison('2027-01-01', '2027-01-01'), { from: '2026-12-01', to: '2026-12-01', label: '1 December' });
  assert.deepEqual(comparison('2026-11-01', '2026-12-15'), { from: '2026-10-01', to: '2026-10-31', label: 'October' });
});

test('totals, cash and card, largest category first, only that month', () => {
  const db = open();
  add(db, '2026-11-15', 700);
  add(db, '2026-11-16', 9000); // after the same day, not compared
  add(db, '2026-12-01', 1000, 2, 'cash');
  add(db, '2026-12-15', 2000, 2);
  add(db, '2026-12-15', 5000, 1);
  add(db, '2027-01-01', 8000);
  const s = monthSummary(db.query, '2026-12-01', '2026-12-15');
  assert.deepEqual([s.total, s.cash, s.card, s.previous], [8000, 1000, 7000, 700]);
  assert.deepEqual(s.categories.map((c) => [c.name, c.total, c.cash, c.card]),
    [['House Upkeep', 5000, 0, 5000], ['Groceries', 3000, 1000, 2000]]);
  assert.equal(monthSummary(db.query, '2026-11-01', '2026-12-15').total, 9700);
});

test('an empty month gives zeros', () => {
  const s = monthSummary(open().query, '2026-12-01', '2026-12-15');
  assert.deepEqual([s.total, s.cash, s.card, s.previous, s.categories.length], [0, 0, 0, 0, 0]);
});

test('eight categories are all shown, nine become seven and Rest', () => {
  const db = open();
  db.run("INSERT INTO categories (id, name, icon, color, sort_order) VALUES (8, 'Pets', 'heart', 'red', 8), (9, 'Travel', 'plane', 'blue', 9)");
  for (let id = 1; id <= 8; id++) add(db, '2026-12-01', 1000 - id, id);
  assert.equal(monthSummary(db.query, '2026-12-01', '2026-12-15').categories.length, 8);
  add(db, '2026-12-01', 1, 9, 'cash');
  const s = monthSummary(db.query, '2026-12-01', '2026-12-15');
  assert.equal(s.categories.length, 8);
  assert.deepEqual(s.categories[7], { ids: [8, 9], name: 'Rest', color: 'rest', total: 993, cash: 1, card: 992 });
  assert.equal(s.categories.reduce((n, c) => n + c.total, 0), s.total);
  assert.equal(monthExpenses(db.query, '2026-12-01', { categoryIds: [8, 9] }).length, 2);
});

test('the expenses behind a row match it', () => {
  const db = open();
  add(db, '2026-11-30', 1, 2, 'cash');
  add(db, '2026-12-01', 2, 2, 'cash');
  add(db, '2026-12-31', 3, 2);
  add(db, '2026-12-31', 4, 1, 'cash');
  add(db, '2027-01-01', 5, 2);
  const amounts = (filter) => monthExpenses(db.query, '2026-12-01', filter).map((e) => e.amount);
  assert.deepEqual(amounts({ categoryIds: [2] }), [3, 2]);
  assert.deepEqual(amounts({ payment: 'cash' }), [4, 2]);
});

test('the chart has 12 months ending with the current one', () => {
  const db = open();
  add(db, '2025-12-31', 1);
  add(db, '2026-01-01', 2, 2, 'cash');
  add(db, '2026-12-15', 3);
  const y = yearTotals(db.query, '2026-12-15');
  assert.equal(y.length, 12);
  assert.deepEqual(y[0], { month: '2026-01-01', total: 2, cash: 2, card: 0 });
  assert.deepEqual(y[1], { month: '2026-02-01', total: 0, cash: 0, card: 0 });
  assert.deepEqual(y[11], { month: '2026-12-01', total: 3, cash: 0, card: 3 });
  assert.equal(firstMonth(db.query, '2026-12-15'), '2025-12-01');
  assert.equal(firstMonth(open().query, '2026-12-15'), '2026-01-01');
});

test('whole pesos, percentages and thousands', () => {
  assert.deepEqual([0, 49, 742050, 123456789].map(wholePesos), ['$0', '$0', '$7,421', '$1,234,568']);
  assert.deepEqual([percent(1, 3), percent(1, 1000), percent(5, 5)], ['33%', '<1%', '100%']);
  assert.deepEqual([0, 100, 40000, 250000, 300000, 995000, 999000, 3750000].map(thousands), ['0', '<0.1', '0.4', '2.5', '3', '10', '10', '38']);
});
