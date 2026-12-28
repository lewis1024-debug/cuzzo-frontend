import { useCallback, useEffect, useState } from 'react';
import { FaBell } from 'react-icons/fa';
import api from '../api';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications);
      setUnread(data.unreadCount);
      setError('');
    } catch (err) {
      console.error('Could not load notifications:', err);
      setError('Could not load notifications. Please try again.');
    }
  }, []);
  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 20000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  const markRead = async (item) => {
    if (item.isRead) return;
    try { await api.put(`/notifications/${item._id}/read`); await refresh(); }
    catch (err) { console.error('Could not mark notification read:', err); setError('Could not update notification. Please try again.'); }
  };
  return <div className="notification-nav">
    <button type="button" className={`nav-item ${open ? 'active' : ''}`} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} aria-expanded={open} onClick={() => { setOpen(!open); if (!open) refresh(); }}>
      <span className="nav-icon-wrapper"><FaBell className="nav-icon" />{unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}</span><span className="nav-label">Alerts</span>
    </button>
    {open && <section className="notification-popover" aria-label="Notifications"><h2>Notifications</h2>
      {error && <p role="alert">{error}</p>}
      {!notifications.length && !error && <p>No notifications yet.</p>}
      {notifications.map((item) => <button type="button" className={`notification-item ${item.isRead ? '' : 'unread'}`} key={item._id} onClick={() => markRead(item)}>
        <strong>{item.title}</strong><span>{item.message}</span><small>{new Date(item.createdAt).toLocaleString()}{!item.isRead ? ' · New' : ''}</small>
      </button>)}
    </section>}
  </div>;
}
