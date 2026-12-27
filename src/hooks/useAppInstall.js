import { useCallback, useEffect, useState } from 'react';

export default function useAppInstall() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => (
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  ));

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const onPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setInstalled(true);
    };
    const onDisplayModeChange = (event) => setInstalled(event.matches || window.navigator.standalone === true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if (displayMode.addEventListener) displayMode.addEventListener('change', onDisplayModeChange);
    else displayMode.addListener(onDisplayModeChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      if (displayMode.removeEventListener) displayMode.removeEventListener('change', onDisplayModeChange);
      else displayMode.removeListener(onDisplayModeChange);
    };
  }, []);

  const requestInstall = useCallback(async () => {
    if (!installPrompt) return 'unavailable';
    setInstallPrompt(null);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      return choice.outcome;
    } catch (error) {
      console.error('Unable to open the install prompt:', error);
      return 'error';
    }
  }, [installPrompt]);

  return { installed, canPrompt: Boolean(installPrompt), requestInstall };
}
