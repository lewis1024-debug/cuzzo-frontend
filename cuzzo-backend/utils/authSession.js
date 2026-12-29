import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import AuthSession from '../models/AuthSession.js';
import User from '../models/User.js';

export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export async function authenticateSession(token) {
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return null;
  }
  const userId = decoded?.user?.id;
  if (typeof userId !== 'string' || !userId) return null;
  if (await User.hasNewerTokenVersion(userId, decoded.tv ?? 0)) return null;

  // Tokens issued before session records were introduced do not contain a sid.
  // Accept them temporarily if they are still cryptographically valid and unexpired.
  if (!decoded.sid) {
    return {
      user: decoded.user,
      session: { _id: null },
      tokenExpiresAt: Number.isFinite(decoded?.exp) ? decoded.exp * 1000 : null
    };
  }

  if (!Number.isFinite(decoded?.exp)) return null;
  if (!mongoose.isValidObjectId(userId) ||
      typeof decoded.sid !== 'string' || !mongoose.isValidObjectId(decoded.sid)) return null;
  const now = new Date();
  const session = await AuthSession.findOne({
    _id: decoded.sid,
    user: userId,
    lastActivity: { $gt: new Date(now.getTime() - SESSION_IDLE_MS) },
    expiresAt: { $gt: now }
  }).lean();
  return session ? { user: decoded.user, session, tokenExpiresAt: decoded.exp * 1000 } : null;
}

// Activity also slides the expiry, so a session in use never runs out.
export async function recordSessionActivity(sessionId, userId) {
  const now = new Date();
  return AuthSession.findOneAndUpdate({
    _id: sessionId,
    user: userId,
    lastActivity: { $gt: new Date(now.getTime() - SESSION_IDLE_MS) },
    expiresAt: { $gt: now }
  }, { $set: { lastActivity: now, expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS) } }, { returnDocument: 'after' }).lean();
}

// Re-issues an expired token, but only while its session record is still live.
export async function refreshSession(token) {
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { ignoreExpiration: true });
  } catch {
    return null;
  }
  const userId = decoded?.user?.id;
  const sid = decoded?.sid;
  if (typeof userId !== 'string' || !mongoose.isValidObjectId(userId) ||
      typeof sid !== 'string' || !mongoose.isValidObjectId(sid)) return null;
  const tv = decoded.tv ?? 0;
  if (await User.hasNewerTokenVersion(userId, tv)) return null;
  if (!await recordSessionActivity(sid, userId)) return null;
  return {
    userId,
    token: jwt.sign({ user: { id: userId }, sid, tv }, process.env.JWT_SECRET, { expiresIn: SESSION_LIFETIME_MS / 1000 })
  };
}
