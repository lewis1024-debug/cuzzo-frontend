import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import api from '../api';
import { apiOrigin as API_URL } from '../apiConfig';
import { Download, Eye, FileText, Image, MapPin, Plus, Reply, ShieldCheck, Smile, Trash2, X } from 'lucide-react';
import './Chat.css';
import { getProfileImage } from '../utils/avatar';
import { clearConversation, setConversationPreview, markConversationRead } from '../utils/chatState';
import { parseChatText } from '../utils/parseChatText';
import { connectSocket } from '../utils/socketClient';
import ProfileSafetyActions from '../components/ProfileSafetyActions';
import ChatGuidelines from '../components/ChatGuidelines';
import FunLoading from '../components/FunLoading';

const MESSAGE_REACTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍', '🔥'];

const groupMessageReactions = (reactions, currentUserId) => {
  const groups = new Map();
  (reactions || []).forEach((reaction) => {
    const userId = String(reaction.userId || reaction.user?._id || reaction.user || '');
    const group = groups.get(reaction.emoji) || { emoji: reaction.emoji, count: 0, selected: false };
    group.count += 1;
    group.selected ||= userId === String(currentUserId);
    groups.set(reaction.emoji, group);
  });
  return [...groups.values()];
};

const formatImageSize = (size) => {
  if (!Number.isFinite(size) || size <= 0) return 'Size unavailable';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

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

function Chat({ showProfileOnLoad = false }) {
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [replyTarget, setReplyTarget] = useState(null);
  const [selectedMessageId, setSelectedMessageId] = useState(null);
  const [showReactionPickerId, setShowReactionPickerId] = useState(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);
  const [otherUser, setOtherUser] = useState({});
  const [chatId, setChatId] = useState('');
  const [deletingChat, setDeletingChat] = useState(false);
  const [showChatActions, setShowChatActions] = useState(false);
  const [showProfile, setShowProfile] = useState(showProfileOnLoad);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [socket, setSocket] = useState(null);
  const [isTyping, setIsTyping] = useState(false);
  const [presence, setPresence] = useState('online');
  const [imageError, setImageError] = useState('');
  const [sendingImage, setSendingImage] = useState(false);
  const [sendingDocument, setSendingDocument] = useState(false);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [viewOnceEnabled, setViewOnceEnabled] = useState(false);
  const [openingViewOnceId, setOpeningViewOnceId] = useState(null);
  const [openedViewOnceImage, setOpenedViewOnceImage] = useState(null);
  const [previewDocument, setPreviewDocument] = useState(null);
  const [documentPreviewText, setDocumentPreviewText] = useState('');
  const [documentPreviewLoading, setDocumentPreviewLoading] = useState(false);
  const [documentPreviewError, setDocumentPreviewError] = useState('');
  const { userId } = useParams();
  const navigate = useNavigate();
  const messagesEndRef = useRef(null);
  const messageNodesRef = useRef(new Map());
  const chatActionsRef = useRef(null);
  const typingTimerRef = useRef(null);
  const longPressTimerRef = useRef(null);
  const imageInputRef = useRef(null);
  const documentInputRef = useRef(null);
  const swipeStartRef = useRef(null);

  const token = localStorage.getItem('token');
  const storedUser = JSON.parse(localStorage.getItem('user') || '{}');

  const isDuplicateMessage = (candidate, existing) => {
    if (!candidate || !existing) return false;
    if (candidate._id && existing._id && candidate._id === existing._id) return true;
    return (
      candidate.senderId === existing.senderId &&
      candidate.receiverId === existing.receiverId &&
      candidate.text === existing.text &&
      candidate.imageUrl === existing.imageUrl &&
      candidate.document?.assetId === existing.document?.assetId &&
      candidate.location?.latitude === existing.location?.latitude &&
      candidate.location?.longitude === existing.location?.longitude &&
      (candidate.createdAt || '') === (existing.createdAt || '')
    );
  };
  const getMessagePreview = (message) => (
    message.text ||
    (message.viewOnce ? '📷 View once photo' : '') ||
    (message.imageUrl ? '📷 Photo' : '') ||
    (message.document ? `📄 ${message.document.name}` : '') ||
    (message.location ? '📍 Location shared' : '')
  );
  const getReplyTarget = (message) => ({
    messageId: message._id || '',
    senderId: message.senderId || '',
    senderName: message.senderId === myId ? (storedUser.name || 'You') : (otherUser.name || 'Chat'),
    text: getMessagePreview(message)
  });
  const startReply = (message) => {
    setReplyTarget(getReplyTarget(message));
    setSelectedMessageId(null);
    setShowReactionPickerId(null);
  };

  const scrollToOriginalMessage = (messageId) => {
    if (!messageId) return;
    const messageNode = messageNodesRef.current.get(String(messageId));
    if (!messageNode) return;
    messageNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMessageId(String(messageId));
    window.setTimeout(() => setHighlightedMessageId(null), 1200);
  };

  const handleReactToMessage = (message, emoji) => {
    if (!socket?.connected || !message._id) return;
    socket.emit('react-to-message', { messageId: message._id, emoji });
    setShowReactionPickerId(null);
  };
  const decodedToken = token ? (() => {
    try {
      return JSON.parse(atob(token.split('.')[1]));
    } catch {
      return {};
    }
  })() : {};
  const myId = storedUser?._id || storedUser?.id || decodedToken.user?.id || decodedToken.id || null;
  const storageKey = `cuzzo-chat-${userId}`;

  useEffect(() => {
    if (!showProfileOnLoad || !userId) return;
    setShowProfile(true);
    api.post(`/profile/${userId}/view`).catch((error) => console.error('Could not record profile view:', error));
  }, [showProfileOnLoad, userId]);

  useEffect(() => {
    if (!previewDocument) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setPreviewDocument(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [previewDocument]);

  useEffect(() => {
    if (!previewImage) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setPreviewImage(null);
        setViewOnceEnabled(false);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      URL.revokeObjectURL(previewImage.url);
    };
  }, [previewImage]);

  useEffect(() => {
    if (!openedViewOnceImage) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpenedViewOnceImage(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      URL.revokeObjectURL(openedViewOnceImage.url);
    };
  }, [openedViewOnceImage]);

  useEffect(() => {
    if (!showChatActions) return undefined;
    const handlePointerDown = (event) => {
      if (!chatActionsRef.current?.contains(event.target)) {
        setShowChatActions(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowChatActions(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showChatActions]);

  useEffect(() => {
    if (!showProfile) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setShowProfile(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showProfile]);

  useEffect(() => () => {
    window.clearTimeout(longPressTimerRef.current);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    if (!userId) return;

    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (saved.length) {
        setMessages(saved.map((message) => ({
          ...message,
          isDelivered: message.isDelivered ?? true
        })));
      }
    } catch {
      localStorage.removeItem(storageKey);
    }
  }, [storageKey, userId]);

  useEffect(() => {
    if (!userId) return;
    localStorage.setItem(storageKey, JSON.stringify(messages));
  }, [messages, storageKey, userId]);

  useEffect(() => {
    if (userId) {
      markConversationRead(userId);
    }
  }, [userId]);

  useEffect(() => {
    if (!token || !myId || !userId) return;

    const newSocket = connectSocket(token);
    if (!newSocket) return;
    let active = true;
    setLoadingMessages(true);
    setSocket(newSocket);

    const fetchMessages = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/messages/${userId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        const loadedMessages = (res.data || []).map((msg) => ({
          ...msg,
          senderId: msg.senderId || msg.sender || null,
          receiverId: msg.receiverId || msg.receiver || null,
          text: msg.text || msg.message || '',
          imageUrl: msg.imageUrl || '',
          imageSize: msg.imageSize || 0,
          isDelivered: msg.isDelivered ?? true,
          location: msg.location || null,
          document: msg.document || null
        }));

        setMessages(loadedMessages);
        loadedMessages.forEach((message) => {
          if (
            !message.isDelivered &&
            message.senderId !== myId &&
            message.receiverId === myId &&
            message._id
          ) {
            newSocket.emit('message-delivered', { messageId: message._id });
          }
        });
      } catch (err) {
        if (err.response?.status === 403) {
          setMessages([]);
          localStorage.removeItem(storageKey);
          setImageError(err.response.data?.message || 'You do not have access to this conversation.');
          return;
        }
        console.error('Failed to load chat:', err);
      } finally {
        if (active) setLoadingMessages(false);
      }
    };

    const fetchUser = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/users/all/${userId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setOtherUser(res.data || {});
      } catch (err) {
        console.log('Failed to load user', err);
      }
    };

    const fetchChatId = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/chats`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const currentChat = (res.data || []).find((chat) => chat._id === userId);
        setChatId(currentChat?.chatId || '');
      } catch (err) {
        console.error('Failed to load chat details:', err);
      }
    };

    fetchMessages();
    fetchUser();
    fetchChatId();
    const joinRoom = () => newSocket.emit('join-room', { otherUserId: userId });
    newSocket.on('connect', joinRoom);
    if (newSocket.connected) joinRoom();

    const handleIncomingMessage = (message) => {
      const normalized = {
        ...message,
        senderId: message.senderId || message.sender || null,
        receiverId: message.receiverId || message.receiver || null,
        text: message.text || message.message || '',
        imageUrl: message.imageUrl || '',
        imageSize: message.imageSize || 0,
        isDelivered: message.isDelivered ?? false,
        location: message.location || null,
        document: message.document || null
      };

      const senderIsMe = normalized.senderId === myId;
      const conversationId = senderIsMe ? normalized.receiverId : normalized.senderId;
      if (!senderIsMe && normalized.receiverId === myId && normalized._id) {
        newSocket.emit('message-delivered', { messageId: normalized._id });
      }
      if (conversationId !== userId) return;

      setMessages((prev) => {
        if (prev.some((existing) => isDuplicateMessage(normalized, existing))) {
          return prev;
        }
        return [...prev, normalized];
      });

      const messagePreview = normalized.text
        || (normalized.imageUrl ? '📷 Photo' : '')
        || (normalized.document ? `📄 ${normalized.document.name}` : '')
        || (normalized.location ? '📍 Location shared' : '');
      const messageTime = normalized.createdAt || new Date().toISOString();

      if (!senderIsMe) {
        markConversationRead(conversationId);
        axios.post(`${API_URL}/api/messages/${conversationId}/read`, {}, {
          headers: { Authorization: `Bearer ${token}` }
        }).catch((err) => {
          console.error('Failed to mark received message as read:', err);
        });
      } else {
        setConversationPreview({
          conversationId,
          lastMessageText: messagePreview,
          lastMessageTime: messageTime,
          unreadCount: 0
        });
      }
    };

    newSocket.on('receive-message', handleIncomingMessage);
    const handleMessageReactions = ({ messageId, reactions }) => {
      setMessages((current) => current.map((message) => (
        String(message._id) === String(messageId) ? { ...message, reactions } : message
      )));
    };
    const handleReactionError = ({ message }) => {
      setImageError(message || 'Could not update this reaction.');
    };
    newSocket.on('message-reactions-updated', handleMessageReactions);
    newSocket.on('reaction-error', handleReactionError);
    const handleMessageStatus = ({ messageId, isDelivered }) => {
      if (!messageId) return;
      setMessages((current) => current.map((message) => (
        message._id === messageId ? { ...message, isDelivered: Boolean(isDelivered) } : message
      )));
    };
    const handleMessageRead = ({ readerId }) => {
      if (readerId !== userId) return;
      setMessages((current) => current.map((message) => (
        message.senderId === myId && message.receiverId === readerId
          ? { ...message, isRead: true }
          : message
      )));
    };
    const handleViewOnceUpdated = ({ messageId, viewOnceStatus, viewOnceViewedAt }) => {
      if (!messageId) return;
      setMessages((current) => current.map((message) => (
        String(message._id) === String(messageId)
          ? {
              ...message,
              viewOnceStatus,
              ...(viewOnceViewedAt ? { viewOnceViewedAt } : {}),
              ...(viewOnceStatus !== 'available' ? { viewOncePreview: '' } : {})
            }
          : message
      )));
    };
    newSocket.on('message-status', handleMessageStatus);
    newSocket.on('message-read', handleMessageRead);
    newSocket.on('view-once-updated', handleViewOnceUpdated);
    const handleMessageError = ({ message }) => {
      setImageError(message || 'Message could not be sent.');
      setSendingImage(false);
      setSendingDocument(false);
    };
    const handleChatError = ({ message } = {}) => {
      setImageError(message || 'You do not have access to this conversation.');
    };
    const handleSocketConnectionError = () => {
      setImageError('Unable to securely connect to chat. Please sign in again.');
    };
    newSocket.on('message-error', handleMessageError);
    newSocket.on('chat-error', handleChatError);
    newSocket.on('connect_error', handleSocketConnectionError);

    const handleTyping = ({ userId: typingUserId }) => {
      if (typingUserId !== myId) {
        setIsTyping(true);
        setPresence('typing');
      }
    };
    newSocket.on('typing', handleTyping);

    const handleStopTyping = ({ userId: typingUserId }) => {
      if (typingUserId !== myId) {
        setIsTyping(false);
        setPresence('online');
      }
    };
    newSocket.on('stop-typing', handleStopTyping);

    return () => {
      active = false;
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      newSocket.off('receive-message', handleIncomingMessage);
      newSocket.off('message-reactions-updated', handleMessageReactions);
      newSocket.off('reaction-error', handleReactionError);
      newSocket.off('message-status', handleMessageStatus);
      newSocket.off('message-read', handleMessageRead);
      newSocket.off('view-once-updated', handleViewOnceUpdated);
      newSocket.off('connect', joinRoom);
      newSocket.emit('leave-room', { otherUserId: userId });
      newSocket.off('message-error', handleMessageError);
      newSocket.off('chat-error', handleChatError);
      newSocket.off('connect_error', handleSocketConnectionError);
      newSocket.off('typing', handleTyping);
      newSocket.off('stop-typing', handleStopTyping);
    };
  }, [userId, token, myId]);

  const handleImageSelection = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowAttachmentMenu(false);
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      setImageError('Choose an image no larger than 5 MB.');
      return;
    }
    setImageError('');
    setViewOnceEnabled(false);
    setPreviewImage({ file, url: URL.createObjectURL(file) });
  };

  const handleSendImage = async () => {
    if (!previewImage || sendingImage) return;
    if (!socket?.connected || !myId || !userId) {
      setImageError('Chat is still connecting. Please try again in a moment.');
      return;
    }
    if (viewOnceEnabled && !['image/jpeg', 'image/png', 'image/webp'].includes(previewImage.file.type)) {
      setImageError('View Once supports JPEG, PNG, and WebP images.');
      return;
    }

    setImageError('');
    setSendingImage(true);
    try {
      const uploadData = new FormData();
      uploadData.append('image', previewImage.file);
      const uploadUrl = viewOnceEnabled
        ? `${API_URL}/api/chats/upload-view-once`
        : `${API_URL}/api/chats/upload-image`;
      const response = await axios.post(uploadUrl, uploadData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!socket.connected) {
        throw new Error('Chat disconnected before the image could be sent. Please try again.');
      }

      const viewOncePreview = viewOnceEnabled
        ? await createViewOncePreview(previewImage.url)
        : '';
      if (viewOnceEnabled && !response.data?.assetId) {
        throw new Error('The private image upload did not return an asset identifier.');
      }
      if (!viewOnceEnabled && !response.data?.imageUrl) {
        throw new Error('The image upload did not return a URL.');
      }
      const messageData = {
        receiver: userId,
        text: newMessage.trim(),
        ...(viewOnceEnabled ? {
          viewOnce: true,
          viewOnceAssetId: response.data.assetId,
          viewOnceMimeType: response.data.mimeType,
          viewOncePreview
        } : { imageUrl: response.data.imageUrl }),
        imageSize: response.data.imageSize,
        ...(replyTarget ? { replyTo: replyTarget } : {})
      };

      socket.emit('send-message', messageData);
      setSendingImage(false);
      setConversationPreview({
        conversationId: userId,
        lastMessageText: messageData.text || (viewOnceEnabled ? '📷 View once photo' : '📷 Photo'),
        lastMessageTime: new Date().toISOString(),
        unreadCount: 0
      });
      markConversationRead(userId);
      setNewMessage('');
      setReplyTarget(null);
      setPresence('online');
      setPreviewImage(null);
      setViewOnceEnabled(false);
    } catch (err) {
      setImageError(err.response?.data?.message || err.message || 'Image could not be sent.');
      setSendingImage(false);
    }
  };

  const handleOpenViewOnce = async (message) => {
    if (!message._id || !token || openingViewOnceId) return;
    setOpeningViewOnceId(String(message._id));
    setImageError('');
    try {
      const response = await axios.get(
        `${API_URL}/api/messages/${message._id}/view-once/image`,
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: 'blob'
        }
      );
      setOpenedViewOnceImage({
        messageId: String(message._id),
        url: URL.createObjectURL(response.data)
      });
      setMessages((current) => current.map((item) => (
        String(item._id) === String(message._id)
          ? { ...item, viewOnceStatus: 'viewed', viewOnceViewedAt: new Date().toISOString(), viewOncePreview: '' }
          : item
      )));
    } catch (error) {
      let responseData = error.response?.data;
      if (responseData instanceof Blob) {
        const body = await responseData.text();
        try {
          responseData = JSON.parse(body);
        } catch {
          responseData = { message: body };
        }
      }
      const status = responseData?.viewOnceStatus
        || (error.response?.status === 410 ? 'expired' : '');
      if (status) {
        setMessages((current) => current.map((item) => (
          String(item._id) === String(message._id)
            ? { ...item, viewOnceStatus: status, viewOncePreview: '' }
            : item
        )));
      } else {
        setImageError(responseData?.message || error.message || 'Could not open this photo.');
      }
    } finally {
      setOpeningViewOnceId(null);
    }
  };

  const handleDocumentSelection = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowAttachmentMenu(false);
    if (!file) return;

    const allowedExtensions = new Set([
      'pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'csv',
      'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'odp'
    ]);
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!extension || !allowedExtensions.has(extension)) {
      setImageError('Choose a supported PDF, Office, or text document.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setImageError('Documents must be 15 MB or smaller.');
      return;
    }
    if (!socket?.connected || !myId || !userId) {
      setImageError('Chat is still connecting. Please try again in a moment.');
      return;
    }

    setImageError('');
    setSendingDocument(true);
    try {
      const uploadData = new FormData();
      uploadData.append('document', file);
      const response = await axios.post(`${API_URL}/api/chats/upload-document`, uploadData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!socket.connected) {
        throw new Error('Chat disconnected before the document could be sent. Please try again.');
      }

      const document = response.data;
      if (!document?.assetId) throw new Error('The document upload did not return an ID.');
      await new Promise((resolve, reject) => {
        socket.timeout(10000).emit('send-message', {
          receiver: userId,
          text: '',
          document,
          ...(replyTarget ? { replyTo: replyTarget } : {})
        }, (error, result) => {
          if (error) reject(new Error('The document message could not be confirmed.'));
          else if (result?.error) reject(new Error(result.error));
          else resolve(result);
        });
      });
      setSendingDocument(false);
      setConversationPreview({
        conversationId: userId,
        lastMessageText: `📄 ${document.name}`,
        lastMessageTime: new Date().toISOString(),
        unreadCount: 0
      });
      markConversationRead(userId);
      setReplyTarget(null);
    } catch (err) {
      setImageError(err.response?.data?.message || err.message || 'Document could not be sent.');
      setSendingDocument(false);
    }
  };

  const handleShareLocation = () => {
    setShowAttachmentMenu(false);
    setImageError('');
    if (!navigator.geolocation) {
      setImageError('Location sharing is not available in this browser.');
      return;
    }
    if (!socket?.connected || !myId || !userId) {
      setImageError('Chat is still connecting. Please try again in a moment.');
      return;
    }

    setSharingLocation(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!socket.connected) {
          setImageError('Chat disconnected before your location could be shared.');
          setSharingLocation(false);
          return;
        }

        const messageData = {
          receiver: userId,
          text: '',
          location: {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy
          },
          ...(replyTarget ? { replyTo: replyTarget } : {})
        };
        socket.emit('send-message', messageData);
        setConversationPreview({
          conversationId: userId,
          lastMessageText: '📍 Location shared',
          lastMessageTime: new Date().toISOString(),
          unreadCount: 0
        });
        markConversationRead(userId);
        setReplyTarget(null);
        setSharingLocation(false);
      },
      (error) => {
        setImageError(error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied.'
          : 'Could not get your location. Please try again.');
        setSharingLocation(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleDownloadFile = async (fileUrl, fileName) => {
    try {
      const extension = fileUrl.match(/\.(jpe?g|png|webp)(?:$|\?)/i)?.[1] || 'jpg';
      let downloadUrl = fileUrl;
      if (fileUrl.includes('/image/upload/')) {
        downloadUrl = fileUrl.replace('/image/upload/', '/image/upload/fl_attachment/');
      } else if (fileUrl.includes('/raw/upload/')) {
        downloadUrl = fileUrl.replace('/raw/upload/', '/raw/upload/fl_attachment/');
      } else {
        const response = await axios.get(fileUrl, { responseType: 'blob' });
        downloadUrl = URL.createObjectURL(response.data);
      }

      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = fileName || `cuzzo-photo-${Date.now()}.${extension}`;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (downloadUrl.startsWith('blob:')) {
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      }
    } catch (err) {
      setImageError(err.message || 'Could not download this file.');
    }
  };

  const documentError = (error) => error.response?.status === 410
    ? 'This older document is unavailable. Please ask the sender to resend it.'
    : 'This document could not be accessed. Please try again.';

  const fetchDocument = (messageId, responseType) => axios.get(
    `${API_URL}/api/chats/messages/${encodeURIComponent(messageId)}/document`,
    { headers: { Authorization: `Bearer ${token}` }, responseType }
  );

  const handleDownloadDocument = async (file, messageId) => {
    try {
      const response = await fetchDocument(messageId, 'blob');
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setImageError(documentError(error));
    }
  };

  const handlePreviewDocument = async (document, messageId) => {
    setPreviewDocument({ ...document, messageId });
    setDocumentPreviewText('');
    setDocumentPreviewError('');

    const extension = document.name.split('.').pop()?.toLowerCase();
    if (extension !== 'txt' && extension !== 'csv') {
      setDocumentPreviewLoading(false);
      return;
    }

    setDocumentPreviewLoading(true);
    try {
      const response = await fetchDocument(messageId, 'text');
      setDocumentPreviewText(String(response.data).slice(0, 100000));
    } catch (err) {
      setDocumentPreviewError(documentError(err));
    } finally {
      setDocumentPreviewLoading(false);
    }
  };

  const handleSend = () => {
    if (!newMessage.trim() || !socket || !myId || !userId) return;

    const messageData = {
      receiver: userId,
      text: newMessage.trim(),
      ...(replyTarget ? { replyTo: replyTarget } : {})
    };

    socket.emit('send-message', messageData);
    socket.emit('stop-typing', { otherUserId: userId });
    setConversationPreview({
      conversationId: userId,
      lastMessageText: messageData.text,
      lastMessageTime: new Date().toISOString(),
      unreadCount: 0
    });
    markConversationRead(userId);
    setNewMessage('');
    setReplyTarget(null);
    setIsTyping(false);
    setPresence('online');
  };

  const handleTyping = (e) => {
    setNewMessage(e.target.value);

    if (!socket || !myId || !userId) return;

    socket.emit('typing', { otherUserId: userId });

    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    typingTimerRef.current = setTimeout(() => {
      socket.emit('stop-typing', { otherUserId: userId });
    }, 1400);
  };

  const handleDeleteChat = async () => {
    if (!chatId || deletingChat) return;

    setDeletingChat(true);
    try {
      await axios.delete(`${API_URL}/api/chats/${chatId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      localStorage.removeItem(storageKey);
      clearConversation(userId);
      navigate('/chats');
    } catch (err) {
      setImageError(err.response?.data?.message || 'Could not delete this chat.');
      setDeletingChat(false);
    }
  };

  const closeImagePreview = () => {
    if (sendingImage) return;
    setPreviewImage(null);
    setViewOnceEnabled(false);
  };

  return (
    <div className="chat-page">
      <div className="chat-header">
        <button className="back-btn" onClick={() => navigate('/matches')}>
          ←
        </button>
        <img
          src={getProfileImage(otherUser.profilePic, otherUser.name || 'Chat')}
          alt={otherUser.name || 'Chat'}
          className="chat-profile-pic"
        />
        <div className="chat-header-info">
          <h2>{otherUser.name || 'Chat'}</h2>
          {otherUser.preferences?.showOnlineStatus !== false && (
            <p className="status">
              <span className={`status-dot ${presence === 'typing' ? 'typing' : 'online'}`} />
              {presence === 'typing' ? 'typing…' : 'Online now'}
            </p>
          )}
        </div>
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
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setShowChatActions(false);
                  setShowProfile(true);
                  api.post(`/profile/${userId}/view`).catch((error) => {
                    console.error('Could not record profile view:', error);
                  });
                }}
              >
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

      <div className="chat-messages">
        <FunLoading active={loadingMessages} kind="chat" />
        {messages.length === 0 ? (
          <div className="empty-state">
            <p>No messages yet.</p>
            <span>Start the conversation with a friendly hello ✨</span>
          </div>
        ) : (
          messages.map((msg, i) => {
            const messageId = msg._id || `${msg.senderId}-${msg.createdAt}-${i}`;
            const senderIsMe = msg.senderId === myId;
            const senderName = senderIsMe
              ? `You · ${storedUser.name || 'Me'}`
              : otherUser.name || 'Match';
            const reactionGroups = groupMessageReactions(msg.reactions, myId);
            return (
            <div
              key={messageId}
              ref={(node) => {
                if (node) messageNodesRef.current.set(String(messageId), node);
                else messageNodesRef.current.delete(String(messageId));
              }}
              data-message-id={messageId}
              className={`message-bubble ${senderIsMe ? 'me' : 'them'} ${selectedMessageId === messageId || showReactionPickerId === messageId ? 'is-selected' : ''} ${highlightedMessageId === String(messageId) ? 'is-highlighted' : ''}`}
              onClick={(event) => {
                if (event.target.closest('button, a')) return;
                setSelectedMessageId((selected) => selected === messageId ? null : messageId);
                setShowReactionPickerId(null);
              }}
              onTouchStart={(event) => {
                const touch = event.touches[0];
                swipeStartRef.current = { messageId, x: touch.clientX, y: touch.clientY };
                window.clearTimeout(longPressTimerRef.current);
                longPressTimerRef.current = window.setTimeout(() => {
                  setSelectedMessageId(messageId);
                  setShowReactionPickerId(messageId);
                }, 500);
              }}
              onTouchMove={(event) => {
                const start = swipeStartRef.current;
                const touch = event.touches[0];
                if (start && (
                  Math.abs(touch.clientX - start.x) > 12 ||
                  Math.abs(touch.clientY - start.y) > 12
                )) {
                  window.clearTimeout(longPressTimerRef.current);
                }
              }}
              onTouchEnd={(event) => {
                const start = swipeStartRef.current;
                const touch = event.changedTouches[0];
                swipeStartRef.current = null;
                window.clearTimeout(longPressTimerRef.current);
                const deltaX = touch.clientX - (start?.x ?? touch.clientX);
                if (
                  start?.messageId === messageId &&
                  deltaX > 50 &&
                  deltaX > Math.abs(touch.clientY - start.y) * 1.2
                ) {
                  startReply(msg);
                }
              }}
              onTouchCancel={() => {
                swipeStartRef.current = null;
                window.clearTimeout(longPressTimerRef.current);
              }}
            >
              <span className="message-sender-label">{senderName}</span>
              {msg.replyTo && (
                <button
                  type="button"
                  className="message-reply-quote"
                  onClick={(event) => {
                    event.stopPropagation();
                    scrollToOriginalMessage(msg.replyTo.messageId);
                  }}
                  aria-label={`Jump to message from ${msg.replyTo.senderName || 'user'}`}
                >
                  <strong>{msg.replyTo.senderName || 'Message'}</strong>
                  <span>{msg.replyTo.text || 'Attachment'}</span>
                </button>
              )}
              {msg.viewOnce && (
                <div className="view-once-message">
                  {msg.viewOnceStatus === 'available' ? (
                    <div className="view-once-card">
                      {msg.viewOncePreview && (
                        <img className="view-once-blurred-image" src={msg.viewOncePreview} alt="" />
                      )}
                      <span className="view-once-badge" aria-label="View Once">1</span>
                      {senderIsMe ? (
                        <span className="view-once-overlay">View Once</span>
                      ) : (
                        <button
                          type="button"
                          className="view-once-overlay"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleOpenViewOnce(msg);
                          }}
                          disabled={openingViewOnceId === String(msg._id)}
                          aria-label="Tap to view photo once"
                        >
                          <Eye size={16} aria-hidden="true" />
                          {openingViewOnceId === String(msg._id) ? 'Opening…' : 'Tap to view'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="view-once-expired">
                      <span className="view-once-badge" aria-hidden="true">1</span>
                      {msg.viewOnceStatus === 'viewed' ? 'Photo viewed' : 'Photo expired'}
                    </div>
                  )}
                </div>
              )}
              {msg.imageUrl && !msg.viewOnce && (
                <>
                  <img className="chat-sent-image" src={msg.imageUrl} alt="Shared in chat" />
                  <div className="chat-image-actions">
                    <span>{formatImageSize(msg.imageSize)}</span>
                    <button type="button" onClick={() => handleDownloadFile(msg.imageUrl)}>
                      <Download size={14} aria-hidden="true" />
                      Download
                    </button>
                  </div>
                </>
              )}
              {msg.document && (
                <div className="chat-document-card">
                  <div className="chat-document-info">
                    <FileText size={22} aria-hidden="true" />
                    <div>
                      <strong>{msg.document.name}</strong>
                      <span>{formatImageSize(msg.document.size)}</span>
                    </div>
                  </div>
                  <div className="chat-document-actions">
                    <button type="button" onClick={() => handlePreviewDocument(msg.document, msg._id)}>
                      <Eye size={14} aria-hidden="true" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadDocument(msg.document, msg._id)}
                    >
                      <Download size={14} aria-hidden="true" />
                      Download
                    </button>
                  </div>
                </div>
              )}
              {Number.isFinite(msg.location?.latitude) && Number.isFinite(msg.location?.longitude) && (
                <div className="chat-location-card">
                  <p><MapPin size={16} aria-hidden="true" /> Location shared</p>
                  <a
                    href={`https://www.google.com/maps?q=${msg.location.latitude},${msg.location.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open map
                  </a>
                </div>
              )}
              {msg.text && (
                <p>
                  {parseChatText(msg.text).map((segment, segmentIndex) => (
                    segment.type === 'link'
                      ? (
                        <a
                          key={`${messageId}-link-${segmentIndex}`}
                          className="chat-message-link"
                          href={segment.value}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {segment.value}
                        </a>
                      )
                      : segment.value
                  ))}
                </p>
              )}
              <span className="time">
                {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}
                {senderIsMe && (
                  <span
                    className={`message-delivery-status ${msg.isRead ? 'read' : msg.isDelivered ? 'delivered' : 'sent'}`}
                    role="img"
                    aria-label={msg.isRead ? 'Read' : msg.isDelivered ? 'Delivered' : 'Sent'}
                    title={msg.isRead ? 'Read' : msg.isDelivered ? 'Delivered' : 'Sent'}
                  >
                    {msg.isDelivered || msg.isRead ? '✓✓' : '✓'}
                  </span>
                )}
              </span>
              <div className="message-action-bar" onClick={(event) => event.stopPropagation()}>
                <button
                  type="button"
                  className="message-reply-action"
                  onClick={(event) => {
                    event.stopPropagation();
                    startReply(msg);
                  }}
                  aria-label="Reply to this message"
                >
                  <Reply size={14} aria-hidden="true" />
                  Reply
                </button>
                <button
                  type="button"
                  className="message-reaction-action"
                  onClick={() => setShowReactionPickerId((current) => current === messageId ? null : messageId)}
                  aria-label="Add reaction"
                  aria-expanded={showReactionPickerId === messageId}
                >
                  <Smile size={16} aria-hidden="true" />
                </button>
                {showReactionPickerId === messageId && (
                  <div className="message-reaction-picker" aria-label="Choose a reaction">
                    {MESSAGE_REACTIONS.map((emoji) => (
                      <button
                        type="button"
                        key={emoji}
                        onClick={() => handleReactToMessage(msg, emoji)}
                        aria-label={`React ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {reactionGroups.length > 0 && (
                <div className="message-reactions" onClick={(event) => event.stopPropagation()}>
                  {reactionGroups.map((reaction) => (
                    <button
                      type="button"
                      key={reaction.emoji}
                      className={reaction.selected ? 'is-selected' : ''}
                      onClick={() => handleReactToMessage(msg, reaction.emoji)}
                      aria-label={`${reaction.emoji}, ${reaction.count} reactions`}
                      aria-pressed={reaction.selected}
                    >
                      <span>{reaction.emoji}</span>
                      <span>{reaction.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            );
          })
        )}

        {isTyping && (
          <div className="message-bubble them typing-pill">
            <p>
              <span />
              <span />
              <span />
            </p>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {imageError && <p className="chat-action-error" role="alert">{imageError}</p>}
      <div className="chat-input-area">
        {replyTarget && (
          <div className="chat-reply-composer">
            <div>
              <strong>Replying to {replyTarget.senderName}</strong>
              <span>{replyTarget.text || 'Attachment'}</span>
            </div>
            <button type="button" onClick={() => setReplyTarget(null)} aria-label="Cancel reply">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="chat-attachment-control">
          <button
            type="button"
            className="chat-add-image-btn"
            onClick={() => setShowAttachmentMenu((show) => !show)}
            disabled={sendingImage || sendingDocument || sharingLocation || !socket?.connected}
            aria-label="Open attachment options"
            aria-expanded={showAttachmentMenu}
            title="Attachments"
          >
            <Plus size={22} />
          </button>
          {showAttachmentMenu && (
            <div className="chat-attachment-menu">
              <button type="button" onClick={() => imageInputRef.current?.click()}>
                <Image size={17} aria-hidden="true" />
                Send a picture
              </button>
              <button type="button" onClick={() => documentInputRef.current?.click()}>
                <FileText size={17} aria-hidden="true" />
                Send a document
              </button>
              <button type="button" onClick={handleShareLocation} disabled={sharingLocation}>
                <MapPin size={17} aria-hidden="true" />
                {sharingLocation ? 'Getting location…' : 'Share location'}
              </button>
            </div>
          )}
        </div>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageSelection}
          hidden
        />
        <input
          ref={documentInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.odt,.rtf,.txt,.csv,.xls,.xlsx,.ods,.ppt,.pptx,.odp"
          onChange={handleDocumentSelection}
          hidden
        />
        <input
          value={newMessage}
          onChange={handleTyping}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          onBlur={() => socket?.emit('stop-typing', { otherUserId: userId })}
          placeholder="Write a message..."
        />
        <button onClick={handleSend} disabled={sendingImage || sendingDocument}>
          {sendingImage || sendingDocument ? 'Sending…' : 'Send'}
        </button>
      </div>
      {previewImage && (
        <div
          className="image-preview-backdrop"
          onClick={closeImagePreview}
        >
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
                <span>{formatImageSize(previewImage.file.size)}</span>
              </div>
              <button type="button" onClick={closeImagePreview} aria-label="Close preview" disabled={sendingImage}>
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
                    disabled={sendingImage}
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
              <button type="button" onClick={closeImagePreview} disabled={sendingImage}>Cancel</button>
              <button type="button" onClick={handleSendImage} disabled={sendingImage}>
                {sendingImage ? 'Sending…' : 'Send photo'}
              </button>
            </footer>
          </section>
        </div>
      )}
      {openedViewOnceImage && (
        <div
          className="view-once-preview-backdrop"
          onClick={() => setOpenedViewOnceImage(null)}
        >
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
                <span>{formatImageSize(previewDocument.size)}</span>
              </div>
              <button type="button" onClick={() => setPreviewDocument(null)} aria-label="Close preview">
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            {previewDocument.name.toLowerCase().endsWith('.txt') || previewDocument.name.toLowerCase().endsWith('.csv') ? (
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
              <button type="button" onClick={() => handleDownloadDocument(previewDocument, previewDocument.messageId)}>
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

export default Chat;
