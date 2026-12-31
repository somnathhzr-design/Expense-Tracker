// Small helpers shared by the screens.

// Builds one element. Text is always added as text, never as HTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else if (value === true) node.setAttribute(name, '');
    else if (value !== undefined && value !== false) node.setAttribute(name, value);
  }
  node.append(...children.filter((c) => c !== null));
  return node;
}

let toastTimer;
export function toast(message) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 4000);
}

// Two buttons side by side, one selected. options: [[value, label], ...]
export function twoPartSwitch(label, options, selected, onpick) {
  return el('div', { class: 'switch', role: 'group', 'aria-label': label },
    ...options.map(([value, text]) => el('button', {
      type: 'button',
      'aria-pressed': String(value === selected),
      onclick: () => onpick(value),
    }, text)));
}

// Popups sit in the middle of the part of the screen that is visible. The iPhone keypad covers
// the page without resizing it; only visualViewport tells how much is left. The CSS uses these
// values, so an open popup moves up with the keypad and back down when it closes.
const view = window.visualViewport;
function fitPopups() {
  const root = document.documentElement;
  if (view.scale > 1.01) return; // zoomed in by hand
  const keypad = window.innerHeight - view.height > 120;
  root.classList.toggle('keypad', keypad);
  root.style.setProperty('--view-top', `${keypad ? view.offsetTop : 0}px`);
  root.style.setProperty('--view-height', keypad ? `${view.height}px` : '100dvh');
  const field = document.activeElement;
  const dialog = keypad && field.closest?.('dialog');
  if (!dialog || !field.matches('input')) return;
  // In a popup too tall for the space left, bring the field being typed in into sight.
  const box = dialog.getBoundingClientRect();
  const at = field.getBoundingClientRect();
  if (at.bottom > box.bottom - 12) dialog.scrollTop += at.bottom - box.bottom + 24;
  else if (at.top < box.top + 12) dialog.scrollTop -= box.top - at.top + 24;
}
view?.addEventListener('resize', fitPopups);
view?.addEventListener('scroll', fitPopups);

// A form or menu over the screen.
export function openDialog(title, focusTitle, ...content) {
  const dialog = el('dialog', { 'aria-label': title });
  dialog.append(el('div', { class: 'stack' },
    el('div', { class: 'bar' },
      el('h2', { tabindex: '-1', autofocus: focusTitle }, title),
      el('button', { type: 'button', class: 'link', onclick: () => dialog.close() }, 'Cancel')),
    ...content));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
