// A list row that slides left to uncover icon buttons, as in iPhone apps.
// The row is a small sideways scroller, so the phone itself handles the movement and
// tells a sideways swipe from scrolling the list. The CSS makes it stop open or closed.
import { icon } from './icons.js';
import { el } from './ui.js';

let justClosed = false;

const isOpen = (row) => row.scrollLeft > 8;

// The row is closed at once and only its picture slides. A sliding scroll position would
// still count as open, and would get in the way of the next swipe.
function close(row) {
  const from = `translateX(${-row.scrollLeft}px)`;
  row.scrollLeft = 0;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const part of row.children) part.animate([{ transform: from }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
}

// Touching anything else closes an open row. A tap that does so does nothing more to another row.
document.addEventListener('pointerdown', (event) => {
  const others = [...document.querySelectorAll('.swipe')].filter((row) => isOpen(row) && !row.contains(event.target));
  others.forEach(close);
  justClosed = others.length > 0;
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
    if (isOpen(row)) close(row);
  }, true);
  return row;
}
