export function getInstallInstructions({ userAgent = '', platform = '', maxTouchPoints = 0 }) {
  if (/iPad|iPhone|iPod/i.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)) {
    return 'In Safari, tap Share, then choose Add to Home Screen.';
  }
  if (/Android/i.test(userAgent)) {
    return 'Open your browser menu and choose Install app or Add to Home screen.';
  }
  if (/Mac/i.test(platform) || /Macintosh/i.test(userAgent)) {
    return 'In Safari, choose File > Add to Dock, or use your browser’s Install option.';
  }
  return 'Use the install icon in your browser’s address bar, or open its menu and choose Install app.';
}
