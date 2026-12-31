// Writes the list of the app's files and their fingerprints into sw.js.
// Run `npm run stamp` after any change to the app, or phones keep the old version.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const folder = (name, pattern) => readdirSync(new URL(name, ROOT)).filter((f) => pattern.test(f)).sort().map((f) => name + f);

export function stamped(text) {
  const files = ['index.html', 'manifest.webmanifest', 'docs/schema.sql', ...folder('css/', /\.css$/),
    ...folder('js/', /\.js$/), ...folder('vendor/', /\.(js|wasm)$/), ...folder('fonts/', /\.woff2$/), ...folder('icons/', /\.png$/)];
  const lines = files.map((f) => `  '${f}': 'sha256-${createHash('sha256').update(readFileSync(new URL(f, ROOT))).digest('base64')}',\n`).join('');
  const name = createHash('sha256').update(lines).digest('hex').slice(0, 12);
  const block = `/* files */\nconst CACHE = 'expense-tracker-${name}';\nconst FILES = {\n${lines}};\n`;
  return text.replace(/\/\* files \*\/\n(const CACHE[\s\S]*?\n};\n)?/, () => block);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sw = new URL('sw.js', ROOT);
  writeFileSync(sw, stamped(readFileSync(sw, 'utf8')));
}
