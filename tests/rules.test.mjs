import test from 'node:test';
import assert from 'node:assert/strict';

process.env.TZ = 'America/Mexico_City';
const { localDate, localDateTime, dayTitle, monthTitle } = await import('../js/rules.js');

test('8 pm local time keeps that day, although it is already tomorrow in UTC', () => {
  const evening = new Date('2026-12-31T02:00:00Z');
  assert.equal(localDate(evening), '2026-12-30');
  assert.equal(localDateTime(evening), '2026-12-30 20:00:00');
});

test('titles', () => {
  assert.equal(dayTitle('2026-12-30'), 'Wednesday, 30 Dec');
  assert.equal(monthTitle('2026-12-30'), 'December 2026');
});
