// Opens a fresh in-memory database with the same query and run functions the app uses.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const SQL = await createRequire(import.meta.url)('../vendor/sql-wasm.js')();
const schema = readFileSync(new URL('../docs/schema.sql', import.meta.url), 'utf8');

export { SQL };

export function open(bytes) {
  const sql = new SQL.Database(bytes);
  if (bytes) sql.run('PRAGMA foreign_keys = ON');
  else sql.exec(schema);
  const run = (text, params = []) => sql.run(text, params);
  const query = (text, params = []) => {
    const st = sql.prepare(text, params);
    const rows = [];
    while (st.step()) rows.push(st.getAsObject());
    st.free();
    return rows;
  };
  return { run, query, sql };
}
