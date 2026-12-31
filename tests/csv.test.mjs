import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './helper.mjs';
import { makeCsv } from '../js/csv.js';
import { saveExpense } from '../js/expenses.js';
import { saveMsi } from '../js/plans.js';
import { saveRecurring } from '../js/recurring.js';

const NOW = '2026-12-31 09:00:00';
const base = { id: null, date: '2026-12-31', amount: 128450, categoryId: 2, itemId: 9, text: null, saveToList: false, payment: 'cash' };
const lines = (db) => makeCsv(db.query).split('\r\n');

test('starts with the byte order mark and the header, also when empty', () => {
  assert.equal(makeCsv(open().query), '\uFEFFDate,Category,Item,Amount,Payment method,Type,Installment\r\n');
});

test('normal, MSI and recurring, oldest first', () => {
  const db = open();
  saveExpense(db, base, NOW);
  saveMsi(db, { ...base, date: '2026-12-10', amount: 100000, payment: 'card', months: 3 }, NOW);
  saveRecurring(db, { ...base, date: '2026-12-05', amount: 5, unit: 'month', every: 1, endDate: null }, NOW);
  assert.deepEqual(lines(db).slice(1), [
    '2026-12-05,Groceries,Supermarket,0.05,Cash,Recurring,',
    '2026-12-10,Groceries,Supermarket,333.33,Card,MSI,1 of 3',
    '2026-12-31,Groceries,Supermarket,1284.50,Cash,Normal,',
    '',
  ]);
});

test('accents, commas, quotes and text that looks like a formula', () => {
  const db = open();
  ['Café, "grande"', '=1+1', '-5'].forEach((text) => saveExpense(db, { ...base, itemId: null, text }, NOW));
  assert.deepEqual(lines(db).slice(1, 4).map((l) => l.slice('2026-12-31,Groceries,'.length)), [
    '"Café, ""grande""",1284.50,Cash,Normal,', "'=1+1,1284.50,Cash,Normal,", "'-5,1284.50,Cash,Normal,",
  ]);
});
