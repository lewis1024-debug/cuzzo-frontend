import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import {
  ALLOWED_MESSAGE_REACTIONS,
  DELETED_MESSAGE_TEXT,
  conversationChannel,
  messageType,
  previewText,
  serializeMessage,
  serializeReactions
} from './chatMessages.js';
import { flagBlockedContent } from './contentSafety.js';
import { deleteViewOnceAsset } from '../utils/viewOnceMedia.js';

export class ChatActionError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const refreshChatPreview = async (message) => {
  const participants = [String(message.sender), String(message.receiver)];
  const latest = await Message.findOne({ room: message.room }).sort({ createdAt: -1 }).lean();
  if (!latest) return;
  await Chat.updateOne(
    { participants: { $all: participants } },
    { $set: { lastMessage: previewText(latest) } }
  );
};

export const editMessage = async ({ io, message, userId, text }) => {
  if (String(message.sender) !== userId) throw new ChatActionError('You can only edit your own messages.', 403);
  if (message.deletedForEveryone) throw new ChatActionError('This message was deleted.', 410);
  if (message.viewOnce || Number.isFinite(message.location?.latitude)) {
    throw new ChatActionError('This message cannot be edited.');
  }
  const nextText = typeof text === 'string' ? text.trim() : '';
  const hasAttachment = Boolean(message.imageUrl || message.document?.name || message.voice?.assetId);
  if (!nextText && !hasAttachment) throw new ChatActionError('A message cannot be empty.');
  if (nextText.length > 5000) throw new ChatActionError('This message is too long.');
  if (nextText === (message.text || '')) return serializeMessage(message);

  const editedAt = new Date();
  await Message.updateOne({ _id: message._id }, {
    $set: {
      text: nextText,
      isEdited: true,
      editedAt,
      type: messageType({ ...message, text: nextText })
    },
    $push: { editHistory: { text: message.text || '', editedAt } }
  });
  await Message.updateMany(
    { room: message.room, 'replyTo.messageId': String(message._id) },
    { $set: { 'replyTo.text': nextText.slice(0, 500) } }
  );
  if (nextText) {
    try { await flagBlockedContent(userId, nextText, 'message', message._id); }
    catch (error) { console.error('Could not flag chat content:', error); }
  }
  await refreshChatPreview(message);
  // Delivery and read state are omitted so an edit cannot reveal a disabled read receipt.
  const { isRead, status, readAt, isDelivered, deliveredAt, ...updated } =
    serializeMessage(await Message.findById(message._id).lean());
  conversationChannel(io, message).emit('message:edited', updated);
  return updated;
};

export const deleteMessage = async ({ io, message, userId, scope }) => {
  if (!['me', 'everyone'].includes(scope)) throw new ChatActionError('Choose who to delete this message for.');
  if (String(message.sender) !== userId) throw new ChatActionError('You can only delete your own messages.', 403);
  const messageId = String(message._id);

  if (scope === 'me') {
    await Message.updateOne({ _id: message._id }, { $addToSet: { deletedFor: userId } });
    io.to(`presence:${userId}`).emit('message:deleted', { messageId, scope, userId });
    return { messageId, scope };
  }

  // The stored content is kept so reported messages can still be moderated; no chat API returns it.
  await Message.updateOne({ _id: message._id }, {
    $set: {
      deletedForEveryone: true,
      deletedAt: new Date(),
      ...(message.viewOnce ? { viewOnceStatus: 'expired', viewOncePreview: '' } : {})
    }
  });
  await Message.updateMany(
    { room: message.room, 'replyTo.messageId': messageId },
    { $set: { 'replyTo.text': DELETED_MESSAGE_TEXT, 'replyTo.type': 'text', 'replyTo.imageUrl': '' } }
  );
  if (message.viewOnce && message.viewOnceAssetId) {
    try { await deleteViewOnceAsset(userId, message.viewOnceAssetId); }
    catch (error) { console.error('Failed to delete view-once image:', error); }
  }
  await refreshChatPreview(message);
  conversationChannel(io, message).emit('message:deleted', { messageId, scope, userId });
  return { messageId, scope };
};

export const toggleReaction = async ({ io, message, userId, emoji }) => {
  if (!ALLOWED_MESSAGE_REACTIONS.has(emoji)) throw new ChatActionError('Invalid reaction.');
  if (message.deletedForEveryone) throw new ChatActionError('This message was deleted.', 410);

  const mine = serializeReactions(message.reactions).find((reaction) => reaction.userId === userId);
  await Message.updateOne({ _id: message._id }, { $pull: { reactions: { userId } } });
  await Message.updateOne({ _id: message._id }, { $pull: { reactions: { user: userId } } });
  if (mine?.emoji !== emoji) {
    await Message.updateOne({ _id: message._id }, { $push: { reactions: { userId, emoji, createdAt: new Date() } } });
  }

  const current = await Message.findById(message._id).select('reactions').lean();
  const payload = { messageId: String(message._id), reactions: serializeReactions(current.reactions) };
  const channel = conversationChannel(io, message);
  channel.emit('message:reaction', payload);
  channel.emit('message-reactions-updated', payload);
  return payload;
};
