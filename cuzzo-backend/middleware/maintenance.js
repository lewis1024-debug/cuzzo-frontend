import { getMaintenanceSettings } from '../services/appSettings.js';
import { authenticateAdminToken } from './requireAdmin.js';

export async function socketAllowedDuringMaintenance(socket) {
  const settings = await getMaintenanceSettings();
  return !settings.maintenanceMode || Boolean((await authenticateAdminToken(socket.handshake.auth?.adminToken)).admin);
}

export async function publicMaintenanceSettings(_req, res) {
  try {
    res.set('Cache-Control', 'no-store').json(await getMaintenanceSettings());
  } catch (error) {
    console.error('Could not load maintenance settings:', error);
    res.set('Cache-Control', 'no-store').status(503).json({ message: 'Could not load app settings' });
  }
}

export async function maintenanceGuard(req, res, next) {
  if (/^\/(?:health\/?$|settings\/public\/?$|admin(?:\/|$))/i.test(req.path)) return next();
  try {
    const settings = await getMaintenanceSettings();
    if (!settings.maintenanceMode) return next();
    const authorization = req.header('Authorization') || '';
    const token = req.header('X-Admin-Token') || (authorization.startsWith('Bearer ') ? authorization.slice(7) : '');
    if ((await authenticateAdminToken(token)).admin) return next();
    return res.set('Cache-Control', 'no-store').status(503).json({
      message: settings.maintenanceMessage || 'Cuzzo is taking a quick break',
      maintenanceMode: true
    });
  } catch (error) {
    console.error('Could not check maintenance mode:', error);
    return res.status(503).json({ message: 'Could not check app availability' });
  }
}
