import { formatLastSeen } from '../utils/presence';
import './PresenceStatus.css';

export default function PresenceStatus({ status, typing = false }) {
  if (!status || status.showOnlineStatus !== true) return null;
  const state = typing ? 'typing' : status.isOnline === true ? 'online' : 'offline';
  return (
    <p className="presence-status">
      <span className={`presence-dot is-${state}`} aria-hidden="true" />
      {typing ? 'typing…' : status.isOnline === true ? 'Online' : formatLastSeen(status.lastSeenAt)}
    </p>
  );
}
