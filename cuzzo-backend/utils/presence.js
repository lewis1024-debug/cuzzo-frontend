import User from '../models/User.js';

export const PRESENCE_TIMEOUT_MS = 2 * 60 * 1000;

// The only shape of another user's presence that may leave the server.
export function presenceOf(user, now = Date.now()) {
  if (user?.preferences?.showOnlineStatus === false) {
    return { isOnline: false, lastSeenAt: null, showOnlineStatus: false };
  }
  const lastSeenAt = user?.lastSeenAt || null;
  const isOnline = user?.isOnline === true && lastSeenAt !== null &&
    now - new Date(lastSeenAt).getTime() < PRESENCE_TIMEOUT_MS;
  return { isOnline, lastSeenAt, showOnlineStatus: true };
}

export const markOnline = (userId) =>
  User.updateOne({ _id: userId }, { $set: { isOnline: true, lastSeenAt: new Date() } });

export const markOffline = (userId) =>
  User.updateOne({ _id: userId }, { $set: { isOnline: false, lastSeenAt: new Date() } });

// Covers expired tokens and lost connections. lastSeenAt stays at the last real heartbeat.
export const expireStalePresence = (now = Date.now()) =>
  User.updateMany(
    { isOnline: true, $or: [{ lastSeenAt: null }, { lastSeenAt: { $lte: new Date(now - PRESENCE_TIMEOUT_MS) } }] },
    { $set: { isOnline: false } }
  );
