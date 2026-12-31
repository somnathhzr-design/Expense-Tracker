// Rules for the purge: deletes expenses up to a date, and nothing else.
// MSI plans and recurring expenses keep their counters, so a purged expense is not
// posted again and the next one still comes.
import { RuleError } from './catalog.js';

// What a purge up to and including `upTo` would delete.
export function purgePreview(query, upTo) {
  return query(`SELECT COALESCE(SUM(expense_date <= ?1), 0) AS expenses,
                       COALESCE(SUM(CASE WHEN expense_date <= ?1 THEN amount END), 0) AS total,
                       COALESCE(SUM(expense_date > ?1), 0) AS remaining
                  FROM expenses`, [upTo])[0];
}

// `expected` is the count the user confirmed. If it no longer matches, nothing is deleted.
export function purgeExpenses({ query, run }, upTo, expected, today) {
  if (!upTo || upTo > today) throw new RuleError('Choose a date that is not in the future.');
  if (purgePreview(query, upTo).expenses !== expected) throw new RuleError('The expenses changed. Check the numbers again.');
  run('DELETE FROM expenses WHERE expense_date <= ?', [upTo]);
}
