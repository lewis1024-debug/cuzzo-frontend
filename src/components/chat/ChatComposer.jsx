import { lazy, Suspense, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Check, FileText, Image, MapPin, Plus, SendHorizontal, Smile, X } from 'lucide-react';
import { attachmentLabel, insertAtCursor, messageSummary } from '../../utils/chatMessages';
import VoiceRecorder from './VoiceRecorder';

const EmojiPicker = lazy(() => import('emoji-picker-react'));

const CATEGORIES = [
  { category: 'suggested', name: 'Recent' },
  { category: 'smileys_people', name: 'Smileys & People' },
  { category: 'animals_nature', name: 'Animals' },
  { category: 'food_drink', name: 'Food' },
  { category: 'travel_places', name: 'Travel' },
  { category: 'activities', name: 'Activities' },
  { category: 'objects', name: 'Objects' },
  { category: 'symbols', name: 'Symbols' },
  { category: 'flags', name: 'Flags' }
];
const DEFAULT_RECENTS = ['1f602', '2764-fe0f', '1f60d', '1f62d', '1f64f', '1f44d', '1f525', '1f970'];

const readRecents = (key) => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(saved) && saved.length ? saved : DEFAULT_RECENTS;
  } catch {
    return DEFAULT_RECENTS;
  }
};

const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches;

export default function ChatComposer({
  ref, myId, disabled, busy, replyTarget, replyName, editing, sharingLocation,
  onCancelReply, onCancelEdit, onSend, onSaveEdit, onTyping, onStopTyping,
  onPickImage, onPickDocument, onShareLocation, onSendVoice, onError
}) {
  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [recording, setRecording] = useState(false);
  const inputRef = useRef(null);
  const selection = useRef({ start: 0, end: 0 });
  const draft = useRef('');
  const recentsKey = `cuzzo-emoji-recents-${myId}`;
  const [recents, setRecents] = useState(() => readRecents(recentsKey));
  const editingId = editing?._id;

  useImperativeHandle(ref, () => ({
    getText: () => text,
    clear: () => setText(''),
    focus: () => inputRef.current?.focus()
  }), [text]);

  useEffect(() => {
    if (!editingId) return undefined;
    setText((current) => {
      draft.current = current;
      return editing.text;
    });
    selection.current = { start: editing.text.length, end: editing.text.length };
    inputRef.current?.focus();
    return () => setText(draft.current);
  }, [editingId]);

  useEffect(() => {
    if (replyTarget) inputRef.current?.focus();
  }, [replyTarget]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  }, [text, recording]);

  const rememberSelection = () => {
    selection.current = { start: inputRef.current.selectionStart, end: inputRef.current.selectionEnd };
  };

  const addEmoji = ({ emoji, unified }) => {
    const next = insertAtCursor(text, emoji, selection.current.start, selection.current.end);
    setText(next.value);
    selection.current = { start: next.cursor, end: next.cursor };
    onTyping();
    const updated = [unified, ...recents.filter((item) => item !== unified)].slice(0, 24);
    setRecents(updated);
    localStorage.setItem(recentsKey, JSON.stringify(updated));
    // Focusing on a phone would open the keyboard on top of the picker.
    if (!isTouch()) {
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.setSelectionRange(next.cursor, next.cursor);
      });
    }
  };

  const submit = async () => {
    const value = text.trim();
    if (disabled || busy) return;
    if (editing) {
      if (value || attachmentLabel(editing)) await onSaveEdit(value);
      return;
    }
    if (!value) return;
    setText('');
    selection.current = { start: 0, end: 0 };
    onStopTyping();
    if (!(await onSend(value))) setText((current) => current || value);
  };

  const pick = (action) => () => {
    setShowAttachments(false);
    action();
  };

  const showSend = Boolean(editing) || Boolean(text.trim());

  return (
    <div className="chat-composer">
      {(editing || replyTarget) && (
        <div className="composer-context">
          <div>
            <strong>{editing ? 'Editing message' : `Replying to ${replyName}`}</strong>
            <span>{messageSummary(editing || replyTarget)}</span>
          </div>
          <button type="button" onClick={editing ? onCancelEdit : onCancelReply} aria-label={editing ? 'Cancel editing' : 'Cancel reply'}>
            {editing ? 'Cancel' : <X size={18} aria-hidden="true" />}
          </button>
        </div>
      )}
      {showEmoji && (
        <div className="composer-emoji">
          <Suspense fallback={<p>Loading emojis…</p>}>
            <EmojiPicker
              theme="dark"
              emojiStyle="native"
              width="100%"
              height={320}
              autoFocusSearch={false}
              lazyLoadEmojis
              categories={CATEGORIES}
              suggestedEmojis={recents}
              previewConfig={{ showPreview: false }}
              onEmojiClick={addEmoji}
            />
          </Suspense>
        </div>
      )}
      <div className="composer-row">
        {!recording && (
          <>
            <div className="chat-attachment-control">
              <button
                type="button"
                className="composer-icon"
                onClick={() => { setShowEmoji(false); setShowAttachments((show) => !show); }}
                disabled={disabled || busy || Boolean(editing)}
                aria-label="Open attachment options"
                aria-expanded={showAttachments}
                title="Attachments"
              >
                <Plus size={22} aria-hidden="true" />
              </button>
              {showAttachments && (
                <div className="chat-attachment-menu">
                  <button type="button" onClick={pick(onPickImage)}>
                    <Image size={17} aria-hidden="true" />
                    Send a picture
                  </button>
                  <button type="button" onClick={pick(onPickDocument)}>
                    <FileText size={17} aria-hidden="true" />
                    Send a document
                  </button>
                  <button type="button" onClick={pick(onShareLocation)} disabled={sharingLocation}>
                    <MapPin size={17} aria-hidden="true" />
                    {sharingLocation ? 'Getting location…' : 'Share location'}
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="composer-icon"
              onClick={() => {
                setShowAttachments(false);
                if (!showEmoji) inputRef.current?.blur();
                setShowEmoji((show) => !show);
              }}
              aria-label="Emoji picker"
              aria-expanded={showEmoji}
            >
              <Smile size={22} aria-hidden="true" />
            </button>
            <textarea
              ref={inputRef}
              rows={1}
              value={text}
              maxLength={5000}
              placeholder="Write a message..."
              aria-label="Message"
              onChange={(event) => {
                setText(event.target.value);
                rememberSelection();
                if (!editing) onTyping();
              }}
              onSelect={rememberSelection}
              onFocus={() => { if (isTouch()) setShowEmoji(false); }}
              onBlur={onStopTyping}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && editing) onCancelEdit();
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
                event.preventDefault();
                submit();
              }}
            />
          </>
        )}
        {showSend ? (
          <button
            type="button"
            className="composer-send"
            // Keeps the keyboard open on phones while sending.
            onPointerDown={(event) => event.preventDefault()}
            onClick={submit}
            disabled={disabled || busy}
            aria-label={editing ? 'Save' : 'Send'}
          >
            {editing ? <Check size={20} aria-hidden="true" /> : <SendHorizontal size={20} aria-hidden="true" />}
            {editing && <span>Save</span>}
          </button>
        ) : (
          <VoiceRecorder
            disabled={disabled || busy}
            onSend={onSendVoice}
            onError={onError}
            onRecordingChange={(next) => { setRecording(next); if (next) setShowEmoji(false); }}
          />
        )}
      </div>
    </div>
  );
}
