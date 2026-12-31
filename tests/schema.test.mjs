import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const initSqlJs = createRequire(import.meta.url)('../vendor/sql-wasm.js');
const SQL = await initSqlJs();
const schema = readFileSync(new URL('../docs/schema.sql', import.meta.url), 'utf8');

function newDb() {
  const db = new SQL.Database();
  db.exec(schema);
  return db;
}
const count = (db, table) => db.exec(`SELECT COUNT(*) FROM ${table}`)[0].values[0][0];
function addExpense(db, change = {}) {
  const e = { date: '2026-12-30', amount: 128450, category: 2, item: 9, text: null, ...change };
  db.run(`INSERT INTO expenses (expense_date, amount, category_id, item_id, description, payment_method, created_at)
          VALUES (?, ?, ?, ?, ?, 'cash', '2026-12-30 20:00:00')`, [e.date, e.amount, e.category, e.item, e.text]);
}

test('starting data: 7 categories and 34 items', () => {
  const db = newDb();
  assert.equal(count(db, 'categories'), 7);
  assert.equal(count(db, 'items'), 34);
});

test('accepts a normal expense and a free-text one', () => {
  const db = newDb();
  addExpense(db);
  addExpense(db, { item: null, text: 'Something else' });
  assert.equal(count(db, 'expenses'), 2);
});

test('rejects an item from another category', () => {
  assert.throws(() => addExpense(newDb(), { item: 1 }), /FOREIGN KEY/);
});

test('rejects dates that are not real YYYY-MM-DD dates', () => {
  for (const date of ['31/12/26', '2026-02-30', '2026-1-5', '2026-12-30 10:00', 'now']) {
    assert.throws(() => addExpense(newDb(), { date }), undefined, date);
  }
});

test('rejects amounts that are not whole centavos above zero', () => {
  for (const amount of [100.5, 0, -1, 'abc']) {
    assert.throws(() => addExpense(newDb(), { amount }), /CHECK/, String(amount));
  }
});

test('category and item names ignore case', () => {
  const db = newDb();
  assert.throws(() => db.run("INSERT INTO categories (name, icon, color, sort_order) VALUES ('groceries', 'x', 'blue', 8)"), /UNIQUE/);
  assert.throws(() => db.run("INSERT INTO items (category_id, name) VALUES (2, 'BAKERY')"), /UNIQUE/);
});

test('recurring: open end date is allowed, a monthly next_date must be the 1st', () => {
  const add = (next) => newDb().run(`INSERT INTO recurring (category_id, item_id, amount, payment_method, start_date, next_date)
    VALUES (1, 5, 59900, 'card', '2026-12-10', ?)`, [next]);
  add('2027-01-01');
  assert.throws(() => add('2027-01-02'), /CHECK/);
  assert.throws(() => add('2027-13-01'), /CHECK/);
});
