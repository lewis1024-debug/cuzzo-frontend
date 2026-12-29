import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api/userApi';
import './Auth.css';

export default function Unsubscribe() {
  const { search } = useLocation();
  const [token] = useState(() => new URLSearchParams(search).get('token'));
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const unsubscribe = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/email-preferences/unsubscribe', { token });
      setMessage(data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not unsubscribe. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <main className="auth-container"><div className="auth-box">
    <h1>Notification emails</h1>
    {message ? <p role="status">{message}</p> : <>
      <p>Turn off all Cuzzo notification emails?</p>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="btn-primary" type="button" onClick={unsubscribe} disabled={busy || !token}>
        {busy ? 'Unsubscribing…' : 'Unsubscribe'}
      </button>
      {!token && <p role="alert">This unsubscribe link is invalid.</p>}
    </>}
    <p><Link to="/settings/notifications">Manage preferences</Link></p>
  </div></main>;
}
