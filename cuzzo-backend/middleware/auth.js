import { authenticateSession } from '../utils/authSession.js';
import User from '../models/User.js';

export default async function authMiddleware(req, res, next) {
  const authorization = req.header('Authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if(!token) return res.status(401).json({ message: 'No token, access denied' });

  try {
    const auth = await authenticateSession(token);
    if (!auth) return res.status(401).json({ message: 'Token is not valid' });
    if (!await User.exists({ _id: auth.user.id, isBanned: { $ne: true } })) {
      return res.status(403).json({ message: 'Account unavailable' });
    }
    req.user = auth.user;
    req.sessionId = auth.session._id;
    next();
  } catch (err) {
    console.error('Failed to validate session:', err);
    res.status(503).json({ message: 'Could not validate session' });
  }
}