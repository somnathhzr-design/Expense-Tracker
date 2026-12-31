// Rules for recording expenses. No screen code here, so the rules can be tested.
import { MAX_AMOUNT, addMonths } from './rules.js';
import { RuleError, cleanText, sameName, saveItem, setItemActive } from './catalog.js';

const SELECT = `
  SELECT e.*, COALESCE(i.name, e.description) AS name,
         c.name AS category, c.icon, c.color, p.months AS msi_months
    FROM expenses e
    JOIN categories c ON c.id = e.category_id
    LEFT JOIN items i ON i.id = e.item_id
    LEFT JOIN msi_plans p ON p.id = e.msi_plan_id`;

// Every expense of the current month. Early in a month, older ones fill the list up to `least`.
export function recentExpenses(query, today, least = 8) {
  return query(`${SELECT}
    WHERE e.expense_date >= ?
       OR e.id IN (SELECT id FROM expenses ORDER BY expense_date DESC, id DESC LIMIT ?)
    ORDER BY e.expense_date DESC, e.id DESC`, [`${today.slice(0, 7)}-01`, least]);
}

// The expenses of one month (`month` is its 1st day), for some categories or one payment method.
export function monthExpenses(query, month, { categoryIds = null, payment = null }) {
  return query(`${SELECT}
    WHERE e.expense_date >= ? AND e.expense_date < ?
      ${categoryIds ? `AND e.category_id IN (${categoryIds.map(() => '?').join(', ')})` : ''}
      ${payment ? 'AND e.payment_method = ?' : ''}
    ORDER BY e.expense_date DESC, e.id DESC`,
  [month, addMonths(month, 1), ...(categoryIds ?? []), ...(payment ? [payment] : [])]);
}

// Total of the month that contains `today`, up to that day.
export function monthToDate(query, today) {
  return query(`SELECT COALESCE(SUM(amount), 0) AS total FROM expenses
                 WHERE expense_date BETWEEN ? AND ?`, [`${today.slice(0, 7)}-01`, today])[0].total;
}

// The item entered last in a category, if it is still on. Otherwise null.
export function lastItem(query, categoryId) {
  return query(`SELECT i.id FROM expenses e JOIN items i ON i.id = e.item_id
                 WHERE e.category_id = ? AND i.active = 1
                 ORDER BY e.id DESC LIMIT 1`, [categoryId])[0]?.id ?? null;
}

// Checks what was typed. Returns the item, or the description of a free-text expense.
// `text` is a string for free text ("Other…") and null when a list item is chosen.
export function checkExpense(db, e, today) {
  if (e.amount === null) throw new RuleError('Enter an amount, such as 85 or 1,284.50.', 'amount');
  if (e.amount <= 0) throw new RuleError('The amount must be more than zero.', 'amount');
  if (e.amount > MAX_AMOUNT) throw new RuleError('The amount is too large.', 'amount');
  if (e.date > today) throw new RuleError('The date cannot be in the future.', 'date');
  if (!e.categoryId) throw new RuleError('Choose a category.', 'item');
  if (e.text === null) {
    if (!e.itemId) throw new RuleError('Choose an item.', 'item');
    return { itemId: e.itemId, description: null };
  }
  const description = cleanText(e.text, 'text');
  if (!e.saveToList) return { itemId: null, description };
  return { itemId: findOrAddItem(db, e.categoryId, description), description: null };
}

export function rememberPayment({ run }, payment) {
  run("UPDATE settings SET value = ? WHERE key = 'last_payment_method'", [payment]);
}

// Without an id it adds an expense and remembers the payment method for the next one.
export function saveExpense(db, e, now) {
  const { itemId, description } = checkExpense(db, e, now.slice(0, 10));
  const values = [e.date, e.amount, e.categoryId, itemId, description, e.payment];
  if (e.id) {
    db.run(`UPDATE expenses SET expense_date = ?, amount = ?, category_id = ?, item_id = ?,
                   description = ?, payment_method = ? WHERE id = ?`, [...values, e.id]);
    return;
  }
  db.run(`INSERT INTO expenses (expense_date, amount, category_id, item_id, description, payment_method, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`, [...values, now]);
  rememberPayment(db, e.payment);
}

// An item with that name may already be in the list. Use it, and turn it on if it was off.
function findOrAddItem(db, categoryId, name) {
  const twin = db.query('SELECT id, name, active FROM items WHERE category_id = ?', [categoryId])
    .find((i) => sameName(i.name, name));
  if (!twin) return saveItem(db, { categoryId, name });
  if (!twin.active) setItemActive(db, twin.id, true);
  return twin.id;
}

export function deleteExpense({ run }, id) {
  run('DELETE FROM expenses WHERE id = ?', [id]);
}
