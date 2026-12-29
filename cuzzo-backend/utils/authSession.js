import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import AuthSession from '../models/AuthSession.js';
import User from '../models/User.js';

export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// A session's id is created at login, so it records when the user originally signed in.
const sessionDeadline = (sessionId) =>
  new mongoose.Types.ObjectId(sessionId).getTimestamp().getTime() + SESSION_MAX_AGE_MS;

export async function authenticateSession(token, { allowExpired = false } = {}) {
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { ignoreExpiration: allowExpired });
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
  if (now.getTime() >= sessionDeadline(decoded.sid)) return null;
  const session = await AuthSession.findOne({
    _id: decoded.sid,
    user: userId,
    lastActivity: { $gt: new Date(now.getTime() - SESSION_IDLE_MS) },
    expiresAt: { $gt: now }
  }).lean();
  return session ? { user: decoded.user, session, tokenExpiresAt: decoded.exp * 1000 } : null;
}

// Activity also slides the expiry, up to the maximum age.
export async function recordSessionActivity(sessionId, userId) {
  const now = new Date();
  // Tokens from before session records have no id; the query below simply matches nothing for them.
  const deadline = sessionId ? sessionDeadline(sessionId) : now.getTime() + SESSION_LIFETIME_MS;
  if (now.getTime() >= deadline) return null;
  return AuthSession.findOneAndUpdate({
    _id: sessionId,
    user: userId,
    lastActivity: { $gt: new Date(now.getTime() - SESSION_IDLE_MS) },
    expiresAt: { $gt: now }
  }, {
    $set: { lastActivity: now, expiresAt: new Date(Math.min(now.getTime() + SESSION_LIFETIME_MS, deadline)) }
  }, { returnDocument: 'after' }).lean();
}

// Re-issues an expired token, but only while its session record is still live.
export async function refreshSession(token) {
  const auth = await authenticateSession(token, { allowExpired: true });
  const sid = auth?.session._id && String(auth.session._id);
  if (!sid || !await recordSessionActivity(sid, auth.user.id)) return null;
  const { tv = 0 } = jwt.decode(token);
  const secondsLeft = Math.floor((sessionDeadline(sid) - Date.now()) / 1000);
  return {
    userId: auth.user.id,
    token: jwt.sign({ user: { id: auth.user.id }, sid, tv }, process.env.JWT_SECRET, {
      expiresIn: Math.max(1, Math.min(SESSION_LIFETIME_MS / 1000, secondsLeft))
    })
  };
}
