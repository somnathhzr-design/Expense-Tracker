import test from 'node:test';
import assert from 'node:assert/strict';
import { open, SQL } from './helper.mjs';
import { deleteExpense, recentExpenses } from '../js/expenses.js';
import { makeBackup, readBackup } from '../js/backup.js';
import {
  deleteRecurring, isRecurringDue, listRecurring, pauseRecurring, postRecurring, resumeRecurring, saveRecurring, updateRecurring,
} from '../js/recurring.js';

const at = (date) => `${date} 09:00:00`;
const base = { amount: 59900, categoryId: 1, itemId: 5, text: null, saveToList: false, payment: 'card', every: 1, endDate: null };
const add = (db, date, change = {}, today = date) => saveRecurring(db, { ...base, date, ...change }, at(today));
const post = (db, date) => postRecurring(db, at(date));
const dates = (db) => db.query('SELECT expense_date AS d FROM expenses ORDER BY 1').map((r) => r.d);
const only = (db) => listRecurring(db.query)[0];

test('every 2 months from 10 January: 1 March, 1 May, 1 July', () => {
  const db = open();
  add(db, '2027-01-10', { every: 2 });
  assert.equal(isRecurringDue(db.query, '2027-02-28'), false);
  assert.equal(post(db, '2027-07-15'), 3);
  assert.deepEqual(dates(db), ['2027-01-10', '2027-03-01', '2027-05-01', '2027-07-01']);
  assert.equal(post(db, '2027-07-15'), 0);
});

test('end date 30 June: posted on 1 June, not on 1 July', () => {
  const db = open();
  add(db, '2027-05-10', { endDate: '2027-06-30' });
  post(db, '2027-08-01');
  assert.deepEqual(dates(db), ['2027-05-10', '2027-06-01']);
  assert.equal(only(db).state, 'ended');
});

test('an end date on the 1st still counts', () => {
  const db = open();
  add(db, '2027-05-10', { endDate: '2027-06-01' });
  post(db, '2027-08-01');
  assert.equal(dates(db).length, 2);
});

test('a past first date records what is already due', () => {
  const db = open();
  assert.equal(add(db, '2026-10-20', {}, '2026-12-31'), 3);
  assert.deepEqual(dates(db), ['2026-10-20', '2026-11-01', '2026-12-01']);
});

test('a new amount applies to future expenses only', () => {
  const db = open();
  add(db, '2026-12-10');
  updateRecurring(db, { ...base, id: 1, amount: 65000 }, at('2026-12-31'));
  post(db, '2027-01-01');
  assert.deepEqual(recentExpenses(db.query).map((e) => e.amount), [65000, 59900]);
});

test('changing how often counts from the first month and adds nothing for the past', () => {
  const db = open();
  add(db, '2027-01-10');
  post(db, '2027-04-05');
  updateRecurring(db, { ...base, id: 1, every: 3 }, at('2027-04-05'));
  assert.equal(only(db).next_month, '2027-07-01');
  assert.equal(dates(db).length, 4);
});

test('resuming skips the paused months', () => {
  const db = open();
  add(db, '2026-12-10');
  pauseRecurring(db, 1);
  assert.equal(post(db, '2027-03-20'), 0);
  resumeRecurring(db, 1, at('2027-03-20'));
  assert.deepEqual(dates(db), ['2026-12-10']);
  assert.equal(only(db).next_month, '2027-04-01');
});

test('pausing and resuming within the month changes nothing', () => {
  const db = open();
  add(db, '2026-12-10');
  post(db, '2027-01-01');
  pauseRecurring(db, 1);
  resumeRecurring(db, 1, at('2027-01-01'));
  assert.deepEqual(dates(db), ['2026-12-10', '2027-01-01']);
  assert.equal(only(db).next_month, '2027-02-01');
});

test('a later end date on an ended expense skips the gap', () => {
  const db = open();
  add(db, '2026-05-10', { endDate: '2026-06-30' }, '2026-06-05');
  updateRecurring(db, { ...base, id: 1, endDate: '2027-06-30' }, at('2026-09-10'));
  assert.equal(only(db).next_month, '2026-10-01');
  assert.equal(dates(db).length, 2);
});

test('a deleted expense does not come back, and deleting the definition keeps history', () => {
  const db = open();
  add(db, '2026-12-10');
  post(db, '2027-01-05');
  deleteExpense(db, recentExpenses(db.query)[0].id);
  assert.equal(post(db, '2027-01-05'), 0);
  deleteRecurring(db, 1);
  assert.deepEqual(dates(db), ['2026-12-10']);
  assert.equal(listRecurring(db.query).length, 0);
});

test('says what is wrong with the settings', () => {
  const db = open();
  assert.throws(() => add(db, '2026-12-10', { every: 13 }), (e) => e.field === 'recurring');
  assert.throws(() => add(db, '2026-12-10', { endDate: '2026-12-09' }), (e) => e.field === 'recurring');
});

test('backup, then restore: nothing is posted twice', () => {
  const db = open();
  add(db, '2026-12-10');
  post(db, '2027-01-02');
  const again = open(readBackup(SQL, makeBackup(SQL, db.sql.export(), at('2027-01-02'))).bytes);
  assert.equal(post(again, '2027-01-02'), 0);
  assert.equal(post(again, '2027-02-02'), 1);
});
