import AppSettings from '../models/AppSettings.js';
import Setting from '../models/Setting.js';

export async function getNotificationSettings() {
  const settings = await AppSettings.findById('global').lean();
  return { notificationsEnabled: settings?.notificationsEnabled !== false };
}

export async function getLoginAlertsEnabled() {
  const settings = await AppSettings.findById('global').lean();
  return settings?.allowLoginAlerts !== false;
}

export async function getTurnstileEnabled() {
  const settings = await AppSettings.findById('global').lean();
  if (settings?.turnstileEnabled !== undefined && typeof settings.turnstileEnabled !== 'boolean') {
    throw new Error('Invalid turnstileEnabled setting');
  }
  return settings?.turnstileEnabled !== false;
}

export async function getMaintenanceSettings() {
  const settings = await AppSettings.findById('global').lean();
  if ((settings?.maintenanceMode !== undefined && typeof settings.maintenanceMode !== 'boolean') ||
      (settings?.maintenanceMessage !== undefined && typeof settings.maintenanceMessage !== 'string')) {
    throw new Error('Invalid maintenance settings');
  }
  return {
    maintenanceMode: settings?.maintenanceMode === true,
    maintenanceMessage: settings?.maintenanceMessage ?? ''
  };
}

export async function getSignupsEnabled() {
  const setting = await Setting.findOne({ key: 'signupsEnabled' }).lean();
  if (setting) {
    if (typeof setting.value !== 'boolean') throw new Error('Invalid signupsEnabled setting');
    return setting.value;
  }
  const legacy = await AppSettings.findById('global').lean();
  return legacy?.signupsEnabled !== false;
}

export async function seedSignupSetting() {
  await Setting.init();
  const value = await getSignupsEnabled();
  await Setting.updateOne({ key: 'signupsEnabled' }, { $setOnInsert: { value } }, { upsert: true });
}

export async function getAnnouncementSettings() {
  const settings = await AppSettings.findById('global').lean();
  return {
    announcementText: settings?.announcementText ?? '',
    announcementEnabled: settings?.announcementEnabled === true,
    announcementType: settings?.announcementType ?? 'info'
  };
}

// Draft text stays private until an admin switches the banner on.
export async function getPublicAnnouncement() {
  const announcement = await getAnnouncementSettings();
  return announcement.announcementEnabled ? announcement : { ...announcement, announcementText: '' };
}

export async function getAppSettings() {
  const [signupsEnabled, turnstileEnabled, notifications, allowLoginAlerts, maintenance, announcement] = await Promise.all([
    getSignupsEnabled(), getTurnstileEnabled(), getNotificationSettings(), getLoginAlertsEnabled(), getMaintenanceSettings(), getAnnouncementSettings()
  ]);
  return { signupsEnabled, turnstileEnabled, ...notifications, allowLoginAlerts, ...maintenance, ...announcement };
}
