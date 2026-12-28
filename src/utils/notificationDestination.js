const destinations = {
  chats: '/chats',
  matches: '/matches',
  swipe: '/swipe',
  settings: '/settings'
};

export function getNotificationDestination(search) {
  const params = new URLSearchParams(search);
  const rawNext = params.get('next');
  const next = rawNext?.startsWith('/') ? rawNext.slice(1) : rawNext;
  const id = params.get('userId');
  if ((next === 'chat' || next === 'profile') && /^[a-f\d]{24}$/i.test(id || '')) return `/${next}/${id}`;
  if (next === 'discover') return '/discover';
  if (next === 'notifications') return '/settings/notifications';
  return Object.hasOwn(destinations, next) ? destinations[next] : null;
}
