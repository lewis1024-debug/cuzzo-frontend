export function formatLastSeen(lastSeenAt, now = new Date()) {
  const seen = lastSeenAt ? new Date(lastSeenAt) : null;
  if (!seen || Number.isNaN(seen.getTime())) return 'Offline';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (seen.toDateString() === now.toDateString()) {
    return `Last seen: Today ${seen.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  }
  if (seen.toDateString() === yesterday.toDateString()) return 'Last seen: Yesterday';
  return `Last seen: ${seen.toLocaleDateString('en-GB')}`;
}
