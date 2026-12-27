const destinations = {
  chats: '/chats',
  matches: '/matches',
  swipe: '/swipe',
  settings: '/settings'
};

export function getNotificationDestination(search) {
  const params = new URLSearchParams(search);
  const next = params.get('next');
  const id = params.get('userId');
  if ((next === 'chat' || next === 'profile') && /^[a-f\d]{24}$/i.test(id || '')) return `/${next}/${id}`;
  if (next === 'discover') return '/discover';
  if (next === 'notifications') return '/settings/notifications';
  return Object.hasOwn(destinations, next) ? destinations[next] : null;
}
