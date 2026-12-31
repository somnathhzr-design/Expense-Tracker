// Date rules, kept apart from the screens so they can be tested.
// Dates are the phone's local date as 'YYYY-MM-DD'. Never use toISOString(): it is UTC.

const two = (n) => String(n).padStart(2, '0');

export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export function localDateTime(d = new Date()) {
  return `${localDate(d)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

// '2026-12-30' -> 'Wednesday, 30 Dec'
export function dayTitle(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${DAYS[new Date(y, m - 1, d).getDay()]}, ${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

// '2026-12-30' -> 'December 2026'
export function monthTitle(iso) {
  const [y, m] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

// '2026-12-30' -> '30 Dec'
export function shortDate(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

// Money is a whole number of centavos.
export const MAX_AMOUNT = 9_999_999_999; // $99,999,999.99

// '1,284.50' -> 128450. Returns null if the text is not an amount.
// A comma followed by one or two digits counts as the decimal point, because some
// iPhone regions show a comma on the number keypad.
export function parseAmount(text) {
  let t = text.replace(/[\s$]/g, '');
  if (/^\d*,\d{1,2}$/.test(t)) t = t.replace(',', '.');
  if (!/^(\d+|\d{1,3}(,\d{3})+)?(\.\d{0,2})?$/.test(t) || !/\d/.test(t)) return null;
  const [pesos, cents = ''] = t.replaceAll(',', '').split('.');
  return Number(pesos || 0) * 100 + Number(cents.padEnd(2, '0'));
}

// 128450 -> '1,284.50'
export function formatAmount(centavos) {
  const pesos = String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+$)/g, ',');
  return `${pesos}.${two(centavos % 100)}`;
}
