import { memo } from 'react';
import { Ban, Download, Eye, FileText, Forward, Heart, MapPin, Reply } from 'lucide-react';
import { parseChatText } from '../../utils/parseChatText';
import { DELETED_TEXT, formatTime, groupReactions, isEmojiOnly } from '../../utils/chatMessages';
import { useBubbleGestures } from './useBubbleGestures';
import VoiceNote from './VoiceNote';
import { formatFileSize } from './formatFileSize';

const highlight = (value, query) => {
  if (!query) return value;
  const lower = value.toLowerCase();
  const needle = query.toLowerCase();
  const parts = [];
  let cursor = 0;
  for (let index = lower.indexOf(needle); index !== -1; index = lower.indexOf(needle, cursor)) {
    parts.push(value.slice(cursor, index), <mark key={index}>{value.slice(index, index + needle.length)}</mark>);
    cursor = index + needle.length;
  }
  parts.push(value.slice(cursor));
  return parts;
};

const ticks = {
  sent: { symbol: '✓', label: 'Sent' },
  delivered: { symbol: '✓✓', label: 'Delivered' },
  read: { symbol: '✓✓', label: 'Read' }
};

const quoteLabels = { image: 'Photo', document: 'Document', voice: 'Voice' };

function MessageBubble({ message, mine, myId, otherName, highlighted, searchQuery, openingViewOnce, actions }) {
  const { deletedForEveryone: deleted, replyTo } = message;
  const { offset, handlers } = useBubbleGestures({
    onSwipeRight: () => { if (!deleted) actions.reply(message); },
    onSwipeLeft: () => { if (!deleted) actions.react(message, '❤️'); },
    onMenu: () => actions.menu(message)
  });
  const bigEmoji = !deleted && !replyTo && !message.imageUrl && !message.viewOnce && !message.document &&
    !message.voice && !message.location && !message.isForwarded && isEmojiOnly(message.text);
  const reactions = groupReactions(message.reactions, myId);
  const tick = ticks[message.isRead ? 'read' : message.isDelivered ? 'delivered' : 'sent'];
  const quoteType = replyTo ? quoteLabels[replyTo.type] : '';

  return (
    <div className={`message-row ${mine ? 'me' : 'them'}`} data-message-id={message._id}>
      {offset !== 0 && (
        <span
          className={`swipe-hint ${offset > 0 ? 'reply' : 'heart'}`}
          style={{ opacity: Math.min(1, Math.abs(offset) / 60) }}
          aria-hidden="true"
        >
          {offset > 0 ? <Reply size={18} /> : <Heart size={18} />}
        </span>
      )}
      <div
        className={`message-bubble ${mine ? 'me' : 'them'}${bigEmoji ? ' is-emoji' : ''}${highlighted ? ' is-highlighted' : ''}${deleted ? ' is-deleted' : ''}`}
        style={offset ? { transform: `translateX(${offset}px)`, transition: 'none' } : undefined}
        {...handlers}
      >
        {message.isForwarded && !deleted && (
          <span className="forwarded-label"><Forward size={12} aria-hidden="true" /> Forwarded</span>
        )}
        {replyTo && !deleted && (
          <button
            type="button"
            className="quote-box"
            onClick={() => actions.jump(replyTo.messageId)}
            aria-label={`Jump to message from ${replyTo.senderName || 'user'}`}
          >
            <span className="quote-content">
              <strong>{replyTo.senderId === myId ? 'You' : replyTo.senderName || otherName}</strong>
              <span className="quote-text">
                {quoteType && <em>{quoteType}{replyTo.text ? ': ' : ''}</em>}
                {replyTo.text || (quoteType ? '' : 'Message')}
              </span>
            </span>
            {replyTo.imageUrl && <img src={replyTo.imageUrl} alt="" />}
          </button>
        )}
        {deleted && (
          <p className="deleted-text"><Ban size={14} aria-hidden="true" /> {DELETED_TEXT}</p>
        )}
        {message.viewOnce && !deleted && (
          <div className="view-once-message">
            {message.viewOnceStatus === 'available' ? (
              <div className="view-once-card">
                {message.viewOncePreview && (
                  <img className="view-once-blurred-image" src={message.viewOncePreview} alt="" />
                )}
                <span className="view-once-badge" aria-label="View Once">1</span>
                {mine ? (
                  <span className="view-once-overlay">View Once</span>
                ) : (
                  <button
                    type="button"
                    className="view-once-overlay"
                    onClick={() => actions.openViewOnce(message)}
                    disabled={openingViewOnce}
                    aria-label="Tap to view photo once"
                  >
                    <Eye size={16} aria-hidden="true" />
                    {openingViewOnce ? 'Opening…' : 'Tap to view'}
                  </button>
                )}
              </div>
            ) : (
              <div className="view-once-expired">
                <span className="view-once-badge" aria-hidden="true">1</span>
                {message.viewOnceStatus === 'viewed' ? 'Photo viewed' : 'Photo expired'}
              </div>
            )}
          </div>
        )}
        {message.imageUrl && !message.viewOnce && (
          <button type="button" className="image-button" onClick={() => actions.openImage(message)} aria-label="Open photo">
            <img className="chat-sent-image" src={message.imageUrl} alt="Shared in chat" />
          </button>
        )}
        {message.voice && <VoiceNote messageId={message._id} voice={message.voice} onError={actions.error} />}
        {message.document && (
          <div className="chat-document-card">
            <div className="chat-document-info">
              <FileText size={22} aria-hidden="true" />
              <div>
                <strong>{highlight(message.document.name, searchQuery)}</strong>
                <span>{formatFileSize(message.document.size)}</span>
              </div>
            </div>
            <div className="chat-document-actions">
              <button type="button" onClick={() => actions.previewDocument(message)}>
                <Eye size={14} aria-hidden="true" />
                Preview
              </button>
              <button type="button" onClick={() => actions.downloadDocument(message)}>
                <Download size={14} aria-hidden="true" />
                Download
              </button>
            </div>
          </div>
        )}
        {Number.isFinite(message.location?.latitude) && Number.isFinite(message.location?.longitude) && (
          <div className="chat-location-card">
            <p><MapPin size={16} aria-hidden="true" /> Location shared</p>
            <a
              href={`https://www.google.com/maps?q=${message.location.latitude},${message.location.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              Open map
            </a>
          </div>
        )}
        <div className="message-foot">
          {message.text && !deleted && (
            <p className="message-text">
              {parseChatText(message.text).map((segment, index) => (
                segment.type === 'link'
                  ? (
                    <a key={index} className="chat-message-link" href={segment.value} target="_blank" rel="noopener noreferrer">
                      {segment.value}
                    </a>
                  )
                  : <span key={index}>{highlight(segment.value, searchQuery)}</span>
              ))}
            </p>
          )}
          <span className="time">
            {message.isEdited && !deleted && <span>Edited {formatTime(message.editedAt)} ·</span>}
            <span>{formatTime(message.createdAt)}</span>
            {mine && !deleted && (
              <span className={`message-delivery-status ${tick.label.toLowerCase()}`} role="img" aria-label={tick.label} title={tick.label}>
                {tick.symbol}
              </span>
            )}
          </span>
        </div>
      </div>
      {reactions.length > 0 && !deleted && (
        <button type="button" className="reaction-row" onClick={() => actions.showReactions(message)} aria-label="See who reacted">
          {reactions.map((reaction) => (
            <span key={reaction.emoji} className={reaction.mine ? 'is-mine' : ''}>
              {reaction.emoji}{reaction.count > 1 && <small>{reaction.count}</small>}
            </span>
          ))}
        </button>
      )}
    </div>
  );
}

export default memo(MessageBubble);
