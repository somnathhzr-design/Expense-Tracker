// The Setup tab: categories and items.
import { icon } from './icons.js';
import { query, transaction } from './db.js';
import { el, toast, twoPartSwitch } from './ui.js';
import * as catalog from './catalog.js';

const COLORS = ['blue', 'green', 'amber', 'red', 'purple', 'teal', 'gray'];
const ICONS = [
  'house', 'shopping-cart', 'smile', 'cross', 'car', 'utensils', 'layers',
  'coffee', 'gift', 'dumbbell', 'plane', 'bus', 'fuel', 'shirt',
  'book', 'graduation-cap', 'baby', 'heart', 'pill', 'paw-print', 'wrench',
  'phone', 'tv', 'zap', 'music', 'briefcase', 'piggy-bank', 'sofa',
];

let section = 'categories';
let openId = null;       // the category showing its items
let redraw = () => {};

export function drawSetup(onChange) {
  redraw = onChange;
  const top = [
    el('h1', {}, 'Setup'),
    twoPartSwitch('Setup section', [['categories', 'Categories'], ['plans', 'Recurring and MSI']],
      section, (value) => { section = value; redraw(); }),
  ];
  if (section === 'plans') {
    return [...top, el('p', { class: 'card muted' }, 'MSI plans arrive in step 5 and recurring expenses in step 6.')];
  }
  const all = catalog.listCatalog(query);
  const on = all.filter((c) => c.active);
  const off = all.filter((c) => !c.active);
  return [
    ...top,
    el('div', { class: 'card list' },
      ...on.map((c, i) => drawCategory(c, i + 1, on.length)),
      el('button', { type: 'button', class: 'row add', onclick: () => editCategory(null, on.length + 1, on.length + 1) },
        icon('plus', 22), 'Add category')),
    ...(off.length ? [
      el('h2', {}, 'Turned off'),
      el('div', { class: 'card list' }, ...off.map((c) => el('button', {
        type: 'button', class: 'row muted', onclick: () => editCategory(c),
      }, icon(c.icon, 22), el('span', { class: 'grow' }, c.name), icon('chevron-right', 18)))),
    ] : []),
    el('p', { class: 'muted small' }, 'Tap an item to rename it or turn it off. Past expenses keep their category.'),
  ];
}

function drawCategory(c, position, total) {
  const open = c.id === openId;
  const active = c.items.filter((i) => i.active).length;
  return el('div', {},
    el('button', {
      type: 'button', class: 'row', 'aria-expanded': String(open),
      onclick: () => { openId = open ? null : c.id; redraw(); },
    },
    el('span', { class: `cat-${c.color}` }, icon(c.icon, 22)),
    el('span', { class: 'grow' }, c.name),
    el('span', { class: 'muted small' }, `${active} ${active === 1 ? 'item' : 'items'}`),
    el('span', { class: 'muted' }, icon(open ? 'chevron-up' : 'chevron-down', 18))),
    open ? el('div', { class: 'chips' },
      ...c.items.map((i) => el('button', {
        type: 'button', class: i.active ? 'chip' : 'chip off', onclick: () => editItem(c, i),
      }, i.active ? i.name : `${i.name} (off)`)),
      el('button', { type: 'button', class: 'chip new', onclick: () => editItem(c, null) }, 'Add item'),
      el('button', { type: 'button', class: 'link', onclick: () => editCategory(c, position, total) }, 'Edit category'))
      : null);
}

// One form for adding and editing. It sits at the top of the screen, clear of the keyboard.
function openForm({ title, record, fields = [], save, setActive, remove }) {
  const error = el('p', { class: 'error', id: 'form-error', role: 'alert' });
  const name = el('input', {
    type: 'text', id: 'form-name', value: record?.name ?? '', autocomplete: 'off', autocapitalize: 'sentences',
    enterkeyhint: 'done', 'aria-describedby': 'form-error', autofocus: !record,
  });
  const actions = el('div', { class: 'actions' });
  const dialog = el('dialog', { 'aria-labelledby': 'form-title' });

  // Saves in one transaction, then closes. If it fails, the form stays open with the reason.
  async function commit(work, message) {
    const buttons = [...dialog.querySelectorAll('button')];
    buttons.forEach((b) => { b.disabled = true; });
    error.textContent = '';
    try {
      await transaction((run) => work({ query, run }));
      dialog.close();
      redraw();
      toast(message);
    } catch (err) {
      if (!(err instanceof catalog.RuleError)) console.error(err);
      error.textContent = err instanceof catalog.RuleError ? err.message : `Not saved. ${err.message}`;
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  function drawActions(confirming = false) {
    const button = (label, onclick, kind = 'plain') => el('button', { type: 'button', class: kind, onclick }, label);
    if (confirming) {
      actions.replaceChildren(
        el('p', {}, `Delete “${record.name}”${record.items?.length ? ' and all its items' : ''}? This cannot be undone.`),
        el('div', { class: 'pair' },
          button('Keep it', () => drawActions()),
          button('Delete', () => commit((db) => remove(db), `“${record.name}” deleted`), 'plain danger')));
      return;
    }
    actions.replaceChildren(
      ...(record ? [el('div', { class: 'pair' },
        record.active
          ? button('Turn off', () => commit((db) => setActive(db, false), `“${record.name}” turned off`))
          : button('Turn back on', () => commit((db) => setActive(db, true), `“${record.name}” turned on`)),
        record.used ? null : button('Delete', () => drawActions(true), 'plain danger'))] : []),
      ...(record?.used ? [el('p', { class: 'muted small' }, 'Already used in expenses, so it can be turned off but not deleted.')] : []));
  }

  drawActions();
  dialog.append(el('form', {
    class: 'stack',
    onsubmit: (event) => { event.preventDefault(); commit((db) => save(db, name.value), 'Saved'); },
  },
  el('div', { class: 'bar' },
    el('h2', { id: 'form-title', tabindex: '-1', autofocus: !!record }, title),
    el('button', { type: 'button', class: 'link', onclick: () => dialog.close() }, 'Cancel')),
  el('label', { class: 'field', for: 'form-name' }, el('span', {}, 'Name'), name),
  error,
  ...fields,
  el('button', { type: 'submit', class: 'main' }, 'Save'),
  actions));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

// A grid where one choice is selected.
function choices(label, values, selected, draw, onpick) {
  const buttons = values.map((value) => el('button', {
    type: 'button', 'aria-label': value.replaceAll('-', ' '), 'aria-pressed': String(value === selected),
    onclick: () => {
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(values[i] === value)));
      onpick(value);
    },
  }, draw(value)));
  return el('div', { role: 'group', 'aria-label': label },
    el('p', { class: 'muted small' }, label), el('div', { class: 'choices' }, ...buttons));
}

function editCategory(c, position, total) {
  let chosenIcon = c?.icon ?? 'layers';
  let color = c?.color ?? 'blue';
  let place = position;
  const icons = choices('Icon', ICONS, chosenIcon, (v) => icon(v, 24), (v) => { chosenIcon = v; });
  icons.classList.add(`cat-${color}`);
  const colors = choices('Color', COLORS, color, (v) => el('span', { class: `swatch cat-${v}` }), (v) => {
    icons.classList.replace(`cat-${color}`, `cat-${v}`);
    color = v;
  });

  const fields = [colors, icons];
  if (c?.active !== 0) {
    const text = el('span', { class: 'grow', 'aria-live': 'polite' });
    const step = (by, label, name) => el('button', {
      type: 'button', class: 'step', 'aria-label': label, onclick: () => { place += by; show(); },
    }, icon(name, 22));
    const up = step(-1, 'Move up', 'chevron-up');
    const down = step(1, 'Move down', 'chevron-down');
    const show = () => {
      text.textContent = `Position ${place} of ${total}`;
      up.disabled = place === 1;
      down.disabled = place === total;
    };
    show();
    fields.push(el('div', { class: 'bar' }, text, up, down));
  }

  openForm({
    title: c ? 'Edit category' : 'Add category',
    record: c,
    fields,
    save: (db, name) => {
      const id = catalog.saveCategory(db, { id: c?.id ?? null, name, icon: chosenIcon, color, position: place });
      if (!c) openId = id;
    },
    setActive: (db, active) => catalog.setCategoryActive(db, c.id, active),
    remove: (db) => catalog.deleteCategory(db, c.id),
  });
}

function editItem(c, item) {
  openForm({
    title: item ? `Edit item in ${c.name}` : `Add item to ${c.name}`,
    record: item,
    save: (db, name) => catalog.saveItem(db, { id: item?.id ?? null, categoryId: c.id, name }),
    setActive: (db, active) => catalog.setItemActive(db, item.id, active),
    remove: (db) => catalog.deleteItem(db, item.id),
  });
}
