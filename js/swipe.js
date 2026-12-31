// A list row that slides left to uncover icon buttons, as in iPhone apps.
// The row is a small sideways scroller, so the phone itself handles the movement and
// tells a sideways swipe from scrolling the list. The CSS makes it stop open or closed.
import { icon } from './icons.js';
import { el } from './ui.js';

let openRow = null;
let justClosed = false;

const isOpen = (row) => row.scrollLeft > 8;
const slideBack = (row) => row.scrollTo({ left: 0, behavior: 'smooth' });

// Touching anything else closes the open row. That touch does nothing more to another row.
document.addEventListener('pointerdown', (event) => {
  justClosed = Boolean(openRow?.isConnected && isOpen(openRow) && !openRow.contains(event.target));
  if (justClosed) slideBack(openRow);
}, true);

// main: the button that fills the row. actions: [[label, icon name, function], ...]
export function swipeRow(main, actions) {
  // The icons repeat what a tap on the row offers, so screen readers and Tab skip them.
  const row = el('div', { class: 'swipe' }, main, el('div', { class: 'swipe-actions', 'aria-hidden': 'true' },
    ...actions.map(([label, name, run]) => el('button', {
      type: 'button', tabindex: '-1', title: label, class: label.toLowerCase().replace(' ', '-'),
      onclick: () => { row.scrollLeft = 0; run(); },
    }, icon(name, 22)))));
  main.addEventListener('click', (event) => {
    if (!isOpen(row) && !justClosed) return;
    event.stopImmediatePropagation();
    justClosed = false;
    slideBack(row);
  }, true);
  row.addEventListener('scroll', () => {
    if (!isOpen(row) || openRow === row) return;
    if (openRow?.isConnected) slideBack(openRow);
    openRow = row;
  });
  return row;
}
