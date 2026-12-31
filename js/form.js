// The expense form, used by Capture and by Recurring in Setup.
import { icon } from './icons.js';
import { query, transaction, getSetting } from './db.js';
import { el } from './ui.js';
import { RuleError, listCatalog } from './catalog.js';
import { lastItem, saveExpense } from './expenses.js';
import { MSI_MONTHS, installmentAmount, installmentsDue, saveMsi } from './plans.js';
import { MAX_EVERY, everyText, nextScheduled, recurringDue, saveRecurring, updateRecurring } from './recurring.js';
import { dayTitle, formatAmount, localDate, localDateTime, longDate, parseAmount, shortDate } from './rules.js';

const OTHER = 'other';
export const PAY_ICONS = { cash: 'banknote', card: 'credit-card' };

// date null means today, so a form left open past midnight moves to the new day.
// msi: interest-free monthly installments, over `months`.
// recurring: every `every` units ('month' or 'week') until `endDate`.
export const emptyDraft = () => ({
  id: null, date: null, amount: '', categoryId: null, itemId: null,
  text: null, saveToList: false, payment: getSetting('last_payment_method') ?? 'card',
  msi: false, months: null, recurring: false, unit: 'month', every: 1, endDate: null,
});

// One form for every way of entering an expense. It changes `state` as the user types.
//   new           Capture: a new expense, with MSI and Recurring as options
//   expense       edits one recorded expense
//   addRecurring  Setup: a new recurring expense
//   recurring     Setup: edits a recurring expense, which changes only future ones
// onClear: if given, a Clear button stands beside the save button.
export function expenseForm(state, mode, onSaved, onClear = null) {
  const editing = mode === 'expense' || mode === 'recurring';
  const original = { ...state };
  const catalog = listCatalog(query);
  const errors = Object.fromEntries(['date', 'amount', 'item', 'text', 'msi', 'recurring'].map((field) =>
    [field, el('p', { class: 'error', role: 'alert' })]));

  // Date: an invisible date field lies over the words "Change date".
  const title = el(mode === 'new' ? 'h1' : 'h3', {});
  const dateInput = el('input', {
    type: 'date', 'aria-label': 'Change date', max: localDate(),
    onchange: () => {
      state.date = dateInput.value && dateInput.value !== localDate() ? dateInput.value : null;
      if (editing && !dateInput.value) state.date = original.date;
      showDate();
      drawOptions();
    },
    onclick: () => { try { dateInput.showPicker(); } catch { /* the phone opens it by itself */ } },
  });
  const showDate = () => {
    const date = state.date ?? localDate();
    const year = date.slice(0, 4);
    title.textContent = dayTitle(date) + (year === localDate().slice(0, 4) ? '' : ` ${year}`);
    dateInput.value = date;
  };

  const amount = el('input', {
    type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Amount in pesos',
    placeholder: '0.00', value: state.amount,
    oninput: () => { state.amount = amount.value; errors.amount.textContent = ''; drawOptions(); },
    onblur: () => {
      const value = parseAmount(amount.value);
      if (value !== null) state.amount = amount.value = formatAmount(value);
    },
  });

  // Category and item. An entry that is off appears only on the expense that already has it.
  const categoryIcon = el('span', { class: 'pick-icon' });
  const itemSelect = el('select', {
    onchange: () => {
      const other = itemSelect.value === OTHER;
      state.itemId = other ? null : Number(itemSelect.value);
      state.text = other ? '' : null;
      state.saveToList = false;
      errors.item.textContent = '';
      drawText();
      if (other) textRow.querySelector('input').focus();
    },
  });
  const categorySelect = el('select', {
    onchange: () => {
      state.categoryId = Number(categorySelect.value);
      state.itemId = lastItem(query, state.categoryId);
      state.text = null;
      state.saveToList = false;
      errors.item.textContent = '';
      drawPicks();
    },
  });
  const option = (value, label, selected, disabled = false) =>
    el('option', { value, selected, disabled }, label);
  const choose = (missing) => (missing ? [option('', 'Choose…', true, true)] : []);

  function drawPicks() {
    const category = catalog.find((c) => c.id === state.categoryId);
    categorySelect.replaceChildren(...choose(!category),
      ...catalog.filter((c) => c.active || c.id === original.categoryId)
        .map((c) => option(c.id, c.name, c.id === state.categoryId)));
    categoryIcon.className = `pick-icon cat-${category?.color ?? 'gray'}`;
    categoryIcon.replaceChildren(icon(category?.icon ?? 'layers', 22));
    itemSelect.disabled = !category;
    itemSelect.replaceChildren(...choose(!state.itemId && state.text === null),
      ...(category?.items ?? []).filter((i) => i.active || i.id === original.itemId)
        .map((i) => option(i.id, i.name, i.id === state.itemId)),
      option(OTHER, 'Other…', state.text !== null));
    drawText();
  }

  const textRow = el('div', { class: 'other' });
  function drawText() {
    errors.text.textContent = '';
    textRow.hidden = state.text === null;
    if (textRow.hidden) {
      textRow.replaceChildren();
      return;
    }
    const text = el('input', {
      type: 'text', 'aria-label': 'What was it?', placeholder: 'What was it?', value: state.text,
      autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done',
      oninput: () => { state.text = text.value; errors.text.textContent = ''; },
    });
    const keep = el('input', { type: 'checkbox', checked: state.saveToList, onchange: () => { state.saveToList = keep.checked; } });
    textRow.replaceChildren(text, el('label', {}, keep, 'Save to my list'));
  }
  drawPicks();

  const pay = [['cash', 'Cash'], ['card', 'Card']].map(([value, label]) =>
    el('button', {
      type: 'button', class: `pay-${value}`, 'aria-label': label, 'aria-pressed': String(state.payment === value), 'data-value': value,
      onclick: () => {
        state.payment = value;
        pay.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === value)));
        if (value === 'cash') state.msi = false;
        drawOptions();
      },
    }, icon(PAY_ICONS[value], 24)));

  // MSI is offered for a new card expense only.
  const msiButton = el('button', {
    type: 'button', class: 'plain toggle',
    onclick: () => { state.msi = !state.msi; state.recurring = false; drawOptions(); },
  }, 'MSI');
  const monthButtons = MSI_MONTHS.map((months) => el('button', {
    type: 'button', 'aria-label': `${months} months`,
    onclick: () => { state.months = months; drawOptions(); },
  }, String(months)));
  const preview = el('p', { 'aria-live': 'polite' });
  const msiBox = el('div', { class: 'card msi' },
    el('div', { class: 'months', role: 'group', 'aria-label': 'Number of months' }, ...monthButtons), preview);
  function drawOptions() {
    drawRecurring();
    errors.msi.textContent = '';
    msiButton.hidden = mode !== 'new' || state.payment !== 'card';
    msiButton.setAttribute('aria-pressed', String(state.msi));
    msiBox.hidden = !state.msi;
    monthButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(MSI_MONTHS[i] === state.months)));
    preview.replaceChildren(...previewText());
  }
  function previewText() {
    const { months } = state;
    const total = parseAmount(state.amount);
    if (!months) return ['How many months?'];
    if (!total || total < months) return ['Enter the full amount above.'];
    const today = localDate();
    const date = state.date ?? today;
    const each = installmentAmount(total, months, 1);
    const last = installmentAmount(total, months, months);
    const due = date > today ? 1 : installmentsDue(date, months, today);
    return [
      el('strong', {}, each === last ? `${months} × $${formatAmount(each)}`
        : `${months - 1} × $${formatAmount(each)}, last $${formatAmount(last)}`),
      el('span', { class: 'muted' }, ` · first ${date === today ? 'today' : shortDate(date)}, then on the 1st${
        due > 1 ? ` · ${due} recorded now` : ''}`),
    ];
  }

  // Recurring: every N months or weeks, with an optional end date.
  const recurringButton = el('button', {
    type: 'button', class: 'plain toggle wide', hidden: mode !== 'new',
    onclick: () => { state.recurring = !state.recurring; state.msi = false; drawOptions(); },
  }, 'Recurring');
  const unitButtons = [['month', 'Monthly'], ['week', 'Weekly']].map(([unit, label]) => el('button', {
    type: 'button', onclick: () => { state.unit = unit; state.every = Math.min(state.every, MAX_EVERY[unit]); drawOptions(); },
  }, label));
  const everyLabel = el('span', { class: 'grow', 'aria-live': 'polite' });
  const step = (by, label, shape) => el('button', {
    type: 'button', class: 'small-step', 'aria-label': label,
    onclick: () => { state.every += by; drawOptions(); },
  }, icon(shape, 20));
  const fewer = step(-1, 'Shorter interval', 'minus');
  const more = step(1, 'Longer interval', 'plus');
  const endLabel = el('span', {});
  const endInput = el('input', {
    type: 'date', 'aria-label': 'End date',
    onchange: () => { state.endDate = endInput.value || null; drawOptions(); },
    onclick: () => { try { endInput.showPicker(); } catch { /* the phone opens it by itself */ } },
  });
  const noEnd = el('button', { type: 'button', class: 'link', onclick: () => { state.endDate = null; drawOptions(); } }, 'Remove');
  const nextLabel = el('p', { class: 'muted small', 'aria-live': 'polite' });
  const recurringBox = el('div', { class: 'card repeat' },
    el('div', { class: 'switch', role: 'group', 'aria-label': 'Repeat' }, ...unitButtons),
    el('div', { class: 'bar' }, everyLabel, fewer, more),
    el('div', { class: 'bar' }, el('span', { class: 'grow' }, 'End date'), noEnd, el('span', { class: 'link date' }, endLabel, endInput)),
    nextLabel);
  function drawRecurring() {
    errors.recurring.textContent = '';
    recurringButton.setAttribute('aria-pressed', String(state.recurring));
    recurringBox.hidden = !state.recurring;
    unitButtons.forEach((b, i) => b.setAttribute('aria-pressed', String((i ? 'week' : 'month') === state.unit)));
    everyLabel.textContent = everyText(state.unit, state.every, state.date ?? localDate());
    fewer.disabled = state.every === 1;
    more.disabled = state.every === MAX_EVERY[state.unit];
    endLabel.textContent = state.endDate ? longDate(state.endDate) : 'None';
    endInput.value = state.endDate ?? '';
    noEnd.hidden = !state.endDate;
    nextLabel.textContent = nextText();
  }
  const nextDate = (date) => (state.unit === 'week' ? `${dayTitle(date)} ${date.slice(0, 4)}` : longDate(date));
  function nextText() {
    const today = localDate();
    const ended = 'No more expenses will be added.';
    if (mode === 'recurring') {
      if (state.unit !== original.unit || state.every !== original.every || state.endDate !== original.endDate) return 'Changes apply to future expenses only.';
      if (state.status === 'paused') return 'Paused. Nothing is added until you resume it.';
      return state.status === 'ended' ? ended : `Next: ${nextDate(state.next)}. Changes apply to future expenses only.`;
    }
    const date = state.date ?? today;
    const next = nextScheduled(date, state.unit, state.every, today);
    const due = date > today ? 1 : recurringDue(date, state.unit, state.every, state.endDate, today);
    return [`First ${date === today ? 'today' : shortDate(date)}.`, due > 1 ? `${due} recorded now.` : '',
      state.endDate && next > state.endDate ? ended : `Next: ${nextDate(next)}.`].filter(Boolean).join(' ');
  }

  if (mode !== 'recurring') showDate();
  drawOptions();

  const save = el('button', { type: 'submit', class: 'main with-icon' }, icon('check', 20), editing ? 'Save changes' : 'Save');

  async function submit(event) {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    Object.values(errors).forEach((e) => { e.textContent = ''; });
    const now = localDateTime();
    const values = { ...state, date: state.date ?? now.slice(0, 10), amount: parseAmount(state.amount) };
    try {
      let message;
      await transaction((run) => { message = store({ query, run }, values, now); });
      onSaved(message);
    } catch (err) {
      if (err instanceof RuleError) errors[err.field ?? 'text'].textContent = err.message;
      else {
        console.error(err);
        errors.amount.textContent = `Not saved. ${err.message}`;
      }
    } finally {
      save.disabled = false;
    }
  }

  function store(db, values, now) {
    if (mode === 'recurring') {
      updateRecurring(db, values, now);
      return 'Recurring expense updated';
    }
    if (state.msi) {
      const n = saveMsi(db, values, now);
      return n > 1 ? `MSI purchase saved, ${n} installments recorded so far` : 'MSI purchase saved';
    }
    if (state.recurring) {
      const n = saveRecurring(db, values, now);
      return n > 1 ? `Recurring expense saved, ${n} recorded so far` : 'Recurring expense saved';
    }
    saveExpense(db, values, now);
    return editing ? 'Expense updated' : 'Expense saved';
  }

  const pick = (label, select, extra) => el('label', { class: 'pick' }, el('span', { class: 'pick-label' }, label), extra,
    select, el('span', { class: 'pick-arrow' }, icon('chevron-down', 16)));
  return el('form', { class: 'entry', novalidate: true, onsubmit: submit },
    mode === 'recurring' ? null : el('div', { class: 'bar' }, title, el('span', { class: 'link date' }, 'Change date', dateInput)),
    errors.date,
    el('label', { class: 'amount' }, el('span', { class: 'sign' }, '$'), amount, el('span', { class: 'muted small' }, 'MXN')),
    errors.amount,
    el('div', { class: 'picks' }, pick('Category', categorySelect, categoryIcon), pick('Item', itemSelect, null)),
    errors.item,
    textRow,
    errors.text,
    state.installment ? null : el('div', { class: 'options' },
      el('div', { class: 'pay', role: 'group', 'aria-label': 'Payment method' }, ...pay), msiButton, recurringButton),
    msiBox,
    errors.msi,
    recurringBox,
    errors.recurring,
    onClear ? el('div', { class: 'pair' }, el('button', { type: 'button', class: 'plain clear with-icon', onclick: onClear }, icon('eraser', 20), 'Clear'), save) : save);
}
