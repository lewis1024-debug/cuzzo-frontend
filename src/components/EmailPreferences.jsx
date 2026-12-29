import { useEffect, useState } from 'react';
import { toast, ToastContainer } from 'react-toastify';
import api from '../api/userApi';
import 'react-toastify/dist/ReactToastify.css';

const controls = [
  ['newMessage', 'New messages', 'A heads-up when someone sends you a message.'],
  ['vibeMatch', 'Vibe matches', 'Find out when you match with someone.'],
  ['profileView', 'Profile views', 'A summary when people view your profile.'],
  ['newJoiner', 'New people near me', 'A daily update about new people nearby.']
];

export default function EmailPreferences() {
  const [preferences, setPreferences] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/email-preferences').then(({ data }) => {
      if (active) setPreferences(data);
    }).catch((err) => {
      if (active) setError(err.response?.data?.message || 'Could not load email preferences.');
    });
    return () => { active = false; };
  }, []);

  const update = async (key, value) => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.put('/email-preferences', { [key]: value });
      setPreferences(data);
      toast.success('Email preferences saved');
    } catch (err) {
      const message = err.response?.data?.message || 'Could not save email preferences.';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-subsection" id="email-preferences">
      <h3>Email notifications</h3>
      <p>Choose which updates land in your inbox.</p>
      {error && <p role="alert">{error}</p>}
      {!preferences && !error && <p>Loading email preferences…</p>}
      {preferences && controls.map(([key, title, description]) => (
        <div className="settings-row" key={key}>
          <div className="settings-row-copy"><strong>{title}</strong><span>{description}</span></div>
          <button type="button" className={`settings-toggle ${preferences[key] ? 'is-on' : ''}`}
            role="switch" aria-label={title} aria-checked={preferences[key]} disabled={busy}
            onClick={() => update(key, !preferences[key])}><span /></button>
        </div>
      ))}
      <ToastContainer position="bottom-center" autoClose={3000} />
    </div>
  );
}
