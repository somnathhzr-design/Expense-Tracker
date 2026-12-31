// The database layer. sql.js runs SQLite in memory only, so after every commit the
// whole database is written to IndexedDB, the browser's storage on the phone.

import { migrate, schemaVersion } from './migrate.js';

const IDB_NAME = 'expense-tracker';
const STORE = 'files';
const DB_KEY = 'main';

let SQL;
let db;
let savedBytes;                 // the last copy known to be safely on the phone
let queue = Promise.resolve();  // runs transactions one at a time

function idbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbRun(mode, work) {
  const idb = await idbOpen();
  try {
    return await new Promise((resolve, reject) => {
      const tx = idb.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Storage write was cancelled'));
    });
  } finally {
    idb.close();
  }
}

function load(bytes) {
  if (db) db.close();
  db = new SQL.Database(bytes);
  db.run('PRAGMA foreign_keys = ON');
}

// export() resets connection settings, so foreign keys are switched on again.
export function exportBytes() {
  const bytes = db.export();
  db.run('PRAGMA foreign_keys = ON');
  return bytes;
}

async function save() {
  const bytes = exportBytes();
  await idbRun('readwrite', (s) => s.put(bytes, DB_KEY));
  savedBytes = bytes;
}

export async function openDatabase() {
  SQL = await window.initSqlJs({ locateFile: (file) => `vendor/${file}` });
  // A read error must stop here. Only a truly empty store may create a new database.
  const stored = await idbRun('readonly', (s) => s.get(DB_KEY));
  if (stored) {
    load(stored);
    savedBytes = stored;
    await upgrade();
    return;
  }
  const res = await fetch('docs/schema.sql');
  if (!res.ok) throw new Error(`Could not read schema.sql (${res.status})`);
  const schema = await res.text();
  load();
  db.exec(schema);
  migrate(db);
  await save();
}

// Upgrades the data on the phone after an app update. The old data is kept beside it, and
// the stored copy is replaced only once the upgrade has worked.
async function upgrade() {
  const from = schemaVersion(db);
  if (!migrate(db)) return;
  await idbRun('readwrite', (s) => s.put(savedBytes, `before-upgrade-from-${from}`));
  await save();
}

// SELECT: returns an array of row objects. Always pass values as bind parameters.
export function query(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

// One user action = one transaction. work(run) must not be async.
// If the SQL or the save to the phone fails, everything is rolled back.
export function transaction(work) {
  const job = queue.then(async () => {
    db.run('BEGIN');
    try {
      work((sql, params = []) => db.run(sql, params));
      db.run('COMMIT');
    } catch (err) {
      try { db.run('ROLLBACK'); } catch { /* SQLite already rolled back */ }
      throw err;
    }
    try {
      await save();
    } catch (err) {
      load(savedBytes);
      throw err;
    }
  });
  queue = job.catch(() => {});
  return job;
}

// Restore. The new data is written to the phone first, so a failure changes nothing.
export function replaceDatabase(bytes) {
  const job = queue.then(async () => {
    await idbRun('readwrite', (s) => s.put(bytes, DB_KEY));
    load(bytes);
    savedBytes = bytes;
  });
  queue = job.catch(() => {});
  return job;
}

export const sqlLibrary = () => SQL;

export function getSetting(key) {
  return query('SELECT value FROM settings WHERE key = ?', [key])[0]?.value ?? null;
}

export function setSettings(values) {
  return transaction((run) => {
    for (const [key, value] of Object.entries(values)) {
      run(`INSERT INTO settings (key, value) VALUES (?, ?)
           ON CONFLICT (key) DO UPDATE SET value = excluded.value`, [key, value]);
    }
  });
}
