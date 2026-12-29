import { useEffect, useRef, useState } from 'react';
import { Copy, CornerUpRight, Info, Pencil, Reply, Smile, Trash2, X } from 'lucide-react';
import { QUICK_REACTIONS, formatTime, messageSummary } from '../../utils/chatMessages';

const fullTime = (value) => (value ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export function Sheet({ title, onClose, children }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const pressed = useRef(false);
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="chat-sheet-layer"
      onPointerDownCapture={() => { pressed.current = true; }}
      // Lifting the finger after the long press that opened the sheet must not click anything in it.
      onClickCapture={(event) => {
        if (pressed.current || event.detail === 0) return;
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={onClose}
    >
      <section className="chat-sheet" role="dialog" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <header>
          <h3>{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close"><X size={18} aria-hidden="true" /></button>
        </header>
        {children}
      </section>
    </div>
  );
}

export function MessageMenu({ message, mine, myId, onClose, onAction, onReact }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const deleted = message.deletedForEveryone;
  const myReaction = message.reactions.find((reaction) => reaction.userId === myId)?.emoji;
  const editable = mine && !deleted && !message.viewOnce && !message.location;
  const hasAttachment = Boolean(message.imageUrl || message.document || message.voice);
  const forwardable = !deleted && !message.viewOnce;
  const items = [
    !deleted && { id: 'reply', label: 'Reply', Icon: Reply },
    !deleted && { id: 'react', label: 'React', Icon: Smile },
    editable && { id: 'edit', label: hasAttachment ? 'Edit caption' : 'Edit', Icon: Pencil },
    !deleted && message.text && { id: 'copy', label: 'Copy', Icon: Copy },
    forwardable && { id: 'forward', label: 'Forward', Icon: CornerUpRight },
    mine && { id: 'delete', label: 'Delete', Icon: Trash2 },
    { id: 'info', label: 'Info', Icon: Info }
  ].filter(Boolean);

  return (
    <Sheet title={confirmingDelete ? 'Delete message?' : messageSummary(message).slice(0, 60)} onClose={onClose}>
      {confirmingDelete ? (
        <div className="sheet-list">
          {!deleted && (
            <button type="button" className="is-danger" onClick={() => onAction('delete-everyone')}>Delete for everyone</button>
          )}
          <button type="button" className="is-danger" onClick={() => onAction('delete-me')}>Delete for me</button>
          <button type="button" onClick={() => setConfirmingDelete(false)}>Cancel</button>
        </div>
      ) : (
        <>
          {!deleted && (
            <div className="quick-reactions">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  className={myReaction === emoji ? 'is-mine' : ''}
                  aria-pressed={myReaction === emoji}
                  aria-label={`React ${emoji}`}
                  onClick={() => onReact(emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          <div className="sheet-list">
            {items.map(({ id, label, Icon }) => (
              <button
                type="button"
                key={id}
                className={id === 'delete' ? 'is-danger' : ''}
                onClick={() => (id === 'delete' ? setConfirmingDelete(true) : onAction(id))}
              >
                <Icon size={17} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

export function ReactionPicker({ onClose, onReact }) {
  return (
    <Sheet title="React" onClose={onClose}>
      <div className="quick-reactions">
        {QUICK_REACTIONS.map((emoji) => (
          <button type="button" key={emoji} onClick={() => onReact(emoji)} aria-label={`React ${emoji}`}>{emoji}</button>
        ))}
      </div>
    </Sheet>
  );
}

export function ReactionList({ message, myId, otherName, onClose, onRemove }) {
  return (
    <Sheet title="Reactions" onClose={onClose}>
      <div className="sheet-list">
        {message.reactions.map((reaction) => (
          <button
            type="button"
            key={reaction.userId}
            onClick={() => reaction.userId === myId && onRemove(reaction.emoji)}
          >
            <span className="sheet-emoji">{reaction.emoji}</span>
            <span>{reaction.userId === myId ? 'You · tap to remove' : otherName}</span>
          </button>
        ))}
        {message.reactions.length === 0 && <p>No reactions.</p>}
      </div>
    </Sheet>
  );
}

export function MessageInfo({ message, mine, onClose }) {
  return (
    <Sheet title="Message info" onClose={onClose}>
      <dl className="message-info">
        <dt>Sent</dt><dd>{fullTime(message.createdAt)}</dd>
        {mine && (
          <>
            <dt>Delivered</dt>
            <dd>{message.deliveredAt ? fullTime(message.deliveredAt) : message.isDelivered ? 'Yes' : 'Not yet'}</dd>
            <dt>Read</dt>
            <dd>{message.isRead ? (message.readAt ? fullTime(message.readAt) : 'Yes') : 'Not yet'}</dd>
          </>
        )}
        {message.isEdited && !message.deletedForEveryone && (
          <><dt>Edited</dt><dd>{formatTime(message.editedAt)}</dd></>
        )}
      </dl>
    </Sheet>
  );
}

export function ForwardPicker({ chats, onClose, onForward }) {
  return (
    <Sheet title="Forward to" onClose={onClose}>
      <div className="sheet-list">
        {chats === null && <p>Loading your matches…</p>}
        {chats?.length === 0 && <p>No matches to forward to.</p>}
        {chats?.map((chat) => (
          <button type="button" key={chat._id} onClick={() => onForward(chat)}>
            {chat.name}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
