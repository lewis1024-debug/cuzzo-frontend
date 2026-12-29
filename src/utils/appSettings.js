export const DEFAULT_APP_SETTINGS = {
  theme: 'dark',
  whoCanMessage: 'matches',
  showOnlineStatus: true,
  readReceipts: true,
  messageNotifications: true,
  matchNotifications: true,
  emailNotifications: true,
  sound: true,
  wallpaper: 'midnight',
  bubbleColor: 'coral',
  fontSize: 'medium'
};

const getActiveUserId = () => {
  try {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    return user?._id || user?.id || 'guest';
  } catch {
    return 'guest';
  }
};

const settingsKey = (userId) => `cuzzo-app-settings-v1:${userId || getActiveUserId()}`;

const listeners = new Set();

export const subscribeAppSettings = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const loadAppSettings = (userId) => {
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey(userId)) || 'null');
    const legacyTheme = localStorage.getItem('complete-profile-theme');
    return {
      ...DEFAULT_APP_SETTINGS,
      ...(saved && typeof saved === 'object' ? saved : {}),
      theme: saved?.theme === 'light' || saved?.theme === 'dark'
        ? saved.theme
        : legacyTheme === 'light' || legacyTheme === 'dark' ? legacyTheme : DEFAULT_APP_SETTINGS.theme
    };
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
};

export const applyAppSettings = (settings) => {
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.chatWallpaper = settings.wallpaper;
  root.dataset.bubbleColor = settings.bubbleColor;
  root.dataset.chatFontSize = settings.fontSize;
  listeners.forEach((listener) => listener());
};

export const saveAppSettings = (settings, userId) => {
  localStorage.setItem(settingsKey(userId), JSON.stringify(settings));
  applyAppSettings(settings);
};

// The account stores labels such as "Midnight"; the app uses the lowercase values.
const CHAT_FIELDS = { wallpaper: 'chatWallpaper', bubbleColor: 'chatBubbleColor', fontSize: 'chatFontSize' };

export const isChatSetting = (key) => Object.hasOwn(CHAT_FIELDS, key);

export const toAccountChatSetting = (key, value) => ({ [CHAT_FIELDS[key]]: value[0].toUpperCase() + value.slice(1) });

// Takes the account's saved look, except anything the user changed while it was loading.
export const mergeAccountChatSettings = (current, initial, account) => {
  const next = { ...current };
  for (const [key, field] of Object.entries(CHAT_FIELDS)) {
    if (typeof account?.[field] === 'string' && current[key] === initial[key]) next[key] = account[field].toLowerCase();
  }
  return next;
};

export const chatClassName = ({ wallpaper, bubbleColor, fontSize }) => `wallpaper-${wallpaper} bubble-${bubbleColor} font-${fontSize}`;

const loadedUsers = new Set();
const syncedKey = (userId) => `${settingsKey(userId)}:synced`;

export const markAccountSettingsLoaded = (userId, succeeded) => {
  loadedUsers.add(userId);
  if (succeeded) localStorage.setItem(syncedKey(userId), '1');
  listeners.forEach((listener) => listener());
};

// False only while a device that has never synced this account is still loading it.
export const hasAccountSettings = (userId) => loadedUsers.has(userId) || localStorage.getItem(syncedKey(userId)) === '1';
