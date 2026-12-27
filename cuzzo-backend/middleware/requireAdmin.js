import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import AdminSession from '../models/AdminSession.js';

export default async function requireAdmin(req, res, next) {
  const header = req.header('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ message: 'Admin authentication required' });
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ message: 'Invalid or expired admin session' });
  }
  if (payload?.purpose !== 'admin' || payload.role !== 'admin' || !mongoose.isValidObjectId(payload.sub) || !mongoose.isValidObjectId(payload.sid)) {
    return res.status(403).json({ message: 'Admin access required' });
  }
  try {
    const [admin, session] = await Promise.all([
      Admin.findById(payload.sub).select('email name role').lean(),
      AdminSession.exists({ _id: payload.sid, adminId: payload.sub, expiresAt: { $gt: new Date() } })
    ]);
    if (!admin || admin.role !== 'admin' || !session) return res.status(403).json({ message: 'Admin access required' });
    req.admin = admin;
    req.adminSessionId = payload.sid;
    return next();
  } catch (error) {
    console.error('Admin authentication failed:', error);
    return res.status(503).json({ message: 'Could not validate admin session' });
  }
}
