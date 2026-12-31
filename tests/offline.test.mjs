import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stamped } from '../tools/stamp.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('sw.js lists the current files (if not, run: npm run stamp)', () => {
  assert.ok(stamped(read('sw.js')) === read('sw.js'), 'sw.js is out of date. Run: npm run stamp');
});

test('the version is the same in the app and in package.json', () => {
  assert.equal(read('js/app.js').match(/VERSION = '(.*)'/)[1], JSON.parse(read('package.json')).version);
});
