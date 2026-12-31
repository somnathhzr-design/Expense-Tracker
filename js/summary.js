// Totals for the Summary tab. No screen code here, so the rules can be tested.
import { addDays, addMonths, monthTitle } from './rules.js';

const TOTALS = `COALESCE(SUM(amount), 0) AS total,
       COALESCE(SUM(CASE payment_method WHEN 'cash' THEN amount END), 0) AS cash,
       COALESCE(SUM(CASE payment_method WHEN 'card' THEN amount END), 0) AS card`;

const lastDay = (month) => addDays(addMonths(month, 1), -1);

// What a month is compared with. `month` is its 1st day. The current month is compared with
// the previous one up to the same day, or its last day if it is shorter. A past month is
// compared with the whole previous month.
export function comparison(month, today) {
  const from = addMonths(month, -1);
  const name = monthTitle(from).split(' ')[0];
  const end = lastDay(from);
  if (month !== addMonths(today, 0)) return { from, to: end, label: name };
  const sameDay = from.slice(0, 8) + today.slice(8);
  const to = sameDay < end ? sameDay : end;
  const day = Number(to.slice(8));
  return { from, to, label: day === 1 ? `1 ${name}` : `1–${day} ${name}` };
}

// Total, cash, card, the comparison, and the categories with the largest first.
// Amounts are centavos. `ids` holds the categories a row stands for: several for "Rest".
export function monthSummary(query, month, today) {
  const between = 'expense_date BETWEEN ? AND ?';
  const dates = [month, lastDay(month)];
  const before = comparison(month, today);
  const [all] = query(`SELECT ${TOTALS} FROM expenses WHERE ${between}`, dates);
  const [previous] = query(`SELECT ${TOTALS} FROM expenses WHERE ${between}`, [before.from, before.to]);
  const rows = query(`SELECT c.id, c.name, c.color, ${TOTALS}
                        FROM expenses e JOIN categories c ON c.id = e.category_id
                       WHERE ${between}
                       GROUP BY c.id ORDER BY total DESC, c.sort_order, c.id`, dates)
    .map(({ id, ...row }) => ({ ids: [id], ...row }));
  return { ...all, previous: previous.total, previousLabel: before.label, categories: groupRest(rows) };
}

// More than eight categories: the top seven, and the others together as "Rest".
function groupRest(rows) {
  if (rows.length <= 8) return rows;
  const rest = rows.slice(7);
  const sum = (key) => rest.reduce((n, r) => n + r[key], 0);
  return [...rows.slice(0, 7), {
    ids: rest.flatMap((r) => r.ids), name: 'Rest', color: 'rest', total: sum('total'), cash: sum('cash'), card: sum('card'),
  }];
}

// The 12 months that end with the current one, oldest first. Empty months are included.
export function yearTotals(query, today) {
  const months = Array.from({ length: 12 }, (_, i) => addMonths(today, i - 11));
  const found = new Map(query(`SELECT substr(expense_date, 1, 7) || '-01' AS month, ${TOTALS}
                                 FROM expenses WHERE expense_date BETWEEN ? AND ? GROUP BY month`,
  [months[0], lastDay(today)]).map((r) => [r.month, r]));
  return months.map((month) => found.get(month) ?? { month, total: 0, cash: 0, card: 0 });
}

// How far back the left arrow goes: the first expense, and at least the 12 months in the chart.
export function firstMonth(query, today) {
  const oldest = addMonths(today, -11);
  const [{ first }] = query('SELECT MIN(expense_date) AS first FROM expenses');
  return first && first < oldest ? addMonths(first, 0) : oldest;
}

// 742049 -> '$7,420'. The Summary shows whole pesos; the expenses behind it show centavos.
export function wholePesos(centavos) {
  return `$${String(Math.round(centavos / 100)).replace(/\B(?=(\d{3})+$)/g, ',')}`;
}

export function percent(part, total) {
  const p = (part / total) * 100;
  return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`;
}

// Thousands of pesos above a bar: '38', or with a decimal below ten thousand: '2.5'.
export function thousands(centavos) {
  const tenths = Math.round(centavos / 10000);
  if (centavos > 0 && tenths === 0) return '<0.1';
  return tenths < 100 && tenths % 10 ? (tenths / 10).toFixed(1) : String(Math.round(centavos / 100000));
}
