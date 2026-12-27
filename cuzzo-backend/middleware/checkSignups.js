import { getSignupsEnabled } from '../services/appSettings.js';

export default async function checkSignupsEnabled(_req, res, next) {
  try {
    if (!await getSignupsEnabled()) {
      return res.status(403).json({ message: 'Signups are paused. Please check back soon.' });
    }
    return next();
  } catch (error) {
    console.error('Could not check signup settings:', error);
    return res.status(503).json({ message: 'Could not check signup availability' });
  }
}
