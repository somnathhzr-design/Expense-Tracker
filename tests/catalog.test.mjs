import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as catalog from '../js/catalog.js';

const SQL = await createRequire(import.meta.url)('../vendor/sql-wasm.js')();
const schema = readFileSync(new URL('../docs/schema.sql', import.meta.url), 'utf8');

function open() {
  const sql = new SQL.Database();
  sql.exec(schema);
  const run = (text, params = []) => sql.run(text, params);
  const query = (text, params = []) => {
    const st = sql.prepare(text, params);
    const rows = [];
    while (st.step()) rows.push(st.getAsObject());
    st.free();
    return rows;
  };
  return { run, query };
}
const names = (db) => catalog.listCatalog(db.query).filter((c) => c.active).map((c) => c.name);
const find = (db, id) => catalog.listCatalog(db.query).find((c) => c.id === id);
const spend = (db) => db.run(`INSERT INTO expenses (expense_date, amount, category_id, item_id, payment_method, created_at)
  VALUES ('2026-12-30', 100, 2, 9, 'cash', 'x')`);
const look = { icon: 'gift', color: 'red' };

test('adds a category at the end, or at a chosen position', () => {
  const db = open();
  catalog.saveCategory(db, { name: '  Pets   and garden ', ...look });
  assert.equal(names(db).at(-1), 'Pets and garden');
  catalog.saveCategory(db, { name: 'First', ...look, position: 1 });
  assert.equal(names(db)[0], 'First');
});

test('moving a category keeps the others in order', () => {
  const db = open();
  catalog.saveCategory(db, { id: 7, name: 'Others', ...look, position: 2 });
  assert.deepEqual(names(db), ['House Upkeep', 'Others', 'Groceries', 'Child', 'Medical', 'Transport', 'Eating out']);
  assert.deepEqual(db.query('SELECT sort_order AS n FROM categories WHERE active = 1 ORDER BY 1').map((r) => r.n), [1, 2, 3, 4, 5, 6, 7]);
});

test('refuses empty, long and repeated names, also with accents', () => {
  const db = open();
  const add = (name) => catalog.saveCategory(db, { name, ...look });
  assert.throws(() => add('   '), /Enter a name/);
  assert.throws(() => add('x'.repeat(41)), /at most 40/);
  assert.throws(() => add('GROCERIES'), /already exists/);
  add('Educación');
  assert.throws(() => add('EDUCACIÓN'), /already exists/);
});

test('a name can change only its case, and an item name can repeat in another category', () => {
  const db = open();
  catalog.saveCategory(db, { id: 2, name: 'GROCERIES', ...look });
  assert.equal(find(db, 2).name, 'GROCERIES');
  catalog.saveItem(db, { categoryId: 2, name: 'Clothes' });
  assert.throws(() => catalog.saveItem(db, { categoryId: 2, name: 'clothes' }), /already exists/);
});

test('a repeated name that is off says to turn it back on', () => {
  const db = open();
  catalog.setItemActive(db, 9, false);
  assert.throws(() => catalog.saveItem(db, { categoryId: 2, name: 'supermarket' }), /Turn it back on/);
});

test('used categories and items can be turned off but not deleted', () => {
  const db = open();
  spend(db);
  assert.equal(find(db, 2).used, 1);
  assert.throws(() => catalog.deleteCategory(db, 2), /only be turned off/);
  assert.throws(() => catalog.deleteItem(db, 9), /only be turned off/);
  catalog.setItemActive(db, 9, false);
  catalog.setCategoryActive(db, 2, false);
  assert.equal(names(db).includes('Groceries'), false);
  assert.equal(db.query('SELECT COUNT(*) AS n FROM expenses')[0].n, 1);
});

test('an unused category is deleted with its items', () => {
  const db = open();
  catalog.deleteCategory(db, 3);
  assert.equal(find(db, 3), undefined);
  assert.equal(db.query('SELECT COUNT(*) AS n FROM items')[0].n, 29);
});

test('turning a category back on puts it last', () => {
  const db = open();
  catalog.setCategoryActive(db, 1, false);
  assert.equal(names(db)[0], 'Groceries');
  catalog.setCategoryActive(db, 1, true);
  assert.equal(names(db).at(-1), 'House Upkeep');
});

test('the last active category stays on', () => {
  const db = open();
  for (const id of [2, 3, 4, 5, 6, 7]) catalog.setCategoryActive(db, id, false);
  assert.throws(() => catalog.setCategoryActive(db, 1, false), /at least one/);
  assert.throws(() => catalog.deleteCategory(db, 1), /at least one/);
});
