// The Capture tab: the expense form, the month so far and this month's expenses.
import { icon } from './icons.js';
import { query, transaction } from './db.js';
import { el, openDialog, toast } from './ui.js';
import { swipeRow } from './swipe.js';
import { PAY_ICONS, emptyDraft, expenseForm } from './form.js';
import { listCatalog } from './catalog.js';
import { backupStatus } from './backup.js';
import { deleteExpense, lastItem, monthToDate, recentExpenses } from './expenses.js';
import { dayTitle, daysAgo, formatAmount, localDate, monthTitle, shortDate } from './rules.js';

// What is typed so far. It is kept while the user looks at another tab.
let draft = null;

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
    expenseForm(draft, 'new', (message) => {
      // The category stays, and its item becomes the preselected one next time too.
      draft = { ...emptyDraft(), categoryId: draft.categoryId };
      draft.itemId = lastItem(query, draft.categoryId);
      redraw();
      toast(message);
    }, () => {
      // Only the form is emptied. Cash or card stays as chosen.
      draft = { ...emptyDraft(), payment: draft.payment };
      redraw();
    }),
    el('section', { class: 'panel', 'aria-label': 'Latest expenses' },
      el('div', { class: 'bar total' },
        el('span', { class: 'muted' }, `${monthTitle(today).split(' ')[0]} so far`),
        el('strong', {}, `$${formatAmount(monthToDate(query, today))}`)),
      el('div', { class: 'latest' }, ...latestRows(today, redraw))),
  ];
}

function latestRows(today, redraw) {
  const rows = recentExpenses(query, today);
  const firstOlder = rows.find((e) => e.expense_date.slice(0, 7) < today.slice(0, 7));
  if (!rows.length) return [el('p', { class: 'muted' }, 'No expenses yet.')];
  return rows.flatMap((e) => [
    e === firstOlder ? el('p', { class: 'muted small older' }, 'Earlier months') : null,
    expenseRow(e, redraw, redraw),
  ]).filter(Boolean);
}

// One expense in a list, here and on the Summary tab. Tapping it opens the menu, and swiping
// it left shows the same choices as icons. `redraw` and `openCapture` are as in openMenu.
export function expenseRow(e, redraw, openCapture) {
  return swipeRow(el('button', { type: 'button', class: 'expense', onclick: () => openMenu(e, redraw, openCapture) },
    el('span', { class: `cat-${e.color}` }, icon(e.icon, 20)),
    el('span', { class: 'sr' }, e.category),
    el('span', { class: 'grow' }, e.name, msiTag(e)),
    el('span', { class: `pay-${e.payment_method}` }, icon(PAY_ICONS[e.payment_method], 18)),
    el('span', { class: 'sr' }, e.payment_method === 'cash' ? 'Cash' : 'Card'),
    el('span', { class: 'muted small' }, shortDate(e.expense_date)),
    el('span', { class: 'money' }, formatAmount(e.amount))), [
    ['Edit', 'pencil', () => editExpense(e, redraw)],
    ['Repeat today', 'repeat', () => repeatExpense(e, openCapture)],
    ['Delete', 'trash-2', () => openMenu(e, redraw, openCapture, true)],
  ]);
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

const formState = (e) => ({
  ...emptyDraft(), amount: formatAmount(e.amount), categoryId: e.category_id,
  itemId: e.item_id, text: e.description, payment: e.payment_method,
});

function repeatExpense(e, openCapture) {
  draft = formState(e);
  openCapture();
  toast('Form filled. Check it, then save.');
}

function editExpense(e, redraw) {
  const form = expenseForm({ ...formState(e), id: e.id, date: e.expense_date, installment: e.installment_no }, 'expense', (message) => {
    editor.close();
    redraw();
    toast(message);
  });
  const editor = openDialog(e.msi_plan_id ? `Edit MSI ${e.installment_no}/${e.msi_months}` : 'Edit expense', true, form);
}

// Tapping an expense in a list. `redraw` runs after a change, `openCapture` after Repeat.
// With `deleting` it goes straight to the question before a delete.
function openMenu(e, redraw, openCapture, deleting = false) {
  const error = el('p', { class: 'error', role: 'alert' });
  const actions = el('div', { class: 'stack' });
  const button = (label, onclick, kind = 'plain') => el('button', { type: 'button', class: kind, onclick }, label);

  const showActions = () => actions.replaceChildren(
    button('Repeat today', () => {
      dialog.close();
      repeatExpense(e, openCapture);
    }),
    button('Edit', () => {
      dialog.close();
      editExpense(e, redraw);
    }),
    button('Delete', confirmDelete, 'plain danger'));

  const confirmDelete = () => actions.replaceChildren(
    el('p', {}, e.msi_plan_id
      ? 'Delete only this installment? The others stay, and this one does not come back. To stop or delete the whole purchase, use Setup, Recurring and MSI.'
      : e.recurring_id
        ? 'Delete only this expense? It does not come back, and the next ones are still added. To pause or change them, use Setup, Recurring and MSI.'
        : 'Delete this expense? This cannot be undone.'),
    el('div', { class: 'pair' },
      button('Keep it', () => (deleting ? dialog.close() : showActions())),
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
          if (deleting) confirmDelete();
          else showActions();
        }
      }, 'plain danger')));

  if (deleting) confirmDelete();
  else showActions();
  const dialog = openDialog(`${e.name}, $${formatAmount(e.amount)}`, true,
    el('p', { class: 'muted' }, `${dayTitle(e.expense_date)} · ${e.category} · ${e.payment_method === 'cash' ? 'Cash' : 'Card'}${e.msi_plan_id ? ` · MSI ${e.installment_no}/${e.msi_months}` : e.recurring_id ? ' · Recurring' : ''}`),
    error, actions);
}
