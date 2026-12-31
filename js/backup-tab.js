// The Backup tab: backup, restore, appearance and app info.
import { icon } from './icons.js';
import { exportBytes, getSetting, query, replaceDatabase, setSettings, sqlLibrary } from './db.js';
import { el, openDialog, toast, twoPartSwitch } from './ui.js';
import { RuleError } from './catalog.js';
import { backupStatus, makeBackup, readBackup } from './backup.js';
import { runPosting } from './posting.js';
import { resetDraft } from './capture.js';
import { dayTitle, daysAgo, localDate, localDateTime, longDate } from './rules.js';

const plural = (n) => `${n} ${n === 1 ? 'expense' : 'expenses'}`;

export function drawBackup(version, redraw) {
  const status = backupStatus(query, localDate());
  const [{ total, first }] = query('SELECT COUNT(*) AS total, MIN(expense_date) AS first FROM expenses');
  const fact = (name, value) => el('div', {}, el('dt', {}, name), el('dd', {}, value));
  const picker = el('input', {
    type: 'file', class: 'sr', tabindex: '-1', 'aria-hidden': 'true',
    onchange: () => { if (picker.files[0]) openRestore(picker.files[0], total, redraw); picker.value = ''; },
  });

  return [
    el('h1', {}, 'Backup and app info'),
    el('section', { class: 'card stack' },
      el('div', {},
        el('h2', { class: 'big' }, status.last ? `Last backup ${daysAgo(status.days)}` : 'No backup yet'),
        el('p', { class: status.due ? 'warn' : 'muted' }, status.last
          ? `${longDate(status.last)}. ${plural(status.added)} added since.`
          : `${plural(status.added)} not backed up.`)),
      el('button', { type: 'button', class: 'main', onclick: () => backUp(redraw) }, 'Back up now'),
      el('p', { class: 'muted small' },
        'Your expenses exist only on this phone. Save the backup file to iCloud Drive or send it to yourself.')),
    el('div', { class: 'card list' },
      el('button', { type: 'button', class: 'row tall', onclick: () => picker.click() },
        el('span', { class: 'accent' }, icon('rotate-ccw', 22)),
        el('span', {}, 'Restore from a backup', el('span', { class: 'sub' }, 'Replaces everything in the app'))),
      picker),
    el('h2', {}, 'Appearance'),
    twoPartSwitch('Appearance', [['light', 'Light'], ['dark', 'Dark']], getSetting('theme'), async (value) => {
      try {
        await setSettings({ theme: value });
        window.applyTheme(value);
      } catch (err) {
        console.error(err);
        toast(`The appearance was not saved. ${err.message}`);
      }
      redraw();
    }),
    el('h2', {}, 'App info'),
    el('dl', { class: 'card' },
      fact('Version', version),
      fact('Expenses recorded', String(total)),
      fact('First expense', first ? longDate(first) : 'None yet')),
  ];
}

// The iPhone share sheet opens only as a direct result of a tap, so nothing is awaited before it.
async function backUp(redraw) {
  try {
    const now = localDateTime();
    const name = `expense-tracker-${now.replace(' ', '-').replaceAll(':', '')}.sqlite`;
    const file = new File([makeBackup(sqlLibrary(), exportBytes(), now)], name, { type: 'application/octet-stream' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
    } else {
      const url = URL.createObjectURL(file);
      el('a', { href: url, download: name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    await setSettings({ last_backup_at: now });
    toast('Backup file created');
  } catch (err) {
    // Closing the share sheet without saving is not a backup, and not an error.
    if (err.name !== 'AbortError') {
      console.error(err);
      toast(`The backup was not completed. ${err.message}`);
    }
  }
  redraw();
}

async function openRestore(file, currentTotal, redraw) {
  let backup;
  try {
    backup = readBackup(sqlLibrary(), new Uint8Array(await file.arrayBuffer()));
  } catch (err) {
    if (!(err instanceof RuleError)) console.error(err);
    openDialog('This file cannot be restored', true,
      el('p', {}, err instanceof RuleError ? err.message : `The file could not be read. ${err.message}`),
      el('p', { class: 'muted' }, 'Nothing was changed.'));
    return;
  }

  const error = el('p', { class: 'error', role: 'alert' });
  const confirm = el('button', { type: 'button', class: 'plain danger' }, 'Replace everything');
  confirm.addEventListener('click', async () => {
    confirm.disabled = true;
    try {
      await replaceDatabase(backup.bytes);
      resetDraft();
      window.applyTheme(getSetting('theme'));
      dialog.close();
      redraw();
      toast(`Restored ${plural(backup.expenses)}`);
      if (await runPosting()) redraw(); // months missed since the backup
    } catch (err) {
      console.error(err);
      error.textContent = `Not restored, and nothing was changed. ${err.message}`;
      confirm.disabled = false;
    }
  });
  const dialog = openDialog('Restore this backup?', true,
    el('dl', { class: 'card' },
      el('div', {}, el('dt', {}, 'Backup made'), el('dd', {}, backup.madeAt ? `${dayTitle(backup.madeAt.slice(0, 10))}, ${backup.madeAt.slice(11, 16)}` : 'Unknown')),
      el('div', {}, el('dt', {}, 'In the backup'), el('dd', {}, plural(backup.expenses))),
      el('div', {}, el('dt', {}, 'Latest expense'), el('dd', {}, backup.latest ? longDate(backup.latest) : 'None')),
      el('div', {}, el('dt', {}, 'In the app now'), el('dd', {}, plural(currentTotal)))),
    el('p', {}, 'Everything in the app now, including categories and items, is replaced by the backup. This cannot be undone.'),
    error, confirm);
}
