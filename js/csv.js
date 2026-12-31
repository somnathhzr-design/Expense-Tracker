// The CSV export. No screen code here, so the format can be tested.
import { formatAmount } from './rules.js';

const HEADER = ['Date', 'Category', 'Item', 'Amount', 'Payment method', 'Type', 'Installment'];

// Quotes where CSV needs them. Text that starts like a formula gets an apostrophe in front,
// so Excel shows it and does not calculate it.
function cell(value) {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

// Every expense, oldest first. The installment is '2 of 6': Excel would read '2/6' as a date.
export function makeCsv(query) {
  const rows = query(`
    SELECT e.expense_date, c.name AS category, COALESCE(i.name, e.description) AS item, e.amount,
           e.payment_method, e.msi_plan_id, e.recurring_id, e.installment_no, p.months
      FROM expenses e
      JOIN categories c ON c.id = e.category_id
      LEFT JOIN items i ON i.id = e.item_id
      LEFT JOIN msi_plans p ON p.id = e.msi_plan_id
     ORDER BY e.expense_date, e.id`).map((e) => [
    e.expense_date, e.category, e.item, formatAmount(e.amount).replaceAll(',', ''),
    e.payment_method === 'cash' ? 'Cash' : 'Card',
    e.msi_plan_id ? 'MSI' : e.recurring_id ? 'Recurring' : 'Normal',
    e.msi_plan_id ? `${e.installment_no} of ${e.months}` : '',
  ]);
  // The first character is the byte order mark, which tells Excel the file is UTF-8.
  return `\uFEFF${[HEADER, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
