import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './helper.mjs';
import { setItemActive } from '../js/catalog.js';
import { deleteExpense, lastItem, monthToDate, recentExpenses, saveExpense } from '../js/expenses.js';

const NOW = '2026-12-30 20:00:00';
const add = (db, change = {}) => saveExpense(db, {
  id: null, date: '2026-12-30', amount: 8500, categoryId: 2, itemId: 9, text: null, saveToList: false, payment: 'cash', ...change,
}, NOW);
const field = (name) => (err) => err.field === name;

test('saves an expense and remembers the payment method', () => {
  const db = open();
  add(db);
  const [e] = recentExpenses(db.query, '9999-12-31');
  assert.deepEqual([e.name, e.category, e.amount, e.expense_date, e.payment_method], ['Supermarket', 'Groceries', 8500, '2026-12-30', 'cash']);
  assert.equal(db.query("SELECT value FROM settings WHERE key = 'last_payment_method'")[0].value, 'cash');
});

test('says which field is wrong', () => {
  const db = open();
  assert.throws(() => add(db, { amount: null }), field('amount'));
  assert.throws(() => add(db, { amount: 0 }), field('amount'));
  assert.throws(() => add(db, { date: '2026-12-31' }), field('date'));
  assert.throws(() => add(db, { categoryId: null, itemId: null }), field('item'));
  assert.throws(() => add(db, { itemId: null }), field('item'));
  assert.throws(() => add(db, { itemId: null, text: '  ' }), field('text'));
  assert.equal(recentExpenses(db.query, '9999-12-31').length, 0);
});

test('free text stays out of the list unless asked', () => {
  const db = open();
  const items = () => db.query('SELECT COUNT(*) AS n FROM items')[0].n;
  add(db, { itemId: null, text: ' Birthday  cake ' });
  assert.equal(recentExpenses(db.query, '9999-12-31')[0].description, 'Birthday cake');
  assert.equal(items(), 34);
  add(db, { itemId: null, text: 'Birthday cake', saveToList: true });
  assert.equal(recentExpenses(db.query, '9999-12-31')[0].description, null);
  assert.equal(items(), 35);
});

test('saving free text to the list reuses an item that is already there', () => {
  const db = open();
  setItemActive(db, 11, false);
  add(db, { itemId: null, text: 'bakery', saveToList: true });
  assert.equal(recentExpenses(db.query, '9999-12-31')[0].item_id, 11);
  assert.equal(db.query('SELECT active FROM items WHERE id = 11')[0].active, 1);
});

test('the whole month is listed, and older ones fill it up to 8', () => {
  const db = open();
  for (let i = 0; i < 10; i += 1) add(db, { date: '2026-12-05' });
  add(db, { date: '2026-11-30' });
  assert.equal(recentExpenses(db.query, '2026-12-30').length, 10);
  assert.equal(recentExpenses(db.query, '2027-01-01').length, 8);
});

test('the last 8, newest date first and then newest entry', () => {
  const db = open();
  for (let day = 10; day < 20; day += 1) add(db, { date: `2026-12-${day}` });
  add(db, { date: '2026-12-15', amount: 100 });
  const rows = recentExpenses(db.query, '9999-12-31');
  assert.equal(rows.length, 8);
  assert.equal(rows[0].expense_date, '2026-12-19');
  assert.deepEqual(rows.filter((r) => r.expense_date === '2026-12-15').map((r) => r.amount), [100, 8500]);
});

test('month so far leaves out other months', () => {
  const db = open();
  assert.equal(monthToDate(db.query, '2026-12-30'), 0);
  add(db, { date: '2026-11-30' });
  add(db, { date: '2026-12-01', amount: 101 });
  add(db, { amount: 202 });
  assert.equal(monthToDate(db.query, '2026-12-30'), 303);
});

test('last item follows what was entered last, and skips items that are off', () => {
  const db = open();
  assert.equal(lastItem(db.query, 2), null);
  add(db, { itemId: 9 });
  add(db, { itemId: 10, date: '2026-12-01' });
  assert.equal(lastItem(db.query, 2), 10);
  setItemActive(db, 10, false);
  assert.equal(lastItem(db.query, 2), 9);
});

test('edit changes only that expense and not the remembered payment; delete removes it', () => {
  const db = open();
  add(db);
  add(db, { amount: 5000 });
  const id = recentExpenses(db.query, '9999-12-31')[0].id;
  add(db, { id, amount: 6000, categoryId: 1, itemId: null, text: 'Paint', payment: 'card' });
  const rows = recentExpenses(db.query, '9999-12-31');
  assert.deepEqual(rows.map((r) => [r.name, r.amount, r.category]), [['Paint', 6000, 'House Upkeep'], ['Supermarket', 8500, 'Groceries']]);
  assert.equal(db.query("SELECT value FROM settings WHERE key = 'last_payment_method'")[0].value, 'cash');
  deleteExpense(db, id);
  assert.equal(recentExpenses(db.query, '9999-12-31').length, 1);
});
