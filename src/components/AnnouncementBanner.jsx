import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import userApi from '../api/userApi';
import { useAuth } from '../context/AuthContext';
import './AnnouncementBanner.css';

export default function AnnouncementBanner({ hidden }) {
  const { token } = useAuth();
  // Dismissing clears this until the next sign-in or page load.
  const [announcement, setAnnouncement] = useState(null);
  const banner = useRef(null);
  const visible = !hidden && Boolean(announcement);

  useEffect(() => {
    setAnnouncement(null);
    if (!token) return undefined;
    let active = true;
    userApi.get('/settings/announcement').then(({ data }) => {
      if (active && data?.announcementEnabled && data.announcementText?.trim()) setAnnouncement(data);
    }).catch((error) => console.error('Could not load the announcement:', error));
    return () => { active = false; };
  }, [token]);

  // Full-height screens (chat, discover) subtract this so their controls stay above the nav.
  useLayoutEffect(() => {
    if (!visible) return undefined;
    const node = banner.current;
    const { style } = document.documentElement;
    const observer = new ResizeObserver(() => style.setProperty('--announcement-height', `${node.offsetHeight}px`));
    observer.observe(node);
    return () => {
      observer.disconnect();
      style.removeProperty('--announcement-height');
    };
  }, [visible]);

  if (!visible) return null;
  return (
    <div ref={banner} className={`announcement-banner ${announcement.announcementType}`} role="status">
      <p>{announcement.announcementText}</p>
      <button type="button" onClick={() => setAnnouncement(null)} aria-label="Dismiss announcement">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
