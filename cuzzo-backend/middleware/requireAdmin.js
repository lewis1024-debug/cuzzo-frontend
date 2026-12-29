import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import AdminSession from '../models/AdminSession.js';

export async function authenticateAdminToken(token) {
  if (!token) return { status: 401, message: 'Admin authentication required' };
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return { status: 401, message: 'Invalid or expired admin session' };
  }
  if (payload?.purpose !== 'admin' || payload.role !== 'admin' || !mongoose.isValidObjectId(payload.sub) || !mongoose.isValidObjectId(payload.sid)) {
    return { status: 403, message: 'Admin access required' };
  }
  const [admin, session] = await Promise.all([
    Admin.findById(payload.sub).select('email name role').lean(),
    AdminSession.exists({ _id: payload.sid, adminId: payload.sub, expiresAt: { $gt: new Date() } })
  ]);
  if (!admin || admin.role !== 'admin' || !session) return { status: 403, message: 'Admin access required' };
  return { admin, sessionId: payload.sid };
}

export default async function requireAdmin(req, res, next) {
  const header = req.header('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  try {
    const result = await authenticateAdminToken(token);
    if (!result.admin) return res.status(result.status).json({ message: result.message });
    req.admin = result.admin;
    req.adminSessionId = result.sessionId;
    return next();
  } catch (error) {
    console.error('Admin authentication failed:', error);
    return res.status(503).json({ message: 'Could not validate admin session' });
  }
}
