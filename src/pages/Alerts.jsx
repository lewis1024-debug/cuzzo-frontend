import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell } from 'lucide-react';
import api from '../api/userApi';
import './Alerts.css';

const destinationFor = (item) => {
  if (item.type === 'match') return '/matches';
  if (item.type === 'message' && item.relatedUserId) return `/chat/${item.relatedUserId}`;
  return null;
};

export default function Alerts() {
  const [notifications, setNotifications] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications);
      setError('');
      if (data.unreadCount > 0) {
        await api.post('/notifications/seen');
        window.dispatchEvent(new Event('alerts-updated'));
      }
    } catch (err) {
      console.error('Could not load alerts:', err);
      setError('Could not load alerts. Please try again.');
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 20000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const open = async (item) => {
    if (!item.isRead) {
      try {
        await api.put(`/notifications/${item._id}/read`);
        setNotifications((current) => current.map((other) => (
          other._id === item._id ? { ...other, isRead: true } : other
        )));
      } catch (err) {
        console.error('Could not mark alert read:', err);
        setError('Could not update this alert. Please try again.');
        return;
      }
    }
    const destination = destinationFor(item);
    if (destination) navigate(destination);
  };

  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/swipe'));

  return (
    <main className="alerts-page">
      <header className="alerts-header">
        <button type="button" className="alerts-back" onClick={goBack} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <h1>Alerts</h1>
      </header>
      {error && <p className="alerts-error" role="alert">{error}</p>}
      {!notifications && !error && <p className="alerts-loading" role="status">Loading alerts…</p>}
      {notifications?.length === 0 && (
        <div className="alerts-empty">
          <Bell size={40} aria-hidden="true" />
          <h2>No alerts yet</h2>
          <p>Matches, messages and notices from Cuzzo show up here.</p>
        </div>
      )}
      <ul className="alerts-list">
        {notifications?.map((item) => (
          <li key={item._id}>
            <button type="button" className={`alert-item ${item.isRead ? '' : 'is-unread'}`} onClick={() => open(item)}>
              <span className="alert-dot" role="img" aria-label={item.isRead ? 'Read' : 'Unread'} />
              <span className="alert-copy">
                <strong>{item.title}</strong>
                <span>{item.message}</span>
                <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('en-GB')}</time>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
