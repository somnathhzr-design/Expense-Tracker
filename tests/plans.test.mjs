import test from 'node:test';
import assert from 'node:assert/strict';
import { open, SQL } from './helper.mjs';
import { deleteExpense, recentExpenses, saveExpense } from '../js/expenses.js';
import { makeBackup, readBackup } from '../js/backup.js';
import { deletePlan, installmentAmount, isPostingDue, listPlans, postDue, saveMsi, stopPlan } from '../js/plans.js';

const at = (date) => `${date} 09:00:00`;
const buy = (db, date, change = {}, today = date) => saveMsi(db, {
  date, amount: 1200000, categoryId: 1, itemId: null, text: 'Washing machine', saveToList: false, payment: 'card', months: 12, ...change,
}, at(today));
const posted = (db) => db.query('SELECT expense_date AS d, amount AS a, installment_no AS n FROM expenses ORDER BY msi_plan_id, installment_no')
  .map((r) => [r.n, r.d, r.a]);

test('$1,000.00 over 3 months is 333.33, 333.33 and 333.34', () => {
  assert.deepEqual([1, 2, 3].map((n) => installmentAmount(100000, 3, n)), [33333, 33333, 33334]);
});

test('the installments always add up to the full amount', () => {
  for (const total of [24, 25, 99999, 1234567, 9999999999]) {
    for (const months of [3, 6, 9, 12, 18, 24]) {
      let sum = 0;
      for (let n = 1; n <= months; n += 1) sum += installmentAmount(total, months, n);
      assert.equal(sum, total);
    }
  }
});

test('saving records only installment 1', () => {
  const db = open();
  assert.equal(buy(db, '2026-12-26'), 1);
  assert.deepEqual(posted(db), [[1, '2026-12-26', 100000]]);
  assert.equal(recentExpenses(db.query, '9999-12-31')[0].msi_months, 12);
});

test('bought 31 January, opened 1 February: installment 2 is dated 1 February', () => {
  const db = open();
  buy(db, '2027-01-31');
  assert.equal(isPostingDue(db.query, '2027-01-31'), false);
  assert.equal(isPostingDue(db.query, '2027-02-01'), true);
  postDue(db, at('2027-02-01'));
  assert.deepEqual(posted(db)[1], [2, '2027-02-01', 100000]);
});

test('bought 26 December, next opened 15 March: 2, 3 and 4 are filled in, once', () => {
  const db = open();
  buy(db, '2026-12-26');
  assert.equal(postDue(db, at('2027-03-15')), 3);
  assert.deepEqual(posted(db).slice(1).map((r) => r[1]), ['2027-01-01', '2027-02-01', '2027-03-01']);
  assert.equal(postDue(db, at('2027-03-15')), 0);
  assert.equal(isPostingDue(db.query, '2027-03-31'), false);
});

test('bought on the 1st: the next one is the 1st of the next month', () => {
  const db = open();
  buy(db, '2026-12-01');
  postDue(db, at('2026-12-31'));
  assert.equal(posted(db).length, 1);
});

test('a past purchase records at once what is already due, and never more than the plan', () => {
  const db = open();
  assert.equal(buy(db, '2026-10-20', { months: 3, amount: 100000 }, '2026-12-31'), 3);
  assert.deepEqual(posted(db), [[1, '2026-10-20', 33333], [2, '2026-11-01', 33333], [3, '2026-12-01', 33334]]);
  assert.equal(postDue(db, at('2028-01-01')), 0);
  assert.deepEqual([listPlans(db.query)[0].state, listPlans(db.query)[0].left], ['complete', 0]);
});

test('a deleted installment does not come back', () => {
  const db = open();
  buy(db, '2026-12-26');
  postDue(db, at('2027-01-01'));
  deleteExpense(db, recentExpenses(db.query, '9999-12-31')[0].id);
  assert.equal(postDue(db, at('2027-01-20')), 0);
  assert.equal(posted(db).length, 1);
});

test('editing one installment keeps it in the plan', () => {
  const db = open();
  buy(db, '2026-12-26');
  const [e] = recentExpenses(db.query, '9999-12-31');
  saveExpense(db, { id: e.id, date: '2026-12-27', amount: 90000, categoryId: 1, itemId: null, text: 'Washer', saveToList: false, payment: 'card' }, at('2026-12-31'));
  assert.deepEqual(posted(db), [[1, '2026-12-27', 90000]]);
  assert.equal(recentExpenses(db.query, '9999-12-31')[0].msi_plan_id, e.msi_plan_id);
});

test('stopping keeps what is recorded; deleting removes it', () => {
  const db = open();
  buy(db, '2026-12-26');
  buy(db, '2026-12-27', { text: 'Phone' });
  const [phone, washer] = listPlans(db.query);
  stopPlan(db, washer.id);
  assert.equal(postDue(db, at('2027-01-05')), 1);
  assert.equal(posted(db).length, 3);
  assert.deepEqual(listPlans(db.query).map((p) => p.state), ['running', 'stopped']);
  deletePlan(db, phone.id);
  assert.deepEqual(posted(db), [[1, '2026-12-26', 100000]]);
});

test('refuses cash, a missing number of months and an amount too small', () => {
  const db = open();
  assert.throws(() => buy(db, '2026-12-26', { payment: 'cash' }), (e) => e.field === 'msi');
  assert.throws(() => buy(db, '2026-12-26', { months: null }), (e) => e.field === 'msi');
  assert.throws(() => buy(db, '2026-12-26', { amount: 11 }), (e) => e.field === 'amount');
  assert.equal(listPlans(db.query).length, 0);
});

test('backup, then restore: nothing is posted twice, and missed months are filled in', () => {
  const db = open();
  buy(db, '2026-12-26');
  postDue(db, at('2027-01-02'));
  const { bytes } = readBackup(SQL, makeBackup(SQL, db.sql.export(), at('2027-01-02')));
  const again = open(bytes);
  assert.equal(postDue(again, at('2027-01-02')), 0);
  assert.equal(postDue(again, at('2027-02-02')), 1);
});
