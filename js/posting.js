// Runs monthly posting when the app opens, returns to the screen, or restores a backup.
import { query, transaction } from './db.js';
import { isPostingDue, postDue } from './plans.js';
import { localDateTime } from './rules.js';

// Returns how many expenses were added. Writes nothing when nothing is due.
export async function runPosting() {
  let added = 0;
  const now = localDateTime();
  if (isPostingDue(query, now.slice(0, 10))) {
    // postDue reads the counters again inside the transaction, so two runs cannot add the same one.
    await transaction((run) => { added = postDue({ query, run }, now); });
  }
  return added;
}
