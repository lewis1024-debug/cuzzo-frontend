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

export const incrementUnreadConversation = ({
  conversationId,
  lastMessageText,
  lastMessageTime,
  senderId,
  currentUserId
}) => {
  if (!conversationId || (senderId && currentUserId && String(senderId) === String(currentUserId))) {
    return;
  }

  const state = getChatState();
  const prev = state[conversationId] || {};
  const previousUnreadCount = Number.isFinite(prev.unreadCount) ? prev.unreadCount : 0;

  const nextState = {
    ...state,
    [conversationId]: {
      ...prev,
      lastMessageText: lastMessageText || prev.lastMessageText || '',
      lastMessageTime: lastMessageTime || prev.lastMessageTime || '',
      unreadCount: previousUnreadCount + 1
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

export const clearConversation = (conversationId) => {
  if (!conversationId) {
    return;
  }

  const state = getChatState();
  delete state[conversationId];
  saveChatState(state);

  const seenState = getStorageValue(CHAT_SEEN_KEY, {});
  delete seenState[conversationId];
  saveStorageValue(CHAT_SEEN_KEY, seenState);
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
  const nextState = Object.fromEntries(
    Object.entries(state).map(([conversationId, entry]) => [
      conversationId,
      { ...entry, unreadCount: 0 }
    ])
  );

  chats.forEach((chat) => {
    const conversationId = String(chat?.user?._id || chat?._id || '');
    const lastMessageTime = chat?.lastMessageTime || chat?.updatedAt || chat?.createdAt;

    if (!conversationId) {
      return;
    }

    const prev = state[conversationId] || {};
    const lastMessage = chat?.lastMessage;
    const lastMessageText = typeof lastMessage === 'string'
      ? lastMessage
      : lastMessage?.text || prev.lastMessageText || '';
    const unreadCount = Number.isFinite(chat?.unreadCount)
      ? Math.max(0, chat.unreadCount)
      : 0;
    const isActiveConversation = String(conversationId) === String(activeConversationId || '');

    const nextEntry = {
      ...prev,
      lastMessageText: lastMessageText || prev.lastMessageText || '',
      lastMessageTime: lastMessageTime || prev.lastMessageTime || '',
      unreadCount: isActiveConversation ? 0 : unreadCount
    };

    nextState[conversationId] = nextEntry;
  });

  if (JSON.stringify(state) !== JSON.stringify(nextState)) {
    saveChatState(nextState);
    notifyChatStateChanged();
  }
};

export const getUnreadMessagesCount = () => {
  const state = getChatState();
  return Object.values(state).reduce((sum, entry) => (
    sum + (Number.isFinite(entry?.unreadCount) ? Math.max(0, entry.unreadCount) : 0)
  ), 0);
};
