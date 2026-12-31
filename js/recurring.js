// Rules for recurring expenses. No screen code here, so the rules can be tested.
// `next_month` is the date of the next expense. It moves forward as expenses are recorded.
import { RuleError } from './catalog.js';
import { checkExpense, rememberPayment } from './expenses.js';
import { addMonths } from './rules.js';

const later = (a, b) => (a > b ? a : b);

// The first scheduled date on or after `from`, counted from the month of the first expense.
export function scheduledFrom(startDate, every, from) {
  let date = addMonths(startDate, every);
  while (date < from) date = addMonths(date, every);
  return date;
}

// How many expenses exist by `today`, the first one included.
export function recurringDue(startDate, every, endDate, today) {
  let due = 1;
  for (let date = addMonths(startDate, every); date <= today && (!endDate || date <= endDate); date = addMonths(date, every)) due += 1;
  return due;
}

const ADD_EXPENSE = `
  INSERT INTO expenses (expense_date, amount, category_id, item_id, description, payment_method, recurring_id, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

function check(db, e, startDate, today) {
  const found = checkExpense(db, { ...e, date: startDate }, today);
  if (!Number.isInteger(e.every) || e.every < 1 || e.every > 12) throw new RuleError('Choose from 1 to 12 months.', 'recurring');
  if (e.endDate && e.endDate < startDate) throw new RuleError('The end date is before the first expense.', 'recurring');
  return found;
}

// Saves the definition with its first expense, then any others already due. Returns how many were recorded.
export function saveRecurring(db, e, now) {
  const { query, run } = db;
  const { itemId, description } = check(db, e, e.date, now.slice(0, 10));
  run(`INSERT INTO recurring (category_id, item_id, description, amount, payment_method, every_n_months, start_date, end_date, next_month)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [e.categoryId, itemId, description, e.amount, e.payment, e.every, e.date, e.endDate, addMonths(e.date, e.every)]);
  const { id } = query('SELECT last_insert_rowid() AS id')[0];
  run(ADD_EXPENSE, [e.date, e.amount, e.categoryId, itemId, description, e.payment, id, now]);
  rememberPayment(db, e.payment);
  return 1 + postRecurring(db, now);
}

const DUE = `SELECT * FROM recurring
              WHERE active = 1 AND next_month <= ? AND (end_date IS NULL OR next_month <= end_date)
              ORDER BY id`;

export const isRecurringDue = (query, today) => query(DUE, [today]).length > 0;

// The recurring part of monthly posting. Returns how many expenses were added.
export function postRecurring({ query, run }, now) {
  const today = now.slice(0, 10);
  let added = 0;
  for (const r of query(DUE, [today])) {
    let date = r.next_month;
    while (date <= today && (!r.end_date || date <= r.end_date)) {
      run(ADD_EXPENSE, [date, r.amount, r.category_id, r.item_id, r.description, r.payment_method, r.id, now]);
      date = addMonths(date, r.every_n_months);
      added += 1;
    }
    run('UPDATE recurring SET next_month = ? WHERE id = ?', [date, r.id]);
  }
  return added;
}

const hasEnded = (r) => r.end_date !== null && r.next_month > r.end_date;

export function listRecurring(query) {
  const order = { running: 0, paused: 1, ended: 2 };
  return query(`SELECT r.*, COALESCE(i.name, r.description) AS name
                  FROM recurring r LEFT JOIN items i ON i.id = r.item_id ORDER BY r.id`)
    .map((r) => ({ ...r, state: hasEnded(r) ? 'ended' : r.active ? 'running' : 'paused' }))
    .sort((a, b) => order[a.state] - order[b.state]);
}

const get = (query, id) => query('SELECT * FROM recurring WHERE id = ?', [id])[0];

// Changes apply to future expenses only. Those already recorded stay as they are.
export function updateRecurring(db, e, now) {
  const { query, run } = db;
  const today = now.slice(0, 10);
  const old = get(query, e.id);
  const { itemId, description } = check(db, e, old.start_date, today);
  let next = old.next_month;
  if (e.every !== old.every_n_months) {
    next = scheduledFrom(old.start_date, e.every, addMonths(today, 1));
  } else if (hasEnded(old)) {
    next = later(next, scheduledFrom(old.start_date, e.every, today)); // given a later end date: skip the gap
  }
  run(`UPDATE recurring SET category_id = ?, item_id = ?, description = ?, amount = ?, payment_method = ?,
              every_n_months = ?, end_date = ?, next_month = ? WHERE id = ?`,
  [e.categoryId, itemId, description, e.amount, e.payment, e.every, e.endDate, next, e.id]);
  postRecurring(db, now);
}

export function pauseRecurring({ run }, id) {
  run('UPDATE recurring SET active = 0 WHERE id = ?', [id]);
}

// The months that passed while it was paused are skipped.
export function resumeRecurring(db, id, now) {
  const r = get(db.query, id);
  const next = later(r.next_month, scheduledFrom(r.start_date, r.every_n_months, now.slice(0, 10)));
  db.run('UPDATE recurring SET active = 1, next_month = ? WHERE id = ?', [next, id]);
  postRecurring(db, now);
}

// Expenses already recorded stay, as normal expenses.
export function deleteRecurring({ run }, id) {
  run('UPDATE expenses SET recurring_id = NULL WHERE recurring_id = ?', [id]);
  run('DELETE FROM recurring WHERE id = ?', [id]);
}

export const everyText = (n) => (n === 1 ? 'Every month' : `Every ${n} months`);
