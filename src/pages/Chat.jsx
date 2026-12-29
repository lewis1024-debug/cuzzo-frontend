import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/userApi';
import { ChevronDown, ChevronUp, Download, Eye, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import './Chat.css';
import '../components/chat/chat.css';
import { getProfileImage } from '../utils/avatar';
import { clearConversation, setConversationPreview, markConversationRead } from '../utils/chatState';
import { connectSocket } from '../utils/socketClient';
import { chatClassName, hasAccountSettings, loadAppSettings, subscribeAppSettings } from '../utils/appSettings';
import {
  applyDeletion, applyEdit, dayLabel, messageSummary, normalizeMessage
} from '../utils/chatMessages';
import ProfileSafetyActions from '../components/ProfileSafetyActions';
import ChatGuidelines from '../components/ChatGuidelines';
import FunLoading from '../components/FunLoading';
import PresenceStatus from '../components/PresenceStatus';
import ChatComposer from '../components/chat/ChatComposer';
import MessageBubble from '../components/chat/MessageBubble';
import ImageViewer from '../components/chat/ImageViewer';
import TypingIndicator from '../components/chat/TypingIndicator';
import {
  ForwardPicker, MessageInfo, MessageMenu, ReactionList, ReactionPicker
} from '../components/chat/ChatSheets';
import { formatFileSize } from '../components/chat/formatFileSize';
import { usePresenceStatuses } from '../hooks/usePresence';

const TYPING_IDLE_MS = 2000;
const TYPING_REPEAT_MS = 1000;

const createViewOncePreview = (imageUrl) => new Promise((resolve, reject) => {
  const image = new window.Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    let maxDimension = 48;
    let preview = '';
    try {
      while (maxDimension >= 12) {
        const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('Could not create a secure photo preview.'));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        preview = canvas.toDataURL('image/jpeg', 0.25);
        if (preview.length <= 6000) break;
        maxDimension = Math.floor(maxDimension / 2);
      }
    } catch (error) {
      reject(error);
      return;
    }
    if (!preview || preview.length > 6000) {
      reject(new Error('Could not create a secure photo preview.'));
      return;
    }
    resolve(preview);
  };
  image.onerror = () => reject(new Error('Photo preview could not be created.'));
  image.src = imageUrl;
});

const errorText = (error, fallback) => error.response?.data?.message || error.message || fallback;

const documentError = (error) => (error.response?.status === 410
  ? 'This older document is unavailable. Please ask the sender to resend it.'
  : 'This document could not be accessed. Please try again.');

const fetchDocument = (messageId, responseType) => api.get(
  `/chats/messages/${encodeURIComponent(messageId)}/document`,
  { responseType }
);

const readSession = () => {
  const token = localStorage.getItem('token');
  let storedUser = {};
  let decoded = {};
  try {
    storedUser = JSON.parse(localStorage.getItem('user') || '{}');
    decoded = token ? JSON.parse(atob(token.split('.')[1])) : {};
  } catch {
    decoded = {};
  }
  return { token, myId: storedUser?._id || storedUser?.id || decoded.user?.id || decoded.id || null };
};

const readCache = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || '[]').map(normalizeMessage);
  } catch {
    localStorage.removeItem(key);
    return [];
  }
};

function ChatRoom({ userId, showProfileOnLoad }) {
  const storageKey = `cuzzo-chat-${userId}`;
  const [messages, setMessages] = useState(() => readCache(storageKey));
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [unreadFromId, setUnreadFromId] = useState('');
  const [replyTarget, setReplyTarget] = useState(null);
  const [editing, setEditing] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [forwardChats, setForwardChats] = useState(null);
  const [highlightedId, setHighlightedId] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState(0);
  const [otherUser, setOtherUser] = useState({});
  const [chatId, setChatId] = useState('');
  const [deletingChat, setDeletingChat] = useState(false);
  const [showChatActions, setShowChatActions] = useState(false);
  const [showProfile, setShowProfile] = useState(showProfileOnLoad);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [viewOnceEnabled, setViewOnceEnabled] = useState(false);
  const [viewerMessage, setViewerMessage] = useState(null);
  const [openingViewOnceId, setOpeningViewOnceId] = useState('');
  const [openedViewOnceImage, setOpenedViewOnceImage] = useState(null);
  const [previewDocument, setPreviewDocument] = useState(null);
  const [documentPreviewText, setDocumentPreviewText] = useState('');
  const [documentPreviewLoading, setDocumentPreviewLoading] = useState(false);
  const [documentPreviewError, setDocumentPreviewError] = useState('');

  const presenceStatus = usePresenceStatuses([userId])[userId];
  const navigate = useNavigate();
  const listRef = useRef(null);
  const composerRef = useRef(null);
  const chatActionsRef = useRef(null);
  const imageInputRef = useRef(null);
  const documentInputRef = useRef(null);
  const typing = useRef({ timer: null, sentAt: 0 });
  const lastScrolledId = useRef('');
  const highlightTimer = useRef(null);
  const actionsRef = useRef({});

  const [{ token, myId }] = useState(readSession);
  // Stays hidden rather than flashing the default look while the saved one first loads.
  const appearance = useSyncExternalStore(subscribeAppSettings, () => (
    `${chatClassName(loadAppSettings(myId))}${hasAccountSettings(myId) ? '' : ' appearance-pending'}`
  ));
  const otherName = otherUser.name || 'Match';

  const setError = (text) => setNotice({ text, isError: true });

  const recordProfileView = () => {
    api.post(`/profile/${userId}/view`).catch((error) => console.error('Could not record profile view:', error));
  };

  const openProfile = () => {
    setShowChatActions(false);
    setShowProfile(true);
    recordProfileView();
  };

  useEffect(() => {
    if (showProfileOnLoad) recordProfileView();
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), notice.isError ? 6000 : 2000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!previewDocument && !openedViewOnceImage && !showProfile && !showChatActions && !previewImage) return undefined;
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setPreviewDocument(null);
      setOpenedViewOnceImage(null);
      setShowProfile(false);
      setShowChatActions(false);
      if (!busy) setPreviewImage(null);
    };
    const closeMenuOutside = (event) => {
      if (!chatActionsRef.current?.contains(event.target)) setShowChatActions(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeMenuOutside);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeMenuOutside);
    };
  }, [previewDocument, openedViewOnceImage, showProfile, showChatActions, previewImage, busy]);

  useEffect(() => () => {
    if (previewImage) URL.revokeObjectURL(previewImage.url);
  }, [previewImage]);

  useEffect(() => () => {
    if (openedViewOnceImage) URL.revokeObjectURL(openedViewOnceImage.url);
  }, [openedViewOnceImage]);

  useEffect(() => () => window.clearTimeout(highlightTimer.current), []);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(messages));
  }, [messages, storageKey]);

  useEffect(() => {
    markConversationRead(userId);
  }, [userId]);

  const forgetMessage = (messageId) => {
    setReplyTarget((current) => (current?._id === messageId ? null : current));
    setEditing((current) => (current?._id === messageId ? null : current));
    setViewerMessage((current) => (current?._id === messageId ? null : current));
    setSheet((current) => (current?.message?._id === messageId ? null : current));
  };

  const updateMessage = (messageId, changes) => {
    setMessages((current) => current.map((message) => (
      message._id === messageId ? { ...message, ...changes } : message
    )));
  };

  useEffect(() => {
    if (!token || !myId || !userId) return undefined;
    const newSocket = connectSocket(token);
    if (!newSocket) return undefined;
    let active = true;
    let typingTimeout = null;
    setSocket(newSocket);

    const markRead = () => {
      markConversationRead(userId);
      api.post(`/messages/${userId}/read`).catch((error) => console.error('Failed to mark message as read:', error));
    };

    const fetchMessages = async () => {
      try {
        const response = await api.get(`/messages/${userId}`);
        if (!active) return;
        const next = (response.data || []).map(normalizeMessage);
        setMessages(next);
        setUnreadFromId((current) => current || next.find((message) => message.wasUnread)?._id || '');
        next
          .filter((message) => !message.isDelivered && message.receiverId === myId)
          .forEach((message) => newSocket.emit('message-delivered', { messageId: message._id }));
      } catch (error) {
        if (!active) return;
        if (error.response?.status === 403) {
          setMessages([]);
          localStorage.removeItem(storageKey);
          setError(error.response.data?.message || 'You do not have access to this conversation.');
          return;
        }
        console.error('Failed to load chat:', error);
      } finally {
        if (active) setLoadingMessages(false);
      }
    };

    const stopOtherTyping = () => {
      window.clearTimeout(typingTimeout);
      setOtherTyping(false);
    };

    const handlers = {
      connect: () => {
        setConnected(true);
        newSocket.emit('join-room', { otherUserId: userId });
        // Anything sent while offline is only available from the API.
        fetchMessages();
      },
      disconnect: () => setConnected(false),
      connect_error: () => setError('Unable to securely connect to chat. Please sign in again.'),
      'receive-message': (payload) => {
        const message = normalizeMessage({ isDelivered: false, ...payload });
        const mine = message.senderId === myId;
        if ((mine ? message.receiverId : message.senderId) !== userId) return;
        setMessages((current) => (
          current.some((existing) => existing._id === message._id) ? current : [...current, message]
        ));
        setConversationPreview({
          conversationId: userId,
          lastMessageText: messageSummary(message),
          lastMessageTime: message.createdAt,
          unreadCount: 0
        });
        if (!mine) {
          stopOtherTyping();
          newSocket.emit('message-delivered', { messageId: message._id });
          markRead();
        }
      },
      'message-status': ({ messageId, isDelivered, deliveredAt }) => {
        updateMessage(messageId, { isDelivered: Boolean(isDelivered), deliveredAt });
      },
      'message:read': ({ readerId, readAt }) => {
        if (readerId !== userId) return;
        setMessages((current) => current.map((message) => (
          message.senderId === myId && !message.isRead
            ? { ...message, isRead: true, isDelivered: true, readAt }
            : message
        )));
      },
      'message:edited': (edited) => setMessages((current) => applyEdit(current, edited)),
      'message:deleted': ({ messageId, scope }) => {
        forgetMessage(messageId);
        setMessages((current) => applyDeletion(current, messageId, scope));
      },
      'message:reaction': ({ messageId, reactions }) => {
        updateMessage(messageId, { reactions });
        setSheet((current) => (
          current?.message?._id === messageId ? { ...current, message: { ...current.message, reactions } } : current
        ));
      },
      'user:typing': ({ userId: typingUserId }) => {
        if (typingUserId !== userId) return;
        window.clearTimeout(typingTimeout);
        setOtherTyping(true);
        typingTimeout = window.setTimeout(() => setOtherTyping(false), 5000);
      },
      'user:stoppedTyping': ({ userId: typingUserId }) => {
        if (typingUserId === userId) stopOtherTyping();
      },
      'view-once-updated': ({ messageId, viewOnceStatus, viewOnceViewedAt }) => {
        updateMessage(messageId, {
          viewOnceStatus,
          ...(viewOnceViewedAt ? { viewOnceViewedAt } : {}),
          ...(viewOnceStatus !== 'available' ? { viewOncePreview: '' } : {})
        });
      },
      'message-error': ({ message } = {}) => setError(message || 'Message could not be sent.'),
      'chat-error': ({ message } = {}) => setError(message || 'You do not have access to this conversation.'),
      'reaction-error': ({ message } = {}) => setError(message || 'Could not update this reaction.')
    };

    Object.entries(handlers).forEach(([event, handler]) => newSocket.on(event, handler));
    if (newSocket.connected) handlers.connect();
    else fetchMessages();

    api.get(`/users/all/${userId}`)
      .then((response) => { if (active) setOtherUser(response.data || {}); })
      .catch((error) => console.error('Failed to load user', error));
    api.get('/chats')
      .then((response) => {
        if (active) setChatId((response.data || []).find((chat) => chat._id === userId)?.chatId || '');
      })
      .catch((error) => console.error('Failed to load chat details:', error));

    return () => {
      active = false;
      window.clearTimeout(typingTimeout);
      window.clearTimeout(typing.current.timer);
      if (typing.current.sentAt) newSocket.emit('user:stoppedTyping', { otherUserId: userId });
      typing.current.sentAt = 0;
      Object.entries(handlers).forEach(([event, handler]) => newSocket.off(event, handler));
      newSocket.emit('leave-room', { otherUserId: userId });
    };
  }, [userId, token, myId]);

  const lastMessageId = messages[messages.length - 1]?._id || '';

  useEffect(() => {
    const list = listRef.current;
    if (!list || !lastMessageId || lastScrolledId.current === lastMessageId) return;
    const firstScroll = !lastScrolledId.current;
    lastScrolledId.current = lastMessageId;
    const last = messages[messages.length - 1];
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 250;
    if (firstScroll || nearBottom || last.senderId === myId) {
      list.scrollTo({ top: list.scrollHeight, behavior: firstScroll ? 'auto' : 'smooth' });
    }
  }, [lastMessageId]);

  useEffect(() => {
    const list = listRef.current;
    const divider = list?.querySelector('.unread-divider');
    if (!divider) return;
    list.scrollTop += divider.getBoundingClientRect().top - list.getBoundingClientRect().top - 12;
  }, [unreadFromId]);

  const jumpToMessage = (messageId) => {
    const list = listRef.current;
    const node = list?.querySelector(`[data-message-id="${CSS.escape(String(messageId || ''))}"]`);
    if (!node) {
      setError('That message is no longer available.');
      return;
    }
    const listBox = list.getBoundingClientRect();
    const nodeBox = node.getBoundingClientRect();
    list.scrollTo({
      top: list.scrollTop + nodeBox.top - listBox.top - (listBox.height - nodeBox.height) / 2,
      behavior: 'smooth'
    });
    window.clearTimeout(highlightTimer.current);
    setHighlightedId(messageId);
    highlightTimer.current = window.setTimeout(() => setHighlightedId(''), 1500);
  };

  const needle = searchOpen ? searchQuery.trim() : '';
  const searchMatches = useMemo(() => (
    needle
      ? messages.filter((message) => (
          !message.deletedForEveryone && !message.viewOnce &&
          `${message.text} ${message.document?.name || ''}`.toLowerCase().includes(needle.toLowerCase())
        ))
      : []
  ), [messages, needle]);
  // searchIndex counts back from the newest result.
  const matchPosition = searchMatches.length - 1 - Math.min(searchIndex, searchMatches.length - 1);
  const currentMatch = searchMatches[matchPosition]?._id || '';

  useEffect(() => {
    if (currentMatch) jumpToMessage(currentMatch);
  }, [currentMatch, needle]);

  const stepSearch = (step) => {
    if (!searchMatches.length) return;
    setSearchIndex((current) => (
      (Math.min(current, searchMatches.length - 1) - step + searchMatches.length) % searchMatches.length
    ));
  };

  const stopTyping = () => {
    window.clearTimeout(typing.current.timer);
    if (!typing.current.sentAt) return;
    typing.current.sentAt = 0;
    socket?.emit('user:stoppedTyping', { otherUserId: userId });
  };

  const startTyping = () => {
    if (!socket?.connected) return;
    window.clearTimeout(typing.current.timer);
    typing.current.timer = window.setTimeout(stopTyping, TYPING_IDLE_MS);
    if (Date.now() - typing.current.sentAt < TYPING_REPEAT_MS) return;
    typing.current.sentAt = Date.now();
    socket.emit('user:typing', { otherUserId: userId });
  };

  // Resolves true once the server has stored the message.
  const emitMessage = async (content) => {
    if (!socket?.connected) {
      setError('Chat is still connecting. Please try again in a moment.');
      return false;
    }
    const reply = replyTarget;
    setReplyTarget(null);
    try {
      await new Promise((resolve, reject) => {
        socket.timeout(15000).emit('send-message', {
          receiver: userId,
          text: '',
          ...content,
          ...(reply ? { replyTo: { messageId: reply._id } } : {})
        }, (error, result) => {
          if (error) reject(new Error('The message could not be confirmed.'));
          else if (result?.error) reject(new Error(result.error));
          else resolve();
        });
      });
      markConversationRead(userId);
      setUnreadFromId('');
      return true;
    } catch (error) {
      setReplyTarget((current) => current || reply);
      setError(error.message);
      return false;
    }
  };

  const messageEndpoint = async (messageId) => {
    let id = chatId;
    if (!id) {
      const response = await api.get('/chats');
      id = (response.data || []).find((chat) => chat._id === userId)?.chatId || '';
      setChatId(id);
    }
    return `/chats/${id}/messages/${messageId}`;
  };

  const saveEdit = async (text) => {
    const target = editing;
    try {
      const response = await api.patch(await messageEndpoint(target._id), { text });
      setMessages((current) => applyEdit(current, response.data));
      setEditing(null);
    } catch (error) {
      setError(errorText(error, 'Could not edit this message.'));
    }
  };

  const deleteMessage = async (message, scope) => {
    try {
      await api.delete(await messageEndpoint(message._id), { params: { scope } });
      forgetMessage(message._id);
      setMessages((current) => applyDeletion(current, message._id, scope));
    } catch (error) {
      setError(errorText(error, 'Could not delete this message.'));
    }
  };

  const reactToMessage = async (message, emoji) => {
    try {
      const response = await api.post(`${await messageEndpoint(message._id)}/react`, { emoji });
      updateMessage(message._id, { reactions: response.data.reactions });
    } catch (error) {
      setError(errorText(error, 'Could not update this reaction.'));
    }
  };

  const openForwardPicker = (message) => {
    setViewerMessage(null);
    setSheet({ type: 'forward', message });
    setForwardChats(null);
    api.get('/chats')
      .then((response) => setForwardChats((response.data || []).filter((chat) => chat._id !== userId)))
      .catch((error) => {
        console.error('Failed to load matches:', error);
        setForwardChats([]);
      });
  };

  const forwardMessage = async (message, chat) => {
    setSheet(null);
    try {
      await api.post(`${await messageEndpoint(message._id)}/forward`, { toUserId: chat._id });
      navigate(`/chat/${chat._id}`);
    } catch (error) {
      setError(errorText(error, 'Could not forward this message.'));
    }
  };

  const startReply = (message) => {
    setEditing(null);
    setReplyTarget(message);
    composerRef.current?.focus();
  };

  const handleMenuAction = async (action) => {
    const { message } = sheet;
    setSheet(null);
    if (action === 'reply') startReply(message);
    if (action === 'react') setSheet({ type: 'react', message });
    if (action === 'edit') {
      setReplyTarget(null);
      setEditing(message);
    }
    if (action === 'forward') openForwardPicker(message);
    if (action === 'info') setSheet({ type: 'info', message });
    if (action === 'delete-me') deleteMessage(message, 'me');
    if (action === 'delete-everyone') deleteMessage(message, 'everyone');
    if (action === 'copy') {
      try {
        await navigator.clipboard.writeText(message.text);
        setNotice({ text: 'Copied' });
      } catch {
        setError('Could not copy this message.');
      }
    }
  };

  const reactFromSheet = (emoji) => {
    const { message } = sheet;
    setSheet(null);
    reactToMessage(message, emoji);
  };

  const handleImageSelection = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      setError('Choose an image no larger than 5 MB.');
      return;
    }
    setNotice(null);
    setViewOnceEnabled(false);
    setPreviewImage({ file, url: URL.createObjectURL(file) });
  };

  const handleSendImage = async () => {
    if (!previewImage || busy) return;
    if (!socket?.connected) {
      setError('Chat is still connecting. Please try again in a moment.');
      return;
    }
    if (viewOnceEnabled && !['image/jpeg', 'image/png', 'image/webp'].includes(previewImage.file.type)) {
      setError('View Once supports JPEG, PNG, and WebP images.');
      return;
    }

    setBusy(true);
    try {
      const uploadData = new FormData();
      uploadData.append('image', previewImage.file);
      const response = await api.post(viewOnceEnabled ? '/chats/upload-view-once' : '/chats/upload-image', uploadData);
      const viewOncePreview = viewOnceEnabled ? await createViewOncePreview(previewImage.url) : '';
      if (viewOnceEnabled && !response.data?.assetId) {
        throw new Error('The private image upload did not return an asset identifier.');
      }
      if (!viewOnceEnabled && !response.data?.imageUrl) {
        throw new Error('The image upload did not return a URL.');
      }
      const caption = editing ? '' : (composerRef.current?.getText() || '').trim();
      const sent = await emitMessage({
        text: caption,
        ...(viewOnceEnabled ? {
          viewOnce: true,
          viewOnceAssetId: response.data.assetId,
          viewOnceMimeType: response.data.mimeType,
          viewOncePreview
        } : { imageUrl: response.data.imageUrl }),
        imageSize: response.data.imageSize
      });
      if (sent) {
        if (!editing) composerRef.current?.clear();
        setPreviewImage(null);
        setViewOnceEnabled(false);
      }
    } catch (error) {
      setError(errorText(error, 'Image could not be sent.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDocumentSelection = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const allowed = new Set(['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'csv', 'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'odp']);
    if (!allowed.has(file.name.split('.').pop()?.toLowerCase())) {
      setError('Choose a supported PDF, Office, or text document.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('Documents must be 15 MB or smaller.');
      return;
    }

    setBusy(true);
    try {
      const uploadData = new FormData();
      uploadData.append('document', file);
      const response = await api.post('/chats/upload-document', uploadData);
      if (!response.data?.assetId) throw new Error('The document upload did not return an ID.');
      await emitMessage({ document: response.data });
    } catch (error) {
      setError(errorText(error, 'Document could not be sent.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSendVoice = async ({ blob, extension, duration, waveform }) => {
    setBusy(true);
    try {
      const uploadData = new FormData();
      uploadData.append('voice', blob, `voice.${extension}`);
      const response = await api.post('/chats/upload-voice', uploadData);
      await emitMessage({ voice: { assetId: response.data.assetId, duration, waveform } });
    } catch (error) {
      setError(errorText(error, 'Voice note could not be sent.'));
    } finally {
      setBusy(false);
    }
  };

  const handleShareLocation = () => {
    if (!navigator.geolocation) {
      setError('Location sharing is not available in this browser.');
      return;
    }
    setSharingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        await emitMessage({
          location: { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy }
        });
        setSharingLocation(false);
      },
      (error) => {
        setError(error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied.'
          : 'Could not get your location. Please try again.');
        setSharingLocation(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

  const openViewOnce = async (message) => {
    if (openingViewOnceId) return;
    setOpeningViewOnceId(message._id);
    try {
      const response = await api.get(`/messages/${message._id}/view-once/image`, { responseType: 'blob' });
      setOpenedViewOnceImage({ messageId: message._id, url: URL.createObjectURL(response.data) });
      updateMessage(message._id, { viewOnceStatus: 'viewed', viewOnceViewedAt: new Date().toISOString(), viewOncePreview: '' });
    } catch (error) {
      let data = error.response?.data;
      if (data instanceof Blob) {
        const body = await data.text();
        try {
          data = JSON.parse(body);
        } catch {
          data = { message: body };
        }
      }
      const status = data?.viewOnceStatus || (error.response?.status === 410 ? 'expired' : '');
      if (status) updateMessage(message._id, { viewOnceStatus: status, viewOncePreview: '' });
      else setError(data?.message || error.message || 'Could not open this photo.');
    } finally {
      setOpeningViewOnceId('');
    }
  };

  const saveFile = (url, fileName) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (url.startsWith('blob:')) window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadImage = async (imageUrl) => {
    try {
      const extension = imageUrl.match(/\.(jpe?g|png|webp)(?:$|\?)/i)?.[1] || 'jpg';
      let url = imageUrl;
      if (imageUrl.includes('/image/upload/')) {
        url = imageUrl.replace('/image/upload/', '/image/upload/fl_attachment/');
      } else {
        const response = await fetch(imageUrl);
        if (!response.ok) throw new Error('Could not download this file.');
        url = URL.createObjectURL(await response.blob());
      }
      saveFile(url, `cuzzo-photo-${Date.now()}.${extension}`);
    } catch (error) {
      setError(error.message || 'Could not download this file.');
    }
  };

  const downloadDocument = async (file, messageId) => {
    try {
      const response = await fetchDocument(messageId, 'blob');
      saveFile(URL.createObjectURL(response.data), file.name);
    } catch (error) {
      setError(documentError(error));
    }
  };

  const openDocument = async (file, messageId) => {
    setPreviewDocument({ ...file, messageId });
    setDocumentPreviewText('');
    setDocumentPreviewError('');
    if (!/\.(txt|csv)$/i.test(file.name)) {
      setDocumentPreviewLoading(false);
      return;
    }
    setDocumentPreviewLoading(true);
    try {
      const response = await fetchDocument(messageId, 'text');
      setDocumentPreviewText(String(response.data).slice(0, 100000));
    } catch (error) {
      setDocumentPreviewError(documentError(error));
    } finally {
      setDocumentPreviewLoading(false);
    }
  };

  const handleDeleteChat = async () => {
    if (!chatId || deletingChat) return;
    setDeletingChat(true);
    try {
      await api.delete(`/chats/${chatId}`);
      localStorage.removeItem(storageKey);
      clearConversation(userId);
      navigate('/chats');
    } catch (error) {
      setError(errorText(error, 'Could not delete this chat.'));
      setDeletingChat(false);
    }
  };

  const closeImagePreview = () => {
    if (busy) return;
    setPreviewImage(null);
    setViewOnceEnabled(false);
  };

  actionsRef.current = {
    reply: startReply,
    react: reactToMessage,
    menu: (message) => setSheet({ type: 'menu', message }),
    jump: jumpToMessage,
    openViewOnce,
    openImage: setViewerMessage,
    previewDocument: (message) => openDocument(message.document, message._id),
    downloadDocument: (message) => downloadDocument(message.document, message._id),
    showReactions: (message) => setSheet({ type: 'reactions', message }),
    error: setError
  };
  // Stable functions keep header and notice updates from re-rendering every bubble.
  const [bubbleActions] = useState(() => Object.fromEntries(
    Object.keys(actionsRef.current).map((name) => [name, (...args) => actionsRef.current[name](...args)])
  ));

  let previousDay = '';

  return (
    <div className={`chat-page ${appearance}`}>
      <div className="chat-header">
        <button type="button" className="back-btn" onClick={() => navigate('/matches')} aria-label="Back">
          ←
        </button>
        <button type="button" className="chat-header-user" onClick={openProfile} aria-label={`View ${otherName}'s profile`}>
          <img
            src={getProfileImage(otherUser.profilePic, otherUser.name || 'Chat')}
            alt=""
            className="chat-profile-pic"
          />
          <span className="chat-header-info">
            <strong>{otherUser.name || 'Chat'}</strong>
            {otherTyping ? <TypingIndicator name={otherUser.name} /> : <PresenceStatus status={presenceStatus} />}
          </span>
        </button>
        <button
          type="button"
          className="chat-header-icon"
          onClick={() => { setSearchOpen((open) => !open); setSearchQuery(''); setSearchIndex(0); }}
          aria-label="Search in chat"
          aria-expanded={searchOpen}
        >
          <Search size={19} aria-hidden="true" />
        </button>
        <button type="button" className="chat-guidelines-trigger" onClick={() => setShowGuidelines(true)} aria-label="Open chat guidelines">
          <ShieldCheck size={19} aria-hidden="true" />
          <span>Safety</span>
        </button>
        <div className="chat-header-actions" ref={chatActionsRef}>
          <button
            type="button"
            className="chat-menu-trigger"
            onClick={() => setShowChatActions((open) => !open)}
            aria-label="Conversation options"
            aria-haspopup="menu"
            aria-expanded={showChatActions}
          >
            ⋮
          </button>
          {showChatActions && (
            <div className="chat-actions-menu" role="menu" aria-label="Conversation actions">
              <button type="button" role="menuitem" onClick={openProfile}>
                <Eye size={17} aria-hidden="true" />
                View Profile
              </button>
              <ProfileSafetyActions
                userId={userId}
                onAction={() => setShowChatActions(false)}
                onBlocked={() => navigate('/chats')}
                menu
              />
              {chatId && (
                <button
                  type="button"
                  role="menuitem"
                  className="chat-delete-menu-item"
                  onClick={() => {
                    setShowChatActions(false);
                    handleDeleteChat();
                  }}
                  disabled={deletingChat}
                >
                  <Trash2 size={17} aria-hidden="true" />
                  {deletingChat ? 'Deleting…' : 'Delete Chat'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {searchOpen && (
        <div className="chat-search">
          <input
            type="search"
            autoFocus
            value={searchQuery}
            onChange={(event) => { setSearchQuery(event.target.value); setSearchIndex(0); }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') stepSearch(event.shiftKey ? 1 : -1);
              if (event.key === 'Escape') setSearchOpen(false);
            }}
            placeholder="Search this chat"
            aria-label="Search this chat"
          />
          {needle && (
            <span aria-live="polite">
              {searchMatches.length ? `${matchPosition + 1} of ${searchMatches.length}` : 'No results'}
            </span>
          )}
          <button type="button" onClick={() => stepSearch(-1)} disabled={!searchMatches.length} aria-label="Older result">
            <ChevronUp size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => stepSearch(1)} disabled={!searchMatches.length} aria-label="Newer result">
            <ChevronDown size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {showGuidelines && <ChatGuidelines onClose={() => setShowGuidelines(false)} />}

      {showProfile && (
        <div className="chat-profile-backdrop" onClick={() => setShowProfile(false)}>
          <section
            className="chat-profile-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${otherUser.name || 'User'}'s profile`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="chat-profile-cover">
              <img
                src={getProfileImage(otherUser.profilePic, otherUser.name || 'Chat')}
                alt={otherUser.name || 'Chat'}
              />
              <button
                type="button"
                className="chat-profile-close"
                onClick={() => setShowProfile(false)}
                aria-label="Close profile"
              >
                <X size={19} />
              </button>
            </div>
            <div className="chat-profile-content">
              <h2>{otherUser.name || 'Profile'}</h2>
              {(otherUser.age || otherUser.state || otherUser.country || otherUser.location) && (
                <p className="chat-profile-meta">
                  {otherUser.age ? `${otherUser.age}` : ''}
                  {otherUser.age && (otherUser.state || otherUser.country || otherUser.location) ? ' · ' : ''}
                  {[otherUser.state, otherUser.country || otherUser.location].filter(Boolean).join(', ')}
                </p>
              )}
              {otherUser.bio && (
                <section>
                  <h3>A little about me</h3>
                  <p>{otherUser.bio}</p>
                </section>
              )}
              {otherUser.aboutMe && (
                <section>
                  <h3>Get to know {otherUser.name}</h3>
                  <p>{otherUser.aboutMe}</p>
                </section>
              )}
              {Array.isArray(otherUser.photos) && otherUser.photos.length > 0 && (
                <div className="chat-profile-photos">
                  {otherUser.photos.map((photo, index) => (
                    <img
                      key={`${photo}-${index}`}
                      src={getProfileImage(photo, otherUser.name || 'Chat')}
                      alt={`${otherUser.name || 'User'} photo ${index + 1}`}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      <div className="chat-messages" ref={listRef}>
        <FunLoading active={loadingMessages && messages.length === 0} kind="chat" />
        {messages.length === 0 && !loadingMessages && (
          <div className="empty-state">
            <p>No messages yet.</p>
            <span>Start the conversation with a friendly hello ✨</span>
          </div>
        )}
        {messages.map((message, index) => {
          const day = dayLabel(message.createdAt);
          const showDay = day !== previousDay;
          previousDay = day;
          return (
            <Fragment key={message._id || index}>
              {showDay && day && <div className="chat-divider date-divider"><span>{day}</span></div>}
              {message._id === unreadFromId && (
                <div className="chat-divider unread-divider"><span>Unread messages</span></div>
              )}
              <MessageBubble
                message={message}
                mine={message.senderId === myId}
                myId={myId}
                otherName={otherName}
                highlighted={highlightedId === message._id}
                searchQuery={needle}
                openingViewOnce={openingViewOnceId === message._id}
                actions={bubbleActions}
              />
            </Fragment>
          );
        })}
      </div>

      {notice && (
        <p className={notice.isError ? 'chat-action-error' : 'chat-action-notice'} role={notice.isError ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}
      {busy && !previewImage && <p className="chat-action-notice" role="status">Sending…</p>}

      <input ref={imageInputRef} type="file" accept="image/*" onChange={handleImageSelection} hidden />
      <input
        ref={documentInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.odt,.rtf,.txt,.csv,.xls,.xlsx,.ods,.ppt,.pptx,.odp"
        onChange={handleDocumentSelection}
        hidden
      />
      <ChatComposer
        ref={composerRef}
        myId={myId}
        disabled={!connected}
        busy={busy}
        replyTarget={replyTarget}
        replyName={replyTarget?.senderId === myId ? 'yourself' : otherName}
        editing={editing}
        sharingLocation={sharingLocation}
        onCancelReply={() => setReplyTarget(null)}
        onCancelEdit={() => setEditing(null)}
        onSend={(text) => emitMessage({ text })}
        onSaveEdit={saveEdit}
        onTyping={startTyping}
        onStopTyping={stopTyping}
        onPickImage={() => imageInputRef.current?.click()}
        onPickDocument={() => documentInputRef.current?.click()}
        onShareLocation={handleShareLocation}
        onSendVoice={handleSendVoice}
        onError={setError}
      />

      {sheet?.type === 'menu' && (
        <MessageMenu
          message={sheet.message}
          mine={sheet.message.senderId === myId}
          myId={myId}
          onClose={() => setSheet(null)}
          onAction={handleMenuAction}
          onReact={reactFromSheet}
        />
      )}
      {sheet?.type === 'react' && <ReactionPicker onClose={() => setSheet(null)} onReact={reactFromSheet} />}
      {sheet?.type === 'reactions' && (
        <ReactionList
          message={sheet.message}
          myId={myId}
          otherName={otherName}
          onClose={() => setSheet(null)}
          onRemove={reactFromSheet}
        />
      )}
      {sheet?.type === 'info' && (
        <MessageInfo message={sheet.message} mine={sheet.message.senderId === myId} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'forward' && (
        <ForwardPicker
          chats={forwardChats}
          onClose={() => setSheet(null)}
          onForward={(chat) => forwardMessage(sheet.message, chat)}
        />
      )}
      {viewerMessage && (
        <ImageViewer
          src={viewerMessage.imageUrl}
          onClose={() => setViewerMessage(null)}
          onDownload={() => downloadImage(viewerMessage.imageUrl)}
          onForward={() => openForwardPicker(viewerMessage)}
        />
      )}

      {previewImage && (
        <div className="image-preview-backdrop" onClick={closeImagePreview}>
          <section
            className="image-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Preview photo"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="document-preview-header">
              <div>
                <h2>Preview photo</h2>
                <span>{formatFileSize(previewImage.file.size)}</span>
              </div>
              <button type="button" onClick={closeImagePreview} aria-label="Close preview" disabled={busy}>
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            <div className="image-preview-content">
              <img src={previewImage.url} alt="Photo to send" />
              <fieldset className="image-preview-send-mode">
                <legend>Photo privacy</legend>
                <label>
                  <input
                    type="checkbox"
                    checked={viewOnceEnabled}
                    onChange={(event) => setViewOnceEnabled(event.target.checked)}
                    disabled={busy}
                  />
                  <span>View Once</span>
                  <span className="view-once-badge" aria-hidden="true">1</span>
                </label>
                <small>
                  {viewOnceEnabled
                    ? 'The photo is deleted for both of you after the first view.'
                    : 'The photo stays in chat and can be viewed again.'}
                </small>
              </fieldset>
            </div>
            <footer className="document-preview-footer">
              <button type="button" onClick={closeImagePreview} disabled={busy}>Cancel</button>
              <button type="button" onClick={handleSendImage} disabled={busy}>
                {busy ? 'Sending…' : 'Send photo'}
              </button>
            </footer>
          </section>
        </div>
      )}
      {openedViewOnceImage && (
        <div className="view-once-preview-backdrop" onClick={() => setOpenedViewOnceImage(null)}>
          <section
            className="view-once-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="View Once photo"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="view-once-preview-close"
              onClick={() => setOpenedViewOnceImage(null)}
              aria-label="Close photo"
            >
              <X size={20} aria-hidden="true" />
            </button>
            <img src={openedViewOnceImage.url} alt="View Once photo" />
            <p>This photo can only be viewed once.</p>
          </section>
        </div>
      )}
      {previewDocument && (
        <div className="document-preview-backdrop" onClick={() => setPreviewDocument(null)}>
          <section
            className="document-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${previewDocument.name}`}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="document-preview-header">
              <div>
                <h2>{previewDocument.name}</h2>
                <span>{formatFileSize(previewDocument.size)}</span>
              </div>
              <button type="button" onClick={() => setPreviewDocument(null)} aria-label="Close preview">
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            {/\.(txt|csv)$/i.test(previewDocument.name) ? (
              <div className="document-preview-content">
                {documentPreviewLoading
                  ? 'Loading preview…'
                  : documentPreviewError || <pre>{documentPreviewText}</pre>}
              </div>
            ) : (
              <div className="document-preview-unavailable">
                Preview is not available for this document format. You can still download it.
              </div>
            )}
            <footer className="document-preview-footer">
              <button type="button" onClick={() => setPreviewDocument(null)}>Close</button>
              <button type="button" onClick={() => downloadDocument(previewDocument, previewDocument.messageId)}>
                <Download size={14} aria-hidden="true" />
                Download
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}

// Keyed by conversation so nothing from one chat can leak into the next.
function Chat({ showProfileOnLoad = false }) {
  const { userId } = useParams();
  return <ChatRoom key={userId} userId={userId} showProfileOnLoad={showProfileOnLoad} />;
}

export default Chat;
