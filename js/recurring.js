// Rules for recurring expenses. No screen code here, so the rules can be tested.
// Monthly ones fall on the 1st, weekly ones on the weekday of the first expense.
// `next_date` is the date of the next expense. It moves forward as expenses are recorded.
import { RuleError } from './catalog.js';
import { checkExpense, rememberPayment } from './expenses.js';
import { addDays, addMonths, weekday } from './rules.js';

const later = (a, b) => (a > b ? a : b);

export const MAX_EVERY = { month: 12, week: 5 };

const after = (date, unit, every) => (unit === 'week' ? addDays(date, 7 * every) : addMonths(date, every));

// The first scheduled date on or after `from`, counted from the first expense.
export function scheduledFrom(startDate, unit, every, from) {
  let date = after(startDate, unit, every);
  while (date < from) date = after(date, unit, every);
  return date;
}

// The first scheduled date in a period that has not started yet: next month, or tomorrow for weekly.
export const nextScheduled = (startDate, unit, every, today) =>
  scheduledFrom(startDate, unit, every, unit === 'week' ? addDays(today, 1) : addMonths(today, 1));

// How many expenses exist by `today`, the first one included.
export function recurringDue(startDate, unit, every, endDate, today) {
  let due = 1;
  for (let date = after(startDate, unit, every); date <= today && (!endDate || date <= endDate); date = after(date, unit, every)) due += 1;
  return due;
}

const ADD_EXPENSE = `
  INSERT INTO expenses (expense_date, amount, category_id, item_id, description, payment_method, recurring_id, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

function check(db, e, startDate, today) {
  const found = checkExpense(db, { ...e, date: startDate }, today);
  if (!Number.isInteger(e.every) || e.every < 1 || e.every > MAX_EVERY[e.unit]) {
    throw new RuleError(`Choose from 1 to ${MAX_EVERY[e.unit]} ${e.unit}s.`, 'recurring');
  }
  if (e.endDate && e.endDate < startDate) throw new RuleError('The end date is before the first expense.', 'recurring');
  return found;
}

// Saves the definition with its first expense, then any others already due. Returns how many were recorded.
export function saveRecurring(db, e, now) {
  const { query, run } = db;
  const { itemId, description } = check(db, e, e.date, now.slice(0, 10));
  run(`INSERT INTO recurring (category_id, item_id, description, amount, payment_method, unit, every_n, start_date, end_date, next_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [e.categoryId, itemId, description, e.amount, e.payment, e.unit, e.every, e.date, e.endDate, after(e.date, e.unit, e.every)]);
  const { id } = query('SELECT last_insert_rowid() AS id')[0];
  run(ADD_EXPENSE, [e.date, e.amount, e.categoryId, itemId, description, e.payment, id, now]);
  rememberPayment(db, e.payment);
  return 1 + postRecurring(db, now);
}

const DUE = `SELECT * FROM recurring
              WHERE active = 1 AND next_date <= ? AND (end_date IS NULL OR next_date <= end_date)
              ORDER BY id`;

export const isRecurringDue = (query, today) => query(DUE, [today]).length > 0;

// The recurring part of posting. Returns how many expenses were added.
export function postRecurring({ query, run }, now) {
  const today = now.slice(0, 10);
  let added = 0;
  for (const r of query(DUE, [today])) {
    let date = r.next_date;
    while (date <= today && (!r.end_date || date <= r.end_date)) {
      run(ADD_EXPENSE, [date, r.amount, r.category_id, r.item_id, r.description, r.payment_method, r.id, now]);
      date = after(date, r.unit, r.every_n);
      added += 1;
    }
    run('UPDATE recurring SET next_date = ? WHERE id = ?', [date, r.id]);
  }
  return added;
}

const hasEnded = (r) => r.end_date !== null && r.next_date > r.end_date;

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
  let next = old.next_date;
  if (e.every !== old.every_n || e.unit !== old.unit) {
    next = nextScheduled(old.start_date, e.unit, e.every, today);
  } else if (hasEnded(old)) {
    next = later(next, scheduledFrom(old.start_date, e.unit, e.every, today)); // given a later end date: skip the gap
  }
  run(`UPDATE recurring SET category_id = ?, item_id = ?, description = ?, amount = ?, payment_method = ?,
              unit = ?, every_n = ?, end_date = ?, next_date = ? WHERE id = ?`,
  [e.categoryId, itemId, description, e.amount, e.payment, e.unit, e.every, e.endDate, next, e.id]);
  postRecurring(db, now);
}

export function pauseRecurring({ run }, id) {
  run('UPDATE recurring SET active = 0 WHERE id = ?', [id]);
}

// What fell due while it was paused is skipped.
export function resumeRecurring(db, id, now) {
  const r = get(db.query, id);
  const next = later(r.next_date, scheduledFrom(r.start_date, r.unit, r.every_n, now.slice(0, 10)));
  db.run('UPDATE recurring SET active = 1, next_date = ? WHERE id = ?', [next, id]);
  postRecurring(db, now);
}

// Expenses already recorded stay, as normal expenses.
export function deleteRecurring({ run }, id) {
  run('UPDATE expenses SET recurring_id = NULL WHERE recurring_id = ?', [id]);
  run('DELETE FROM recurring WHERE id = ?', [id]);
}

// 'Every month', 'Every 2 weeks on Thursday'
export function everyText(unit, every, startDate) {
  const text = every === 1 ? `Every ${unit}` : `Every ${every} ${unit}s`;
  return unit === 'week' ? `${text} on ${weekday(startDate)}` : text;
}
