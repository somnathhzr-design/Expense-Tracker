// Offline use. sw.js is a service worker: a small program the browser keeps beside the app.
// It stores a copy of the app's files on the phone and answers from it, with or without internet.
// It never touches the expenses, which are in IndexedDB.
import { el } from './ui.js';
import { icon } from './icons.js';

let registration = null;
let changed = () => {};

export const offlineReady = () => Boolean(registration?.active);

export async function startOffline(onchange) {
  if (!('serviceWorker' in navigator)) return;
  changed = onchange;
  try {
    // 'none': always ask the server for sw.js, never the browser's 10-minute copy.
    registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    changed();
  } catch (err) {
    console.warn('Offline copy not checked:', err.message); // normal without internet
  }
}

function watch(worker) {
  worker?.addEventListener('statechange', () => changed());
}

export function checkForUpdate() {
  registration?.update().catch(() => {}); // normal without internet
}

// Shown on every tab when a new version is stored and waiting. The user decides when to
// change, because the page has to load again.
export function updateBar() {
  const waiting = registration?.waiting;
  if (!waiting) return null;
  return el('button', {
    type: 'button', class: 'remind',
    onclick: () => {
      waiting.addEventListener('statechange', () => { if (waiting.state === 'activated') location.reload(); });
      waiting.postMessage('use-new-version');
    },
  }, el('span', { class: 'grow' }, 'A new version is ready'), 'Update', icon('chevron-right', 18));
}
