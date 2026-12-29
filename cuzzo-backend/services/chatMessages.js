export const ALLOWED_MESSAGE_REACTIONS = new Set(['❤️', '😂', '😮', '😢', '😡', '👍', '🔥']);
export const DELETED_MESSAGE_TEXT = 'This message was deleted';

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const emojiGrapheme = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3/u;

const id = (value) => (value ? String(value._id || value) : '');

export const isEmojiOnly = (text) => {
  const graphemes = [...segmenter.segment(String(text || '').trim())]
    .map(({ segment }) => segment)
    .filter((segment) => segment.trim());
  return graphemes.length >= 1 && graphemes.length <= 3 && graphemes.every((item) => emojiGrapheme.test(item));
};

export const messageType = (message) => {
  if (message.voice?.assetId) return 'voice';
  if (message.document?.name) return 'document';
  if (message.imageUrl || message.viewOnce) return 'image';
  return isEmojiOnly(message.text) ? 'emoji' : 'text';
};

export const previewText = (message) => {
  if (message.deletedForEveryone) return DELETED_MESSAGE_TEXT;
  if (message.text) return message.text;
  if (message.viewOnce) return '📷 View once photo';
  if (message.imageUrl) return '📷 Photo';
  if (message.voice?.assetId) return '🎤 Voice message';
  if (message.document?.name) return `📄 ${message.document.name}`;
  if (Number.isFinite(message.location?.latitude)) return '📍 Location shared';
  return '';
};

export const serializeReactions = (reactions) => (reactions || []).map((reaction) => ({
  userId: id(reaction.userId || reaction.user),
  emoji: reaction.emoji,
  ...(reaction.createdAt ? { createdAt: reaction.createdAt } : {})
}));

export const buildReplyTo = (original, senderName) => {
  const type = messageType(original);
  return {
    messageId: id(original),
    senderId: id(original.sender),
    senderName: String(senderName || '').slice(0, 100),
    text: String(original.text || (Number.isFinite(original.location?.latitude) ? '📍 Location' : '')).slice(0, 500),
    type: type === 'emoji' ? 'text' : type,
    imageUrl: original.viewOnce ? '' : original.imageUrl || ''
  };
};

export const serializeMessage = (source, { viewerId = '', hideRead = false } = {}) => {
  const message = source.toObject ? source.toObject() : source;
  const senderId = id(message.sender);
  const receiverId = id(message.receiver);
  const isRead = Boolean(message.isRead) && !(hideRead && senderId === String(viewerId));
  const isDelivered = Boolean(message.isDelivered || message.isRead);
  const base = {
    _id: id(message),
    room: message.room,
    sender: senderId,
    receiver: receiverId,
    senderId,
    receiverId,
    createdAt: message.createdAt,
    isDelivered,
    isRead,
    status: isRead ? 'read' : isDelivered ? 'delivered' : 'sent',
    deliveredAt: message.deliveredAt || null,
    readAt: isRead ? message.readAt || null : null,
    deletedForEveryone: Boolean(message.deletedForEveryone)
  };
  if (message.deletedForEveryone) {
    return {
      ...base,
      type: 'text',
      text: '',
      imageUrl: '',
      replyTo: null,
      reactions: [],
      isEdited: false,
      deletedAt: message.deletedAt || null
    };
  }
  const { document, replyTo, voice } = message;
  return {
    ...base,
    type: messageType(message),
    text: message.text || '',
    imageUrl: message.imageUrl || '',
    imageSize: message.imageSize || 0,
    ...(message.viewOnce ? {
      viewOnce: true,
      viewOnceStatus: message.viewOnceStatus,
      viewOncePreview: message.viewOncePreview || '',
      viewOnceExpiresAt: message.viewOnceExpiresAt,
      viewOnceViewedAt: message.viewOnceViewedAt
    } : {}),
    ...(Number.isFinite(message.location?.latitude) ? { location: message.location } : {}),
    ...(document?.name ? {
      document: { assetId: id(document.assetId) || undefined, name: document.name, size: document.size, mimeType: document.mimeType }
    } : {}),
    ...(voice?.assetId ? {
      voice: { duration: voice.duration || 0, waveform: [...(voice.waveform || [])], size: voice.size, mimeType: voice.mimeType }
    } : {}),
    replyTo: replyTo?.messageId || replyTo?.text ? {
      messageId: replyTo.messageId || '',
      senderId: replyTo.senderId || '',
      senderName: replyTo.senderName || '',
      text: replyTo.text || '',
      type: replyTo.type || 'text',
      imageUrl: replyTo.imageUrl || ''
    } : null,
    reactions: serializeReactions(message.reactions),
    isForwarded: Boolean(message.isForwarded),
    isEdited: Boolean(message.isEdited),
    editedAt: message.editedAt || null
  };
};

// Socket.IO delivers once per socket even when it belongs to several of these rooms.
export const conversationChannel = (io, message) => io
  .to(message.room)
  .to(`presence:${id(message.sender)}`)
  .to(`presence:${id(message.receiver)}`);
