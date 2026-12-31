// The Backup tab: backup, restore, purge, appearance and app info.
import { icon } from './icons.js';
import { exportBytes, getSetting, query, replaceDatabase, setSettings, sqlLibrary, transaction } from './db.js';
import { el, openDialog, toast, twoPartSwitch } from './ui.js';
import { RuleError } from './catalog.js';
import { backupStatus, makeBackup, readBackup } from './backup.js';
import { latestPurgeDate, purgeExpenses, purgePreview } from './purge.js';
import { makeCsv } from './csv.js';
import { offlineReady } from './offline.js';
import { runPosting } from './posting.js';
import { resetDraft } from './capture.js';
import { dayTitle, daysAgo, formatAmount, localDate, localDateTime, longDate } from './rules.js';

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
      picker,
      el('button', { type: 'button', class: 'row tall', onclick: () => exportCsv(total) },
        el('span', { class: 'accent' }, icon('file-spreadsheet', 22)),
        el('span', {}, 'Export to CSV', el('span', { class: 'sub' }, 'A list of all expenses for Excel'))),
      el('button', { type: 'button', class: 'row tall', onclick: () => openPurge(redraw) },
        el('span', { class: 'danger' }, icon('trash-2', 22)),
        el('span', {}, 'Purge old expenses', el('span', { class: 'sub' }, 'Deletes expenses older than 12 months')))),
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
      fact('Works offline', offlineReady() ? 'Yes' : 'Not yet'),
      fact('Expenses recorded', String(total)),
      fact('First expense', first ? longDate(first) : 'None yet')),
  ];
}

// Offers a file through the iPhone share sheet, or as a download on a computer. The share
// sheet opens only as a direct result of a tap, so nothing may be awaited before this.
async function shareFile(content, name, type) {
  const file = new File([content], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const url = URL.createObjectURL(file);
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const fileTime = (now) => now.replace(' ', '-').replaceAll(':', '');

async function exportCsv(total) {
  if (!total) {
    toast('There are no expenses to export yet');
    return;
  }
  try {
    await shareFile(makeCsv(query), `expenses-${fileTime(localDateTime())}.csv`, 'text/csv');
    toast(`Exported ${plural(total)}`);
  } catch (err) {
    if (err.name === 'AbortError') return; // the share sheet was closed
    console.error(err);
    toast(`The export was not completed. ${err.message}`);
  }
}

// Returns true once a backup file was made.
async function backUp(redraw) {
  let done = false;
  try {
    const now = localDateTime();
    await shareFile(makeBackup(sqlLibrary(), exportBytes(), now), `expense-tracker-${fileTime(now)}.sqlite`, 'application/octet-stream');
    await setSettings({ last_backup_at: now });
    done = true;
    toast('Backup file created');
  } catch (err) {
    // Closing the share sheet without saving is not a backup, and not an error.
    if (err.name !== 'AbortError') {
      console.error(err);
      toast(`The backup was not completed. ${err.message}`);
    }
  }
  redraw();
  return done;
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

function openPurge(redraw) {
  const latest = latestPurgeDate(localDate());
  const kept = `The last 12 months are always kept, so the latest date is ${longDate(latest)}.`;
  if (!purgePreview(query, latest).expenses) {
    openDialog('Nothing to purge yet', true, el('p', {}, `There are no expenses up to ${longDate(latest)}. The last 12 months are always kept.`));
    return;
  }
  let upTo = latest;
  const dateLabel = el('span', {});
  const dateInput = el('input', {
    type: 'date', 'aria-label': 'Purge up to', max: latest, value: latest,
    onchange: () => { upTo = dateInput.value || latest; dateInput.value = upTo; draw(); },
    onclick: () => { try { dateInput.showPicker(); } catch { /* the phone opens it by itself */ } },
  });
  const body = el('div', { class: 'stack' });
  const button = (label, onclick, kind = 'plain') => el('button', { type: 'button', class: kind, onclick }, label);
  const fact = (name, value) => el('div', {}, el('dt', {}, name), el('dd', {}, value));

  function draw(confirming = false, problem = '') {
    dateLabel.textContent = longDate(upTo);
    const error = el('p', { class: 'error', role: 'alert' }, problem);
    const stays = el('p', { class: 'muted small' },
      `${kept} Only expenses are deleted. Categories, items, settings, MSI plans and recurring expenses stay, and running ones carry on with their next expense.`);
    if (upTo > latest) {
      body.replaceChildren(el('p', { class: 'error', role: 'alert' }, `Choose a date up to ${longDate(latest)}.`), stays);
      return;
    }
    const { expenses, total, remaining } = purgePreview(query, upTo);
    if (!expenses) {
      body.replaceChildren(el('p', {}, 'There are no expenses up to this date.'), stays);
      return;
    }
    const status = backupStatus(query, localDate());
    const question = `Delete ${plural(expenses)} up to ${longDate(upTo)}? This cannot be undone.`;
    body.replaceChildren(
      el('dl', { class: 'card' },
        fact('To delete', plural(expenses)),
        fact('Their total', `$${formatAmount(total)}`),
        fact('Remaining', plural(remaining)),
        fact('Last backup', status.last ? daysAgo(status.days) : 'None yet')),
      ...(confirming ? [
        el('p', {}, question),
        error,
        el('div', { class: 'pair' }, button('Keep them', () => draw()), button('Delete', () => purge(expenses), 'plain danger')),
      ] : [
        status.added || !status.last
          ? el('p', { class: 'warn' }, `${plural(status.added)} not in any backup yet.`)
          : el('p', { class: 'muted small' }, 'A backup is the only way to get purged expenses back.'),
        error,
        button('Back up first', async () => { await backUp(redraw); draw(); }, 'main'),
        button(`Delete ${plural(expenses)}`, () => draw(true), 'plain danger'),
        stays,
      ]));
  }

  async function purge(expected) {
    body.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      await transaction((run) => purgeExpenses({ query, run }, upTo, expected, localDate()));
      dialog.close();
      redraw();
      toast(`${plural(expected)} deleted`);
    } catch (err) {
      if (!(err instanceof RuleError)) console.error(err);
      draw(false, `Nothing was deleted. ${err.message}`);
    }
  }

  draw();
  const dialog = openDialog('Purge old expenses', true,
    el('div', { class: 'date-row' }, el('span', { class: 'grow' }, 'Up to and including'),
      el('span', { class: 'link date' }, dateLabel, dateInput)),
    body);
}
