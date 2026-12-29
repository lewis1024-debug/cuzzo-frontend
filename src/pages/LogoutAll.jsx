import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../api/userApi';
import { LoadingSpinner } from '../components/FunLoading';
import './Auth.css';

export default function LogoutAll() {
  const { hash } = useLocation();
  const [token] = useState(() => new URLSearchParams(hash.slice(1)).get('token'));
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const logoutAll = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/logout-all', { token });
      setMessage(data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not log out your devices. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <main className="auth-container"><div className="auth-box">
    <h2>Secure your account</h2>
    {message ? <>
      <p role="status">{message}</p>
      <p>Now change your password so nobody can sign back in with it.</p>
    </> : <>
      <p>Log out of Cuzzo on every phone and computer?</p>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="btn-primary" type="button" onClick={logoutAll} disabled={busy || !token}>
        {busy ? <><LoadingSpinner />Logging out...</> : 'Log out of all devices'}
      </button>
      {!token && <p role="alert">This link is invalid.</p>}
    </>}
    <p><Link to="/forgot-password">Change password</Link></p>
    <p><a href="mailto:support@cuzzo.com.ng">Contact support</a></p>
  </div></main>;
}
