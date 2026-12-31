import { icon } from './icons.js';
import { openDatabase, query, transaction, getSetting } from './db.js';
import { el, toast } from './ui.js';
import { runPosting } from './posting.js';
import { removeTestSettings } from './backup.js';
import { checkForUpdate, startOffline, updateBar } from './offline.js';
import { drawBackup } from './backup-tab.js';
import { drawCapture } from './capture.js';
import { drawSetup } from './setup.js';
import { drawSummary, showCurrentMonth } from './summary-tab.js';

const VERSION = '1.0.0';
const TABS = [
  { id: 'capture', label: 'Capture', icon: 'circle-plus', draw: () => drawCapture(() => show('capture'), () => show('backup')) },
  { id: 'summary', label: 'Summary', icon: 'chart-pie', draw: () => drawSummary(() => show('summary'), () => show('capture')) },
  { id: 'setup', label: 'Setup', icon: 'sliders-horizontal', draw: () => drawSetup(() => show('setup')) },
  { id: 'backup', label: 'Backup', icon: 'archive', draw: () => drawBackup(VERSION, () => show('backup')) },
];
const screen = document.getElementById('screen');
const tabBar = document.getElementById('tabs');
let current = 'capture';

function show(id) {
  current = id;
  tabBar.replaceChildren(...TABS.map((t) => el('button', {
    type: 'button',
    'aria-current': t.id === id ? 'page' : undefined,
    onclick: () => { showCurrentMonth(); show(t.id); screen.scrollTop = 0; },
  }, icon(t.icon, 24), t.label)));
  const scroll = screen.scrollTop;
  screen.className = id;
  screen.replaceChildren(...[updateBar(), ...TABS.find((t) => t.id === id).draw()].filter(Boolean));
  screen.scrollTop = scroll;
}

const note = (text) => el('p', { class: 'card muted' }, text);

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

async function post() {
  try {
    const added = await runPosting();
    if (added) toast(added === 1 ? '1 scheduled expense added' : `${added} scheduled expenses added`);
  } catch (err) {
    console.error(err);
    toast(`Scheduled expenses were not added. ${err.message}`);
  }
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
    await navigator.storage?.persist?.(); // asks the browser not to clear the data
    if (query("SELECT 1 FROM settings WHERE key LIKE 'storage_test%'").length) await transaction(removeTestSettings);
  } catch (err) {
    console.error(err); // neither is needed to use the app
  }
  await post();
  tabBar.hidden = false;
  show(current);
  // The Backup tab shows the offline state. Other tabs show the update bar when next drawn.
  startOffline(() => { if (current === 'backup') show(current); });
}

// On return to the app: add what is due, and redraw so the date is right after midnight.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || tabBar.hidden) return;
  checkForUpdate();
  await post();
  show(current);
});

start();
