import User from '../models/User.js';

export const USERNAME_MESSAGE = 'Username must be 3–20 letters and numbers, including at least one of each.';
export const normalizeUsername = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
export const isValidUsername = (value) => /^(?=.*[a-z])(?=.*\d)[a-z\d]{3,20}$/.test(value);

let indexPromise;
export function ensureUsernameIndex() {
  if (!indexPromise) {
    indexPromise = User.collection.createIndex(
      { username: 1 },
      { name: 'unique_username', unique: true, partialFilterExpression: { username: { $type: 'string' } } }
    ).catch((error) => {
      indexPromise = undefined;
      throw error;
    });
  }
  return indexPromise;
}

export function nextUsernameChangeAt(date) {
  if (!date) throw new Error('Missing username change date');
  const original = new Date(date);
  if (Number.isNaN(original.getTime())) throw new Error('Missing username change date');
  const next = new Date(original);
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + 3);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}
