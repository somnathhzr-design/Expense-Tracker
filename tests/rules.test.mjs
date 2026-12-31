import test from 'node:test';
import assert from 'node:assert/strict';

process.env.TZ = 'America/Mexico_City';
const { localDate, localDateTime, dayTitle, monthTitle, shortDate, parseAmount, formatAmount } = await import('../js/rules.js');

test('8 pm local time keeps that day, although it is already tomorrow in UTC', () => {
  const evening = new Date('2026-12-31T02:00:00Z');
  assert.equal(localDate(evening), '2026-12-30');
  assert.equal(localDateTime(evening), '2026-12-30 20:00:00');
});

test('titles', () => {
  assert.equal(dayTitle('2026-12-30'), 'Wednesday, 30 Dec');
  assert.equal(shortDate('2026-01-05'), '5 Jan');
  assert.equal(monthTitle('2026-12-30'), 'December 2026');
});

test('amounts are read as whole centavos', () => {
  const cases = {
    '85': 8500, '1,284.50': 128450, '1284.5': 128450, '$ 12,000.00': 1200000, '.5': 50, '7.': 700,
    '12,50': 1250, '1,284': 128400, '0.29': 29, '1.15': 115, '0': 0,
  };
  for (const [text, centavos] of Object.entries(cases)) assert.equal(parseAmount(text), centavos, text);
});

test('text that is not an amount is refused', () => {
  for (const text of ['', '.', 'abc', '1.234', '1,28,4', '-5', '1.2.3', '12a', '1e5', '1,2345']) {
    assert.equal(parseAmount(text), null, text);
  }
});

test('amounts are shown with commas and two decimals', () => {
  assert.equal(formatAmount(128450), '1,284.50');
  assert.equal(formatAmount(5), '0.05');
  assert.equal(formatAmount(1234567800), '12,345,678.00');
});
