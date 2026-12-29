import { getMaintenanceSettings, getTurnstileEnabled } from '../services/appSettings.js';
import { authenticateSession } from '../utils/authSession.js';
import User from '../models/User.js';

async function findUserByToken(token, options) {
  if (typeof token !== 'string' || !token) return null;
  const auth = await authenticateSession(token, options);
  if (!auth) return null;
  return User.findOne({ _id: auth.user.id, isBanned: { $ne: true } }).select('role').lean();
}

// Signing in and reading your own role must work, or an admin could never get past the gate.
function isAlwaysAllowed({ method, path }) {
  if (/^\/(?:health\/?$|settings\/public\/?$|admin(?:\/|$))/i.test(path)) return true;
  if (method === 'POST') return /^\/auth\/(?:login|session\/logout)\/?$/i.test(path);
  return method === 'GET' && /^\/auth\/me\/?$/i.test(path);
}

export async function socketAllowedDuringMaintenance(socket) {
  const settings = await getMaintenanceSettings();
  return !settings.maintenanceMode || (await findUserByToken(socket.handshake.auth?.token))?.role === 'admin';
}

export async function publicMaintenanceSettings(_req, res) {
  try {
    const [maintenance, turnstileEnabled] = await Promise.all([
      getMaintenanceSettings(),
      getTurnstileEnabled()
    ]);
    res.set('Cache-Control', 'no-store').json({ ...maintenance, turnstileEnabled });
  } catch (error) {
    console.error('Could not load maintenance settings:', error);
    res.set('Cache-Control', 'no-store').status(503).json({ message: 'Could not load app settings' });
  }
}

export async function maintenanceGuard(req, res, next) {
  if (isAlwaysAllowed(req)) return next();
  try {
    const settings = await getMaintenanceSettings();
    if (!settings.maintenanceMode) return next();
    const authorization = req.header('Authorization') || '';
    // An admin refreshes because the token has expired, so only that route may identify them by an expired one.
    const isRefresh = req.method === 'POST' && /^\/auth\/session\/refresh\/?$/i.test(req.path);
    req.user = await findUserByToken(authorization.startsWith('Bearer ') ? authorization.slice(7) : '', { allowExpired: isRefresh });
    if (req.user && req.user.role === 'admin') return next();
    return res.set('Cache-Control', 'no-store').status(503).json({
      message: settings.maintenanceMessage || 'Cuzzo is taking a quick break',
      maintenanceMode: true
    });
  } catch (error) {
    console.error('Could not check maintenance mode:', error);
    return res.status(503).json({ message: 'Could not check app availability' });
  }
}
