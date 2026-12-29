export const QUICK_REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'];
export const DELETED_TEXT = 'This message was deleted';

const emojiGrapheme = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3/u;

export const isEmojiOnly = (text) => {
  const value = String(text || '').trim();
  if (!value) return false;
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter
    ? new Intl.Segmenter('en', { granularity: 'grapheme' })
    : null;
  const graphemes = (segmenter ? [...segmenter.segment(value)].map((item) => item.segment) : Array.from(value))
    .filter((item) => item.trim());
  return graphemes.length <= 3 && graphemes.every((item) => emojiGrapheme.test(item));
};

// Accepts both current server payloads and messages cached or saved before reply/edit/delete existed.
export const normalizeMessage = (message) => ({
  ...message,
  senderId: String(message.senderId || message.sender || ''),
  receiverId: String(message.receiverId || message.receiver || ''),
  text: message.text || message.message || '',
  imageUrl: message.imageUrl || '',
  imageSize: message.imageSize || 0,
  isDelivered: message.isDelivered ?? true,
  isRead: Boolean(message.isRead),
  replyTo: message.replyTo?.messageId || message.replyTo?.text ? message.replyTo : null,
  reactions: (message.reactions || []).map((reaction) => ({
    ...reaction,
    userId: String(reaction.userId || reaction.user?._id || reaction.user || '')
  })),
  isEdited: Boolean(message.isEdited),
  deletedForEveryone: Boolean(message.deletedForEveryone),
  location: message.location || null,
  document: message.document?.name ? message.document : null,
  voice: message.voice || null
});

export const attachmentLabel = (message) => {
  if (!message) return '';
  const type = message.type;
  if (message.voice || type === 'voice') return 'Voice';
  if (message.document || type === 'document') return 'Document';
  if (message.imageUrl || message.viewOnce || type === 'image') return 'Photo';
  if (Number.isFinite(message.location?.latitude)) return 'Location';
  return '';
};

export const messageSummary = (message) => {
  if (!message) return '';
  if (message.deletedForEveryone) return DELETED_TEXT;
  return message.text || attachmentLabel(message) || 'Message';
};

export const applyDeletion = (messages, messageId, scope) => (
  scope === 'me'
    ? messages.filter((message) => message._id !== messageId)
    : messages.map((message) => {
        if (message._id === messageId) {
          return normalizeMessage({
            _id: message._id,
            senderId: message.senderId,
            receiverId: message.receiverId,
            createdAt: message.createdAt,
            isDelivered: message.isDelivered,
            isRead: message.isRead,
            deletedForEveryone: true
          });
        }
        return message.replyTo?.messageId === messageId
          ? { ...message, replyTo: { ...message.replyTo, text: DELETED_TEXT, type: 'text', imageUrl: '' } }
          : message;
      })
);

// Delivery and read state are left alone: an edit must not change anyone's ticks.
export const applyEdit = (messages, edited) => messages.map((message) => {
  if (message._id === edited._id) {
    return { ...message, text: edited.text, type: edited.type, isEdited: true, editedAt: edited.editedAt };
  }
  return message.replyTo?.messageId === edited._id
    ? { ...message, replyTo: { ...message.replyTo, text: edited.text } }
    : message;
});

export const groupReactions = (reactions, myId) => {
  const groups = new Map();
  (reactions || []).forEach(({ emoji, userId }) => {
    const group = groups.get(emoji) || { emoji, count: 0, mine: false };
    group.count += 1;
    group.mine ||= userId === myId;
    groups.set(emoji, group);
  });
  return [...groups.values()];
};

export const formatTime = (value) => (
  value ? new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''
);

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export const dayLabel = (value, now = new Date()) => {
  if (!value) return '';
  const date = new Date(value);
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const insertAtCursor = (value, insert, start = value.length, end = start) => ({
  value: value.slice(0, start) + insert + value.slice(end),
  cursor: start + insert.length
});

export const formatDuration = (seconds) => {
  const total = Math.max(0, Math.round(seconds || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export const buildWaveform = (samples, bars = 40) => {
  if (!samples.length) return [];
  const count = Math.min(bars, samples.length);
  const peak = Math.max(...samples, 0.01);
  return Array.from({ length: count }, (_, index) => {
    const slice = samples.slice(
      Math.floor((index * samples.length) / count),
      Math.floor(((index + 1) * samples.length) / count)
    );
    return Math.round((Math.max(...slice) / peak) * 100);
  });
};
