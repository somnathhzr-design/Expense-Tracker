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

// A form or menu over the screen. It sits at the top, clear of the iPhone keyboard.
export function openDialog(title, focusTitle, ...content) {
  const dialog = el('dialog', { 'aria-labelledby': 'dialog-title' });
  dialog.append(el('div', { class: 'stack' },
    el('div', { class: 'bar' },
      el('h2', { id: 'dialog-title', tabindex: '-1', autofocus: focusTitle }, title),
      el('button', { type: 'button', class: 'link', onclick: () => dialog.close() }, 'Cancel')),
    ...content));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
