export const getAvatarUrl = (name = 'User', background = '#FF5A5F', color = '#ffffff') => {
  const safeName = String(name || 'User')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase() || 'U';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
      <rect width="240" height="240" rx="36" fill="${background}" />
      <circle cx="120" cy="92" r="42" fill="rgba(255,255,255,0.22)" />
      <path d="M58 200c10-34 38-56 62-56s52 22 62 56" fill="rgba(255,255,255,0.22)" />
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Arial, sans-serif" font-size="88" font-weight="700" fill="${color}">${safeName}</text>
    </svg>`;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

export const getProfileImage = (profilePic, name) => profilePic || getAvatarUrl(name);

export const getOptionalProfileImage = (profilePic, name, placeholderId, allowExternalMedia) =>
  profilePic || (allowExternalMedia
    ? `https://i.pravatar.cc/400?u=${encodeURIComponent(placeholderId)}`
    : getAvatarUrl(name));
