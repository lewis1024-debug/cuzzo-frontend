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
};

export const saveAppSettings = (settings, userId) => {
  localStorage.setItem(settingsKey(userId), JSON.stringify(settings));
  applyAppSettings(settings);
};
