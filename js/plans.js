// Rules for MSI plans and monthly posting. No screen code here, so the rules can be tested.
import { RuleError } from './catalog.js';
import { checkExpense, rememberPayment } from './expenses.js';
import { addMonths } from './rules.js';

export const MSI_MONTHS = [3, 6, 9, 12, 18, 24];

// The total divided by the months, rounded down to the centavo. The last one takes the remainder.
export function installmentAmount(total, months, number) {
  const each = Math.floor(total / months);
  return number < months ? each : total - each * (months - 1);
}

// Installment 1 is on the purchase date, the others on the 1st of the following months.
export function installmentDate(purchaseDate, number) {
  return number === 1 ? purchaseDate : addMonths(purchaseDate, number - 1);
}

// How many installments are due by `today`.
export function installmentsDue(purchaseDate, months, today) {
  let due = 1;
  while (due < months && installmentDate(purchaseDate, due + 1) <= today) due += 1;
  return due;
}

const ADD_EXPENSE = `
  INSERT INTO expenses (expense_date, amount, category_id, item_id, description, payment_method,
                        msi_plan_id, installment_no, created_at)
  VALUES (?, ?, ?, ?, ?, 'card', ?, ?, ?)`;

// Saves the plan with installment 1, then any others already due. Returns how many were recorded.
export function saveMsi(db, e, now) {
  const { query, run } = db;
  const today = now.slice(0, 10);
  const { itemId, description } = checkExpense(db, e, today);
  if (e.payment !== 'card') throw new RuleError('MSI is only for card purchases.', 'msi');
  if (!MSI_MONTHS.includes(e.months)) throw new RuleError('Choose the number of months.', 'msi');
  if (e.amount < e.months) throw new RuleError('The amount is too small to divide.', 'amount');

  run(`INSERT INTO msi_plans (purchase_date, total_amount, months, category_id, item_id, description, installments_added)
       VALUES (?, ?, ?, ?, ?, ?, 1)`, [e.date, e.amount, e.months, e.categoryId, itemId, description]);
  const planId = query('SELECT last_insert_rowid() AS id')[0].id;
  run(ADD_EXPENSE, [e.date, installmentAmount(e.amount, e.months, 1), e.categoryId, itemId, description, planId, 1, now]);
  rememberPayment(db, e.payment);
  postDue(db, now);
  return query('SELECT installments_added AS n FROM msi_plans WHERE id = ?', [planId])[0].n;
}

const OPEN_PLANS = 'SELECT * FROM msi_plans WHERE active = 1 AND installments_added < months ORDER BY id';

export function isPostingDue(query, today) {
  return query(OPEN_PLANS).some((p) => installmentDate(p.purchase_date, p.installments_added + 1) <= today);
}

// Monthly posting. Adds everything due up to today and moves each plan's counter in the same
// transaction, so running it again adds nothing. Returns how many expenses were added.
export function postDue({ query, run }, now) {
  const today = now.slice(0, 10);
  let added = 0;
  for (const p of query(OPEN_PLANS)) {
    const due = installmentsDue(p.purchase_date, p.months, today);
    for (let n = p.installments_added + 1; n <= due; n += 1) {
      run(ADD_EXPENSE, [installmentDate(p.purchase_date, n), installmentAmount(p.total_amount, p.months, n),
        p.category_id, p.item_id, p.description, p.id, n, now]);
      added += 1;
    }
    if (due > p.installments_added) run('UPDATE msi_plans SET installments_added = ? WHERE id = ?', [due, p.id]);
  }
  return added;
}

// Plans still running first, then newest first. `left` is what has not been recorded yet.
export function listPlans(query) {
  return query(`SELECT p.*, COALESCE(i.name, p.description) AS name, c.name AS category
                  FROM msi_plans p
                  JOIN categories c ON c.id = p.category_id
                  LEFT JOIN items i ON i.id = p.item_id
                 ORDER BY (p.active = 1 AND p.installments_added < p.months) DESC, p.purchase_date DESC, p.id DESC`)
    .map((p) => {
      const each = installmentAmount(p.total_amount, p.months, 1);
      const complete = p.installments_added === p.months;
      return {
        ...p,
        each,
        left: complete ? 0 : p.total_amount - each * p.installments_added,
        state: complete ? 'complete' : p.active ? 'running' : 'stopped',
      };
    });
}

// Cancels the remaining installments and keeps those recorded.
export function stopPlan({ run }, id) {
  run('UPDATE msi_plans SET active = 0 WHERE id = ?', [id]);
}

// Also deletes every installment the plan recorded.
export function deletePlan({ run }, id) {
  run('DELETE FROM expenses WHERE msi_plan_id = ?', [id]);
  run('DELETE FROM msi_plans WHERE id = ?', [id]);
}
