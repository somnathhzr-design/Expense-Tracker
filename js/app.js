import { icon } from './icons.js';
import { openDatabase, query, getSetting, setSettings, exportBytes } from './db.js';
import { el, toast, twoPartSwitch } from './ui.js';
import { drawSetup } from './setup.js';
import { localDate, localDateTime, dayTitle, monthTitle } from './rules.js';

const VERSION = '0.2.0';
const TABS = [
  { id: 'capture', label: 'Capture', icon: 'circle-plus', draw: drawCapture },
  { id: 'summary', label: 'Summary', icon: 'chart-pie', draw: drawSummary },
  { id: 'setup', label: 'Setup', icon: 'sliders-horizontal', draw: () => drawSetup(() => show('setup')) },
  { id: 'backup', label: 'Backup', icon: 'archive', draw: drawBackup },
];
const screen = document.getElementById('screen');
const tabBar = document.getElementById('tabs');
let current = 'capture';
let persistent = null;

function show(id) {
  current = id;
  tabBar.replaceChildren(...TABS.map((t) => el('button', {
    type: 'button',
    'aria-current': t.id === id ? 'page' : undefined,
    onclick: () => { show(t.id); screen.scrollTop = 0; },
  }, icon(t.icon, 24), t.label)));
  const scroll = screen.scrollTop;
  screen.replaceChildren(...TABS.find((t) => t.id === id).draw());
  screen.scrollTop = scroll;
}

const note = (text) => el('p', { class: 'card muted' }, text);

function drawCapture() {
  return [
    el('h1', {}, dayTitle(localDate())),
    note('Expense entry arrives in step 3.'),
  ];
}

function drawSummary() {
  return [
    el('h1', {}, monthTitle(localDate())),
    note('The monthly summary arrives in step 7.'),
  ];
}

function drawBackup() {
  const theme = getSetting('theme');
  const count = Number(getSetting('storage_test_count') ?? 0);
  const [{ total }] = query('SELECT COUNT(*) AS total FROM expenses');
  const fact = (name, value) => el('div', {}, el('dt', {}, name), el('dd', {}, value));

  return [
    el('h1', {}, 'Backup and app info'),
    el('section', { class: 'card stack' },
      el('h2', {}, 'Storage test'),
      el('p', { class: 'muted' }, count === 0
        ? 'No test record saved yet.'
        : `${count} test ${count === 1 ? 'record' : 'records'} saved. Last: ${getSetting('storage_test_at')}`),
      el('button', { type: 'button', class: 'main', onclick: saveTest }, 'Save a test record'),
      el('button', { type: 'button', class: 'plain', onclick: exportTest }, 'Export a test file'),
      el('p', { class: 'muted small' },
        'Close the app fully and reopen it: the number above should not change. This card is replaced by the real backup in step 4.')),
    el('h2', {}, 'Appearance'),
    twoPartSwitch('Appearance', [['light', 'Light'], ['dark', 'Dark']], theme, changeTheme),
    el('h2', {}, 'App info'),
    el('dl', { class: 'card' },
      fact('Version', VERSION),
      fact('Expenses recorded', String(total)),
      fact('Protected storage', persistent === null ? 'Not available' : persistent ? 'Yes' : 'No')),
  ];
}

async function act(work, failure) {
  try {
    await work();
  } catch (err) {
    console.error(err);
    toast(`${failure} ${err.message}`);
  }
  show(current);
}

function changeTheme(value) {
  return act(async () => {
    await setSettings({ theme: value });
    window.applyTheme(value);
  }, 'The appearance was not saved.');
}

function saveTest() {
  return act(async () => {
    const count = Number(getSetting('storage_test_count') ?? 0) + 1;
    await setSettings({ storage_test_count: String(count), storage_test_at: localDateTime() });
    toast('Test record saved');
  }, 'The test record was not saved.');
}

// The iPhone share sheet opens only as a direct result of a tap, so nothing is awaited before it.
async function exportTest() {
  const name = `expense-tracker-test-${localDate()}.sqlite`;
  const file = new File([exportBytes()], name, { type: 'application/octet-stream' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
    const url = URL.createObjectURL(file);
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    if (err.name !== 'AbortError') toast(`The file was not exported. ${err.message}`);
  }
}

// Safari and the Home Screen app keep separate data on an iPhone, so the Safari tab
// only shows how to install and never creates a database.
function inSafariTab() {
  return navigator.standalone === false && navigator.maxTouchPoints > 0;
}

function drawInstall() {
  screen.replaceChildren(
    el('h1', {}, 'Add to your Home Screen'),
    el('ol', { class: 'card steps' },
      el('li', {}, 'Tap the Share button in Safari. It may be under the “…” menu.'),
      el('li', {}, 'Choose “Add to Home Screen”. If you see “Open as Web App”, keep it on.'),
      el('li', {}, 'Open Expenses from its new icon.')),
    el('p', { class: 'muted' },
      'Always use the icon. Safari and the app keep separate data, so expenses entered in one do not appear in the other.'));
}

async function start() {
  if (inSafariTab()) {
    drawInstall();
    return;
  }
  try {
    await openDatabase();
  } catch (err) {
    console.error(err);
    screen.replaceChildren(el('h1', {}, 'The database did not open'),
      note(`Nothing was changed or deleted. Close the app and open it again. ${err.message}`));
    return;
  }
  window.applyTheme(getSetting('theme'));
  try {
    persistent = (await navigator.storage?.persist?.()) ?? null;
  } catch { /* shown as not available */ }
  tabBar.hidden = false;
  show(current);
}

// Redraw on return to the app, so the date is right after midnight.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !tabBar.hidden) show(current);
});

start();
