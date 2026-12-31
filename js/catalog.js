// Rules for categories and items. No screen code here, so the rules can be tested.
// Every function that changes data runs inside one transaction and receives
// `query` (SELECT) and `run` (INSERT, UPDATE, DELETE).

export const MAX_NAME = 40;

// A mistake the user can correct. Its message is shown next to the field.
// `field` says which one, on forms with several.
export class RuleError extends Error {
  constructor(message, field) {
    super(message);
    this.field = field;
  }
}

const USED = (column, id) => `(
  EXISTS (SELECT 1 FROM expenses  WHERE ${column} = ${id}) OR
  EXISTS (SELECT 1 FROM msi_plans WHERE ${column} = ${id}) OR
  EXISTS (SELECT 1 FROM recurring WHERE ${column} = ${id}))`;

// Active first, each category with its items.
export function listCatalog(query) {
  const items = query(`SELECT i.*, ${USED('item_id', 'i.id')} AS used
                         FROM items i ORDER BY i.active DESC, i.id`);
  return query(`SELECT c.*, ${USED('category_id', 'c.id')} AS used
                  FROM categories c ORDER BY c.active DESC, c.sort_order, c.id`)
    .map((c) => ({ ...c, items: items.filter((i) => i.category_id === c.id) }));
}

// SQLite ignores case only for unaccented letters, so the comparison is done here.
export const sameName = (a, b) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();

export function cleanText(raw, field) {
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!name) throw new RuleError('Enter a name.', field);
  if ([...name].length > MAX_NAME) throw new RuleError(`Use at most ${MAX_NAME} characters.`, field);
  return name;
}

function cleanName(raw, others, what) {
  const name = cleanText(raw);
  const twin = others.find((o) => sameName(o.name, name));
  if (twin) {
    throw new RuleError(twin.active
      ? `${what} “${twin.name}” already exists.`
      : `${what} “${twin.name}” already exists but is off. Turn it back on instead.`);
  }
  return name;
}

const activeIds = (query) =>
  query('SELECT id FROM categories WHERE active = 1 ORDER BY sort_order, id').map((r) => r.id);

function renumber(run, ids) {
  ids.forEach((id, i) => run('UPDATE categories SET sort_order = ? WHERE id = ?', [i + 1, id]));
}

// Without an id it adds a category. `position` counts from 1 among the active ones.
export function saveCategory({ query, run }, { id = null, name, icon, color, position }) {
  const others = query('SELECT name, active FROM categories WHERE id IS NOT ?', [id]);
  const clean = cleanName(name, others, 'A category called');
  const ids = activeIds(query);
  let savedId = id;
  if (id === null) {
    run('INSERT INTO categories (name, icon, color, sort_order) VALUES (?, ?, ?, ?)',
      [clean, icon, color, ids.length + 1]);
    savedId = query('SELECT last_insert_rowid() AS id')[0].id;
    ids.push(savedId);
  } else {
    run('UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?', [clean, icon, color, id]);
  }
  if (position && ids.includes(savedId)) {
    const rest = ids.filter((x) => x !== savedId);
    rest.splice(position - 1, 0, savedId);
    renumber(run, rest);
  }
  return savedId;
}

export function saveItem({ query, run }, { id = null, categoryId, name }) {
  const others = query('SELECT name, active FROM items WHERE category_id = ? AND id IS NOT ?', [categoryId, id]);
  const clean = cleanName(name, others, 'An item called');
  if (id === null) {
    run('INSERT INTO items (category_id, name) VALUES (?, ?)', [categoryId, clean]);
    return query('SELECT last_insert_rowid() AS id')[0].id;
  }
  run('UPDATE items SET name = ? WHERE id = ?', [clean, id]);
  return id;
}

function keepOneCategory(query, id) {
  const ids = activeIds(query);
  if (ids.length === 1 && ids[0] === id) throw new RuleError('Keep at least one category on.');
}

export function setCategoryActive({ query, run }, id, active) {
  if (!active) keepOneCategory(query, id);
  run('UPDATE categories SET active = ?, sort_order = ? WHERE id = ?',
    [active ? 1 : 0, activeIds(query).length + 1, id]);
  renumber(run, activeIds(query));
}

export function setItemActive({ run }, id, active) {
  run('UPDATE items SET active = ? WHERE id = ?', [active ? 1 : 0, id]);
}

// Only something never used can be deleted. The foreign keys refuse it as well.
export function deleteCategory({ query, run }, id) {
  if (query(`SELECT ${USED('category_id', '?1')} AS used`, [id])[0].used) {
    throw new RuleError('This category is already used, so it can only be turned off.');
  }
  keepOneCategory(query, id);
  run('DELETE FROM items WHERE category_id = ?', [id]);
  run('DELETE FROM categories WHERE id = ?', [id]);
  renumber(run, activeIds(query));
}

export function deleteItem({ query, run }, id) {
  if (query(`SELECT ${USED('item_id', '?1')} AS used`, [id])[0].used) {
    throw new RuleError('This item is already used, so it can only be turned off.');
  }
  run('DELETE FROM items WHERE id = ?', [id]);
}
