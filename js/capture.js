// The Capture tab: the expense form, the month so far and the last expenses.
import { icon } from './icons.js';
import { query, transaction, getSetting } from './db.js';
import { el, openDialog, toast } from './ui.js';
import { RuleError, listCatalog } from './catalog.js';
import { backupStatus } from './backup.js';
import { deleteExpense, lastItem, monthToDate, recentExpenses, saveExpense } from './expenses.js';
import { MSI_MONTHS, installmentAmount, installmentsDue, saveMsi } from './plans.js';
import { dayTitle, daysAgo, formatAmount, localDate, localDateTime, monthTitle, parseAmount, shortDate } from './rules.js';

const OTHER = 'other';
const PAY_ICONS = { cash: 'banknote', card: 'credit-card' };

// What is typed so far. It is kept while the user looks at another tab.
// date null means today, so a form left open past midnight moves to the new day.
let draft = null;

const emptyDraft = () => ({
  id: null, date: null, amount: '', categoryId: null, itemId: null,
  text: null, saveToList: false, payment: getSetting('last_payment_method') ?? 'card',
  msi: false, months: null, // MSI: interest-free monthly installments
});

export function resetDraft() {
  draft = null;
}

export function drawCapture(redraw, openBackup) {
  draft ??= emptyDraft();
  dropInactive(draft);
  const today = localDate();
  const backup = backupStatus(query, today);
  return [
    ...(backup.due ? [el('button', { type: 'button', class: 'remind', onclick: openBackup },
      el('span', { class: 'grow' }, backup.last ? `Last backup ${daysAgo(backup.days)}` : 'No backup yet'),
      'Back up', icon('chevron-right', 18))] : []),
    expenseForm(draft, 'Save expense', (recorded) => {
      // The category stays, and its item becomes the preselected one next time too.
      draft = { ...emptyDraft(), categoryId: draft.categoryId };
      draft.itemId = lastItem(query, draft.categoryId);
      redraw();
      toast(recorded > 1 ? `MSI purchase saved, ${recorded} installments recorded so far` : recorded ? 'MSI purchase saved' : 'Expense saved');
    }),
    el('section', { class: 'panel', 'aria-label': 'Latest expenses' },
      el('div', { class: 'bar total' },
        el('span', { class: 'muted' }, `${monthTitle(today).split(' ')[0]} so far`),
        el('strong', {}, `$${formatAmount(monthToDate(query, today))}`)),
      el('div', { class: 'latest' }, ...latestRows(redraw))),
  ];
}

function latestRows(redraw) {
  const rows = recentExpenses(query);
  if (!rows.length) return [el('p', { class: 'muted' }, 'No expenses yet.')];
  return rows.map((e) => el('button', { type: 'button', class: 'expense', onclick: () => openMenu(e, redraw) },
    el('span', { class: `cat-${e.color}` }, icon(e.icon, 20)),
    el('span', { class: 'sr' }, e.category),
    el('span', { class: 'grow' }, e.name, msiTag(e)),
    el('span', { class: 'muted' }, icon(PAY_ICONS[e.payment_method], 18)),
    el('span', { class: 'sr' }, e.payment_method === 'cash' ? 'Cash' : 'Card'),
    el('span', { class: 'muted small' }, shortDate(e.expense_date)),
    el('span', { class: 'money' }, formatAmount(e.amount))));
}

const msiTag = (e) => (e.msi_plan_id ? el('span', { class: 'muted small tag' }, ` MSI ${e.installment_no}/${e.msi_months}`) : null);

// A category or item can be turned off in Setup while the form still holds it.
function dropInactive(state) {
  const category = listCatalog(query).find((c) => c.id === state.categoryId && c.active);
  if (!category) {
    state.categoryId = null;
    state.text = null;
  }
  if (!category?.items.some((i) => i.id === state.itemId && i.active)) state.itemId = null;
}

// The same form adds a new expense and edits an old one. It changes `state` as the user types.
function expenseForm(state, buttonLabel, onSaved) {
  const editing = state.id !== null;
  const original = { ...state };
  const catalog = listCatalog(query);
  const errors = Object.fromEntries(['date', 'amount', 'item', 'text', 'msi'].map((field) =>
    [field, el('p', { class: 'error', role: 'alert' })]));

  // Date: an invisible date field lies over the words "Change date".
  const title = el(editing ? 'h3' : 'h1', {});
  const dateInput = el('input', {
    type: 'date', 'aria-label': 'Change date', max: localDate(),
    onchange: () => {
      state.date = dateInput.value && dateInput.value !== localDate() ? dateInput.value : null;
      if (editing && !dateInput.value) state.date = original.date;
      showDate();
      drawMsi();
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
    oninput: () => { state.amount = amount.value; errors.amount.textContent = ''; drawMsi(); },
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
      type: 'button', 'aria-label': label, 'aria-pressed': String(state.payment === value), 'data-value': value,
      onclick: () => {
        state.payment = value;
        pay.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === value)));
        if (value === 'cash') state.msi = false;
        drawMsi();
      },
    }, icon(PAY_ICONS[value], 24)));

  // MSI: offered for a new card expense only.
  const msiButton = el('button', {
    type: 'button', class: 'plain toggle',
    onclick: () => { state.msi = !state.msi; drawMsi(); },
  }, 'MSI');
  const monthButtons = MSI_MONTHS.map((months) => el('button', {
    type: 'button', 'aria-label': `${months} months`,
    onclick: () => { state.months = months; drawMsi(); },
  }, String(months)));
  const preview = el('p', { 'aria-live': 'polite' });
  const msiBox = el('div', { class: 'card msi' },
    el('div', { class: 'months', role: 'group', 'aria-label': 'Number of months' }, ...monthButtons), preview);
  function drawMsi() {
    errors.msi.textContent = '';
    msiButton.hidden = editing || state.payment !== 'card';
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
  showDate();
  drawMsi();

  const save = el('button', { type: 'submit', class: 'main' }, buttonLabel);

  async function submit(event) {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    Object.values(errors).forEach((e) => { e.textContent = ''; });
    const now = localDateTime();
    const values = { ...state, date: state.date ?? now.slice(0, 10), amount: parseAmount(state.amount) };
    try {
      let recorded = 0; // installments, for an MSI purchase
      await transaction((run) => {
        if (state.msi) recorded = saveMsi({ query, run }, values, now);
        else saveExpense({ query, run }, values, now);
      });
      onSaved(recorded);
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

  const pick = (label, select, extra) => el('label', { class: 'pick' }, el('span', { class: 'pick-label' }, label), extra,
    select, el('span', { class: 'pick-arrow' }, icon('chevron-down', 16)));
  return el('form', { class: 'entry', novalidate: true, onsubmit: submit },
    el('div', { class: 'bar' }, title, el('span', { class: 'link date' }, 'Change date', dateInput)),
    errors.date,
    el('label', { class: 'amount' }, el('span', { class: 'sign' }, '$'), amount, el('span', { class: 'muted small' }, 'MXN')),
    errors.amount,
    el('div', { class: 'picks' }, pick('Category', categorySelect, categoryIcon), pick('Item', itemSelect, null)),
    errors.item,
    textRow,
    errors.text,
    state.installment ? null : el('div', { class: 'options' },
      el('div', { class: 'pay', role: 'group', 'aria-label': 'Payment method' }, ...pay), msiButton),
    msiBox,
    errors.msi,
    save);
}

// Tapping an expense in the list.
function openMenu(e, redraw) {
  const error = el('p', { class: 'error', role: 'alert' });
  const actions = el('div', { class: 'stack' });
  const button = (label, onclick, kind = 'plain') => el('button', { type: 'button', class: kind, onclick }, label);
  const state = () => ({
    ...emptyDraft(), amount: formatAmount(e.amount), categoryId: e.category_id,
    itemId: e.item_id, text: e.description, payment: e.payment_method,
  });

  const showActions = () => actions.replaceChildren(
    button('Repeat today', () => {
      draft = state();
      dialog.close();
      redraw();
      toast('Form filled. Check it, then save.');
    }),
    button('Edit', () => {
      dialog.close();
      const form = expenseForm({ ...state(), id: e.id, date: e.expense_date, installment: e.installment_no }, 'Save changes', () => {
        editor.close();
        redraw();
        toast('Expense updated');
      });
      const editor = openDialog(e.msi_plan_id ? `Edit MSI ${e.installment_no}/${e.msi_months}` : 'Edit expense', true, form);
    }),
    button('Delete', confirmDelete, 'plain danger'));

  const confirmDelete = () => actions.replaceChildren(
    el('p', {}, e.msi_plan_id
      ? 'Delete only this installment? The others stay, and this one does not come back. To stop or delete the whole purchase, use Setup, Recurring and MSI.'
      : 'Delete this expense? This cannot be undone.'),
    el('div', { class: 'pair' },
      button('Keep it', showActions),
      button('Delete', async (event) => {
        event.currentTarget.disabled = true;
        try {
          await transaction((run) => deleteExpense({ run }, e.id));
          dialog.close();
          redraw();
          toast('Expense deleted');
        } catch (err) {
          console.error(err);
          error.textContent = `Not deleted. ${err.message}`;
          showActions();
        }
      }, 'plain danger')));

  showActions();
  const dialog = openDialog(`${e.name}, $${formatAmount(e.amount)}`, true,
    el('p', { class: 'muted' }, `${dayTitle(e.expense_date)} · ${e.category} · ${e.payment_method === 'cash' ? 'Cash' : 'Card'}${e.msi_plan_id ? ` · MSI ${e.installment_no}/${e.msi_months}` : ''}`),
    error, actions);
}
