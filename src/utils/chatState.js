const CHAT_STATE_KEY = 'cuzzo-chat-state-v1';
const CHAT_SEEN_KEY = 'cuzzo-chat-seen-v1';

const notifyChatStateChanged = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('chat-state-updated'));
  }
};

const getStorageValue = (key, fallback) => {
  if (typeof window === 'undefined') {
    return fallback;
  }

  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
};

const saveStorageValue = (key, value) => {
  if (typeof window === 'undefined') {
    return;
  }

  localStorage.setItem(key, JSON.stringify(value));
};

export const getChatState = () => getStorageValue(CHAT_STATE_KEY, {});

export const saveChatState = (state) => {
  saveStorageValue(CHAT_STATE_KEY, state);
};

export const getConversationMeta = (conversationId) => {
  if (!conversationId) {
    return { unreadCount: 0, lastMessageText: '', lastMessageTime: '' };
  }

  return getChatState()[conversationId] || { unreadCount: 0, lastMessageText: '', lastMessageTime: '' };
};

export const setConversationPreview = ({ conversationId, lastMessageText, lastMessageTime, unreadCount = 0 }) => {
  if (!conversationId) {
    return;
  }

  const state = getChatState();
  const nextState = {
    ...state,
    [conversationId]: {
      ...(state[conversationId] || {}),
      lastMessageText: lastMessageText || '',
      lastMessageTime: lastMessageTime || '',
      unreadCount: typeof unreadCount === 'number' ? unreadCount : 0
    }
  };

  saveChatState(nextState);
  notifyChatStateChanged();
};

export const incrementUnreadConversation = ({ conversationId, lastMessageText, lastMessageTime }) => {
  if (!conversationId) {
    return;
  }

  const state = getChatState();
  const prev = state[conversationId] || {};
  const lastSeenAt = getConversationLastSeen(conversationId);
  const lastSeenTimestamp = new Date(lastSeenAt).getTime();
  const lastMessageTimestamp = lastMessageTime ? new Date(lastMessageTime).getTime() : Date.now();
  const shouldBeUnread = lastMessageTimestamp > lastSeenTimestamp;

  const nextState = {
    ...state,
    [conversationId]: {
      ...prev,
      lastMessageText: lastMessageText || prev.lastMessageText || '',
      lastMessageTime: lastMessageTime || prev.lastMessageTime || '',
      unreadCount: shouldBeUnread ? 1 : 0
    }
  };

  saveChatState(nextState);
  notifyChatStateChanged();
};

export const markConversationRead = (conversationId, timestamp = Date.now()) => {
  if (!conversationId) {
    return;
  }

  const state = getChatState();
  const prev = state[conversationId] || {};
  const nextState = {
    ...state,
    [conversationId]: {
      ...prev,
      unreadCount: 0,
      lastSeenAt: timestamp
    }
  };

  saveChatState(nextState);
  saveStorageValue(CHAT_SEEN_KEY, {
    ...(getStorageValue(CHAT_SEEN_KEY, {})),
    [conversationId]: timestamp
  });
  notifyChatStateChanged();
};

export const setConversationLastSeen = (conversationId, timestamp = Date.now()) => {
  if (!conversationId) {
    return;
  }

  const seenState = getStorageValue(CHAT_SEEN_KEY, {});
  saveStorageValue(CHAT_SEEN_KEY, {
    ...seenState,
    [conversationId]: timestamp
  });
};

export const getConversationLastSeen = (conversationId) => {
  if (!conversationId) {
    return Date.now();
  }

  return getStorageValue(CHAT_SEEN_KEY, {})[conversationId] || Date.now();
};

export const syncUnreadStateFromChats = (chats, activeConversationId = null) => {
  if (!Array.isArray(chats)) {
    return;
  }

  const state = getChatState();
  const seenState = getStorageValue(CHAT_SEEN_KEY, {});
  const nextState = { ...state };
  let changed = false;

  chats.forEach((chat) => {
    const conversationId = chat?.user?._id || chat?._id;
    const lastMessageTime = chat?.lastMessageTime || chat?.updatedAt || chat?.createdAt;

    if (!conversationId || !lastMessageTime) {
      return;
    }

    const lastSeenAt = seenState[conversationId] || Date.now();
    const prev = state[conversationId] || {};
    const lastMessageTimestamp = new Date(lastMessageTime).getTime();
    const lastSeenTimestamp = new Date(lastSeenAt).getTime();
    const isActiveConversation = conversationId === activeConversationId;
    const shouldShowUnread = lastMessageTimestamp > lastSeenTimestamp && !isActiveConversation;

    const nextEntry = {
      ...prev,
      lastMessageText: chat?.lastMessage || prev.lastMessageText || '',
      lastMessageTime: lastMessageTime || prev.lastMessageTime || '',
      unreadCount: shouldShowUnread ? Math.max(prev.unreadCount || 0, 1) : 0
    };

    if (JSON.stringify(nextState[conversationId]) !== JSON.stringify(nextEntry)) {
      nextState[conversationId] = nextEntry;
      changed = true;
    }
  });

  if (changed) {
    saveChatState(nextState);
    notifyChatStateChanged();
  }
};

export const getUnreadMessagesCount = () => {
  const state = getChatState();
  return Object.values(state).reduce((sum, entry) => sum + (entry?.unreadCount || 0), 0);
};
