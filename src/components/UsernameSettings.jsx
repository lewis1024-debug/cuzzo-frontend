import { useCallback, useEffect, useState } from 'react';
import api from '../api/userApi';
import { useAuth } from '../context/AuthContext';
import useUsernameAvailability, { normalizeUsername, USERNAME_HINT } from '../hooks/useUsernameAvailability';

export default function UsernameSettings() {
  const { user, updateUser } = useAuth();
  const [account, setAccount] = useState(null);
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const availability = useUsernameAvailability(username);

  const loadAccount = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/usernames/me');
      setAccount(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load username details.');
    }
  }, []);

  useEffect(() => { loadAccount(); }, [loadAccount]);

  const save = async (event) => {
    event.preventDefault();
    if (availability.status !== 'available' || saving) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const { data } = await api.patch('/usernames/me', { username: normalizeUsername(username) });
      setAccount(data);
      setUsername('');
      updateUser({ ...user, _id: user?._id || user?.id, username: data.username, usernameChangedAt: data.usernameChangedAt });
      setNotice('Username saved.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save your username.');
      if (err.response?.data?.nextChangeAt) setAccount((current) => ({ ...current, nextChangeAt: err.response.data.nextChangeAt }));
      if (err.response?.status === 409) availability.retry();
    } finally {
      setSaving(false);
    }
  };

  const cooldown = account?.nextChangeAt && new Date(account.nextChangeAt) > new Date();
  return (
    <div className="settings-username">
      <strong>Username</strong>
      {account ? (
        <>
          <p>{account.username ? `@${account.username}` : 'Choose your first username now.'}</p>
          <p>{cooldown ? `You can change your username after ${new Date(account.nextChangeAt).toLocaleString()}.` : 'Usernames can be changed once every three months.'}</p>
          <form onSubmit={save}>
            <label htmlFor="settings-username">{account.username ? 'New username' : 'Choose username'}</label>
            <div className="settings-username-input">
              <input id="settings-username" value={username} onChange={(event) => { setUsername(event.target.value); setNotice(''); availability.retry(); }} maxLength={20} autoComplete="off" aria-describedby="settings-username-status" />
              <button type="submit" disabled={saving || cooldown || availability.status !== 'available'}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
            <p id="settings-username-status" aria-live="polite">
              {availability.status === 'available' ? '✓ Username available' :
                availability.status === 'taken' ? 'Username already taken.' :
                availability.status === 'checking' ? 'Checking availability…' :
                availability.status === 'error' ? availability.message : USERNAME_HINT}
            </p>
            {availability.status === 'error' && <button type="button" onClick={availability.retry}>Retry username check</button>}
          </form>
        </>
      ) : !error ? <p>Loading username…</p> : <button type="button" onClick={loadAccount}>Retry</button>}
      {error && <p className="settings-username-error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
