import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { PRIVACY_STORAGE_KEY, readPrivacyPreferences, savePrivacyPreferences } from '../utils/privacyPreferences';

const PrivacyContext = createContext(null);

export const usePrivacy = () => useContext(PrivacyContext);

export function PrivacyProvider({ children }) {
  const [initial] = useState(() => {
    try {
      return { preferences: readPrivacyPreferences(localStorage), error: '' };
    } catch {
      return { preferences: null, error: 'Your browser storage is unavailable. Privacy choices cannot be saved.' };
    }
  });
  const [preferences, setPreferences] = useState(initial.preferences);
  const [error, setError] = useState(initial.error);
  const [open, setOpen] = useState(false);

  const save = useCallback((externalMedia) => {
    try {
      setPreferences(savePrivacyPreferences(localStorage, externalMedia));
      setError('');
      setOpen(false);
    } catch {
      setError('Your browser storage is unavailable. Privacy choices could not be saved.');
    }
  }, []);

  useEffect(() => {
    const sync = (event) => {
      if (event.key !== PRIVACY_STORAGE_KEY && event.key !== null) return;
      try {
        setPreferences(readPrivacyPreferences(localStorage));
      } catch {
        setError('Your browser storage is unavailable. Privacy choices cannot be read.');
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  return (
    <PrivacyContext.Provider value={{ preferences, error, open, openPreferences: () => setOpen(true), closePreferences: () => setOpen(false), save }}>
      {children}
    </PrivacyContext.Provider>
  );
}
