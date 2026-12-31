// The Summary tab: one month as a donut and a list, and the last 12 months as bars.
import { icon } from './icons.js';
import { query } from './db.js';
import { el, openDialog, twoPartSwitch } from './ui.js';
import { PAY_ICONS } from './form.js';
import { expenseRow, openMenu } from './capture.js';
import { monthExpenses } from './expenses.js';
import { addMonths, formatAmount, localDate, monthTitle } from './rules.js';
import { firstMonth, monthSummary, percent, thousands, wholePesos, yearTotals } from './summary.js';

let picked = null; // the 1st of a past month, or null for the current month
let split = false; // true shows cash and card
const PAY = [['cash', 'Cash'], ['card', 'Card']];

export function showCurrentMonth() {
  picked = null;
}

export function drawSummary(redraw, openCapture) {
  const today = localDate();
  const current = addMonths(today, 0);
  const month = picked ?? current;
  const data = monthSummary(query, month, today);
  const go = (to) => {
    picked = to === current ? null : to;
    redraw();
    document.getElementById('screen').scrollTop = 0;
  };
  const arrow = (label, to, off, kind) => el('button', {
    type: 'button', class: `arrow ${kind}`, 'aria-label': label, disabled: off, onclick: () => go(to),
  }, icon('chevron-right', 24));
  const open = (title, filter) => openExpenses(title, month, filter, redraw, openCapture);
  return [
    el('div', { class: 'bar month' },
      arrow('Previous month', addMonths(month, -1), month <= firstMonth(query, today), 'back'),
      el('h1', {}, monthTitle(month)),
      arrow('Next month', addMonths(month, 1), month === current, '')),
    twoPartSwitch('Show the month', [[false, 'Summed up'], [true, 'By payment method']], split, (value) => {
      split = value;
      redraw();
    }),
    ...(data.total ? monthCards(data, open) : [el('p', { class: 'card muted' }, 'No expenses in this month')]),
    yearCard(yearTotals(query, today), month, go),
  ];
}

function monthCards(data, open) {
  const categories = data.categories.map((c) => categoryRow(c, data.total, () => open(c.name, { categoryIds: c.ids })));
  if (!split) {
    return [el('section', { class: 'card sums' }, donut(data, data.categories.map((c) => [`cat-${c.color}`, c.total])), ...categories)];
  }
  const used = PAY.filter(([key]) => data[key]);
  return [
    el('section', { class: 'card sums' },
      donut(data, used.map(([key]) => [`pay-${key}`, data[key]])),
      ...used.map(([key, label]) => el('button', { type: 'button', class: 'sum', onclick: () => open(label, { payment: key }) },
        sumLine(el('span', { class: `pay-${key}` }, icon(PAY_ICONS[key], 20)), label, data[key], data.total)))),
    el('section', { class: 'card sums' }, el('h2', {}, 'Categories'), ...categories),
  ];
}

const sumLine = (mark, name, amount, total) => el('span', { class: 'line' }, mark,
  el('span', { class: 'grow' }, name),
  el('span', { class: 'muted figure' }, percent(amount, total)),
  el('span', { class: 'whole' }, wholePesos(amount)),
  el('span', { class: 'muted' }, icon('chevron-right', 16)));

function categoryRow(c, total, onclick) {
  return el('button', { type: 'button', class: 'sum', onclick },
    sumLine(el('span', { class: `square cat-${c.color}` }), c.name, c.total, total),
    split ? el('span', { class: 'parts' }, ...PAY.filter(([key]) => c[key]).map(([key]) => {
      const part = el('span', { class: `pay-${key}` });
      part.style.flexGrow = c[key] / c.total;
      return part;
    })) : null,
    split ? el('span', { class: 'line split' }, ...PAY.map(([key, label]) => el('span', { class: 'line' },
      el('span', { class: `pay-${key}` }, icon(PAY_ICONS[key], 16)), el('span', { class: 'sr' }, label), wholePesos(c[key])))) : null);
}

// slices: [[color class, amount], ...], drawn clockwise from the top.
function donut(data, slices) {
  const SVG = 'http://www.w3.org/2000/svg';
  const R = 90;
  const around = 2 * Math.PI * R;
  const gap = slices.length > 1 ? 3 : 0;
  const svg = document.createElementNS(SVG, 'svg');
  const set = (node, attrs) => Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  set(svg, { width: 208, height: 208, viewBox: '0 0 208 208', 'aria-hidden': 'true' });
  let start = 0;
  for (const [color, amount] of slices) {
    const length = (amount / data.total) * around;
    const slice = document.createElementNS(SVG, 'circle');
    set(slice, {
      class: color, cx: 104, cy: 104, r: R, fill: 'none', stroke: 'currentColor', 'stroke-width': 28,
      'stroke-dasharray': `${Math.max(length - gap, 1)} ${around}`, 'stroke-dashoffset': -start, transform: 'rotate(-90 104 104)',
    });
    svg.append(slice);
    start += length;
  }
  return el('div', { class: 'donut' }, svg, el('div', { class: 'center' },
    el('strong', { class: data.total >= 100000000 ? 'long' : undefined }, wholePesos(data.total)),
    el('span', {}, ...compared(data))));
}

function compared({ total, previous, previousLabel }) {
  const change = total - previous;
  if (!previous) return ['No expenses in', el('br'), previousLabel];
  if (Math.abs(change) < 50) return ['Same as', el('br'), previousLabel];
  return [`${wholePesos(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than`, el('br'), previousLabel];
}

function yearCard(months, selected, go) {
  const HEIGHT = 112;
  const most = Math.max(...months.map((m) => m.total), 1);
  const piece = (amount, color) => {
    const bar = el('span', { class: `piece ${color}` });
    bar.style.height = `${Math.max((amount / most) * HEIGHT, 2)}px`;
    return bar;
  };
  return el('section', { class: 'card' },
    el('div', { class: 'bar' }, el('h2', {}, 'Last 12 months'), el('span', { class: 'muted small' }, 'thousands of pesos')),
    split ? el('div', { class: 'key muted small' }, ...PAY.map(([key, label]) => el('span', { class: 'line' },
      el('span', { class: `pay-${key}` }, icon(PAY_ICONS[key], 16)), label))) : null,
    el('div', { class: 'bars' }, ...months.map((m) => el('button', {
      type: 'button',
      'aria-current': m.month === selected ? 'true' : undefined,
      'aria-label': `${monthTitle(m.month)}: ${wholePesos(m.total)}${split ? `, cash ${wholePesos(m.cash)}, card ${wholePesos(m.card)}` : ''}`,
      onclick: () => go(m.month),
    },
    el('span', {}, thousands(m.total)),
    ...(split ? ['card', 'cash'].filter((key) => m[key]).map((key) => piece(m[key], `pay-${key}`))
      : m.total ? [piece(m.total, '')] : []),
    el('span', {}, monthTitle(m.month)[0])))));
}

// The expenses behind one row. Tapping one offers the same choices as on Capture.
function openExpenses(title, month, filter, redraw, openCapture) {
  const rows = monthExpenses(query, month, filter);
  const after = (next) => () => { dialog.close(); next(); };
  const dialog = openDialog(title, true,
    el('div', { class: 'bar' },
      el('span', { class: 'muted' }, `${monthTitle(month)} · ${rows.length} ${rows.length === 1 ? 'expense' : 'expenses'}`),
      el('strong', { class: 'figure' }, `$${formatAmount(rows.reduce((n, e) => n + e.amount, 0))}`)),
    el('div', { class: 'card behind' }, ...rows.map((e) => expenseRow(e, () => openMenu(e, after(redraw), after(openCapture))))));
  dialog.querySelector('.link').textContent = 'Close';
}
