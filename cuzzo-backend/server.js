import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

import User from './models/User.js';
import Swipe from './models/Swipe.js';
import Match from './models/Match.js';
import Chat from './models/Chat.js';
import Message from './models/Message.js';
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import uploadRoutes from './routes/upload.js';
import upload from './middleware/upload.js';
import documentUpload from './middleware/documentUpload.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsPath = path.join(__dirname, 'uploads');

dotenv.config({ path: path.join(__dirname, '.env') });
const app = express();
const PUBLIC_PROFILE_FIELDS = 'name age location country state bio aboutMe gender lookingFor profilePic photos';
const PORT = Number(process.env.PORT) || 5000;

const markConversationMessagesRead = (myId, otherId, roomId) => Message.updateMany(
  { room: roomId, sender: otherId, receiver: myId, isRead: false },
  { $set: { isRead: true } }
);

const hasConversationAccess = async (userId, otherUserId) => {
  if (
    typeof userId !== 'string' ||
    typeof otherUserId !== 'string' ||
    !mongoose.Types.ObjectId.isValid(userId) ||
    !mongoose.Types.ObjectId.isValid(otherUserId) ||
    userId === otherUserId
  ) {
    return false;
  }

  return Boolean(await Match.exists({ users: { $all: [userId, otherUserId] } }));
};

const getConversationRoomId = (userId, otherUserId) => [userId, otherUserId].sort().join('_');

// 1. MIDDLEWARE
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(uploadsPath));

// 2. AUTH MIDDLEWARE
const verifyToken = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "No token" });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = decoded.user || decoded;
    if (!user.id) return res.status(401).json({ message: "Invalid token" });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
};

// 3. ROUTES

// AUTH
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/upload', uploadRoutes);

// GET ALL USERS TO SWIPE
app.get('/api/users', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const swiped = await Swipe.find({ swiper: myId }).select('swiped');
    const swipedIds = swiped.map(s => s.swiped);

    const users = await User.find({
      _id: { $ne: myId, $nin: swipedIds }
    }).select(PUBLIC_PROFILE_FIELDS);
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET SINGLE USER FOR CHAT HEADER
app.get('/api/users/all/:id', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('name profilePic');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST SWIPE + CHECK FOR MATCH
app.post('/api/swipe', verifyToken, async (req, res) => {
  try {
    const { likedUserId, type } = req.body;
    const myId = req.user.id;

    if (myId === likedUserId) return res.status(400).json({ message: "Can't swipe yourself" });

    await Swipe.findOneAndUpdate(
      { swiper: myId, swiped: likedUserId },
      { type },
      { upsert: true, returnDocument: 'after' }
    );

    if (type === 'like') {
      const mutualSwipe = await Swipe.findOne({
        swiper: likedUserId,
        swiped: myId,
        type: 'like'
      });

      if (mutualSwipe) {
        let match = await Match.findOne({ users: { $all: [myId, likedUserId] } });
        if (!match) {
          match = await Match.create({ users: [myId, likedUserId] });
        }
        const matchedUser = await User.findById(likedUserId).select(PUBLIC_PROFILE_FIELDS);
        return res.status(200).json({
          match: true,
          message: "It's a Match!",
          matchedUser
        });
      }
    }
    res.status(200).json({ match: false, message: "Swipe saved" });

  } catch (err) {
    console.log(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET ALL MATCHES
app.get('/api/matches', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const matches = await Match.find({ users: myId }).populate('users', PUBLIC_PROFILE_FIELDS);
    const matchedUsers = matches.map(match =>
      match.users.find(user => user._id.toString()!== myId)
    );
    res.json(matchedUsers);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// START CHAT / CREATE CHAT HISTORY
app.post('/api/chats/start', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const otherUserId = req.body?.otherUserId;

    if (typeof otherUserId !== 'string' || !mongoose.Types.ObjectId.isValid(otherUserId)) {
      return res.status(400).json({ message: 'Invalid conversation user' });
    }
    if (!(await hasConversationAccess(myId, otherUserId))) {
      return res.status(403).json({ message: 'You can only chat with a match.' });
    }

    let chat = await Chat.findOne({ participants: { $all: [myId, otherUserId] } });
    if (!chat) {
      chat = await Chat.create({ participants: [myId, otherUserId] });
    }
    res.json(chat);
  } catch (err) {
    console.error('Failed to start chat:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

app.post('/api/chats/upload-image', verifyToken, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No image uploaded' });

  const imageUrl = req.file.path && /^https?:\/\//i.test(req.file.path)
    ? req.file.path
    : req.file.secure_url || req.file.url || (
      req.file.filename
        ? `${process.env.PUBLIC_API_URL?.replace(/\/$/, '') || `${req.protocol}://${req.get('host')}`}/uploads/${encodeURIComponent(req.file.filename)}`
        : ''
    );

  if (!imageUrl) return res.status(500).json({ message: 'Could not create an image URL' });
  res.json({ imageUrl, imageSize: req.file.size });
});

app.post('/api/chats/upload-document', verifyToken, documentUpload.single('document'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'No document uploaded' });

  const documentUrl = req.file.path && /^https?:\/\//i.test(req.file.path)
    ? req.file.path
    : req.file.secure_url || req.file.url || (
      req.file.filename
        ? `${process.env.PUBLIC_API_URL?.replace(/\/$/, '') || `${req.protocol}://${req.get('host')}`}/uploads/chat-documents/${encodeURIComponent(req.file.filename)}`
        : ''
    );

  if (!documentUrl) return res.status(500).json({ message: 'Could not create a document URL' });
  res.json({
    url: documentUrl,
    name: req.file.originalname,
    size: req.file.size,
    mimeType: req.file.mimetype || ''
  });
});

// GET ALL CHATS FOR NAVBAR
app.get('/api/chats', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const matches = await Match.find({ users: myId }).select('users').lean();
    const matchedUserIds = matches
      .map((match) => match.users.find((userId) => userId.toString() !== myId)?.toString())
      .filter(Boolean);
    const chats = matchedUserIds.length
      ? await Chat.find({
          $and: [
            { participants: myId },
            { participants: { $in: matchedUserIds } }
          ]
        })
        .populate('participants', 'name profilePic')
        .sort({ lastMessageTime: -1 })
      : [];

    const unreadBySender = matchedUserIds.length ? await Message.aggregate([
      {
        $match: {
          receiver: new mongoose.Types.ObjectId(myId),
          sender: { $in: matchedUserIds.map((id) => new mongoose.Types.ObjectId(id)) },
          isRead: false
        }
      },
      { $group: { _id: '$sender', unreadCount: { $sum: 1 } } }
    ]) : [];
    const unreadCounts = new Map(
      unreadBySender.map(({ _id, unreadCount }) => [_id?.toString(), unreadCount])
    );

    const formattedChats = chats.map((chat) => {
      const otherUser = chat.participants.find((participant) => participant._id.toString() !== myId);
      const otherUserId = otherUser?._id.toString();
      return {
        _id: otherUser?._id,
        name: otherUser?.name || 'Match',
        profilePic: otherUser?.profilePic,
        lastMessage: {
          text: chat.lastMessage || "It's a Match! Say hi 👋",
          sender: chat.lastMessageSender?.toString() || ''
        },
        lastMessageTime: chat.lastMessageTime,
        unreadCount: unreadCounts.get(otherUserId) || 0
      };
    });
    res.json(formattedChats.filter((chat) => chat._id));
  } catch (err) {
    console.error('Failed to load chats:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET MESSAGES FOR A CHAT
app.get('/api/messages/:userId', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const otherId = req.params.userId;
    if (!mongoose.Types.ObjectId.isValid(otherId)) {
      return res.status(400).json({ message: 'Invalid conversation user' });
    }
    if (!(await hasConversationAccess(myId, otherId))) {
      return res.status(403).json({ message: 'You do not have access to this conversation.' });
    }
    const roomId = getConversationRoomId(myId, otherId);
    await markConversationMessagesRead(myId, otherId, roomId);
    const messages = await Message.find({ room: roomId }).sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) {
    console.error('Failed to load messages:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

app.post('/api/messages/:userId/read', verifyToken, async (req, res) => {
  try {
    const myId = req.user.id;
    const otherId = req.params.userId;
    if (!mongoose.Types.ObjectId.isValid(otherId)) {
      return res.status(400).json({ message: 'Invalid conversation user' });
    }
    if (!(await hasConversationAccess(myId, otherId))) {
      return res.status(403).json({ message: 'You do not have access to this conversation.' });
    }
    const roomId = getConversationRoomId(myId, otherId);
    const result = await markConversationMessagesRead(myId, otherId, roomId);
    res.json({ markedRead: result.modifiedCount });
  } catch (err) {
    console.error('Failed to mark conversation as read:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// RESET SWIPES
app.post('/api/users/reset-swipes', verifyToken, async (req, res) => {
  try {
    await Swipe.deleteMany({ swiper: req.user.id });
    res.json({ message: "Swipes reset" });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

app.get('/', (req, res) => {
  res.send('Cuzzo API is running 🔥');
});

app.use((err, req, res, next) => {
  if (err?.name === 'MulterError') {
    const isDocumentUpload = req.path.includes('upload-document');
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? isDocumentUpload ? 'Documents must be 15 MB or smaller' : 'Each image must be 5 MB or smaller'
      : err.code === 'LIMIT_UNEXPECTED_FILE'
        ? isDocumentUpload ? 'Unsupported document format' : 'Only image files are accepted'
        : 'Invalid upload';
    return res.status(400).json({ message });
  }

  console.error('Unhandled express error:', err);
  res.status(500).json({ message: err.message || 'Server error' });
});

// 4. SOCKET.IO SETUP
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" }
});

const connectedUsers = new Map();

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token !== 'string' || !token) {
    return next(new Error('Authentication required'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded?.user?.id;
    if (typeof userId !== 'string' || !mongoose.Types.ObjectId.isValid(userId)) {
      return next(new Error('Invalid authentication'));
    }

    socket.data.userId = userId;
    next();
  } catch {
    next(new Error('Invalid authentication'));
  }
});

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  connectedUsers.set(socket.data.userId, socket.id);
  socket.data.joinedRooms = new Set();

  socket.on('join-room', async (payload = {}) => {
    try {
      const otherUserId = payload?.otherUserId;
      const userId = socket.data.userId;
      if (!(await hasConversationAccess(userId, otherUserId))) {
        socket.emit('chat-error', { message: 'You do not have access to this conversation.' });
        return;
      }

      const roomId = getConversationRoomId(userId, otherUserId);
      socket.join(roomId);
      socket.data.joinedRooms.add(roomId);
    } catch (error) {
      console.error('Failed to authorize socket room:', error);
      socket.emit('chat-error', { message: 'Could not open this conversation.' });
    }
  });

  socket.on('send-message', async (data) => {
    try {
      if (!data || typeof data !== 'object') {
        socket.emit('message-error', { message: 'Missing message details' });
        return;
      }

      const senderId = socket.data.userId;
      const receiverId = typeof data.receiver === 'string'
        ? data.receiver
        : typeof data.receiverId === 'string' ? data.receiverId : '';
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      const imageUrl = typeof data.imageUrl === 'string' && /^https?:\/\//i.test(data.imageUrl)
        ? data.imageUrl.slice(0, 2048)
        : '';
      const imageSize = Number.isFinite(data.imageSize) && data.imageSize > 0 ? data.imageSize : 0;
      const locationData = data.location;
      const location = locationData &&
        Number.isFinite(locationData.latitude) &&
        locationData.latitude >= -90 && locationData.latitude <= 90 &&
        Number.isFinite(locationData.longitude) &&
        locationData.longitude >= -180 && locationData.longitude <= 180
        ? {
            latitude: locationData.latitude,
            longitude: locationData.longitude,
            ...(Number.isFinite(locationData.accuracy) && locationData.accuracy >= 0
              ? { accuracy: locationData.accuracy }
              : {})
          }
        : null;
      const documentData = data.document;
      const document = documentData &&
        typeof documentData.url === 'string' &&
        /^https?:\/\//i.test(documentData.url) &&
        typeof documentData.name === 'string' &&
        Number.isFinite(documentData.size) &&
        documentData.size >= 0
        ? {
            url: documentData.url,
            name: documentData.name.slice(0, 255),
            size: documentData.size,
            mimeType: typeof documentData.mimeType === 'string' ? documentData.mimeType.slice(0, 120) : ''
          }
        : null;
      const replyData = data.replyTo;
      const replyTo = replyData && typeof replyData === 'object'
        ? {
            messageId: typeof replyData.messageId === 'string' ? replyData.messageId.slice(0, 100) : '',
            senderId: typeof replyData.senderId === 'string' ? replyData.senderId.slice(0, 100) : '',
            senderName: typeof replyData.senderName === 'string' ? replyData.senderName.slice(0, 100) : '',
            text: typeof replyData.text === 'string' ? replyData.text.slice(0, 500) : ''
          }
        : null;
      const room = getConversationRoomId(senderId, receiverId);

      if (!(await hasConversationAccess(senderId, receiverId))) {
        socket.emit('message-error', { message: 'You can only message a match.' });
        return;
      }

      if (!text && !imageUrl && !location && !document) {
        socket.emit('message-error', { message: 'Missing message details' });
        return;
      }

      const payload = {
        room,
        sender: senderId,
        receiver: receiverId,
        isDelivered: false,
        isRead: false,
        text: text || '',
        imageUrl,
        imageSize,
        ...(location ? { location } : {}),
        ...(document ? { document } : {}),
        ...(replyTo ? { replyTo } : {})
      };

      const message = await Message.create(payload);
      const normalizedMessage = {
        ...message.toObject(),
        senderId,
        receiverId,
        text: text || '',
        imageUrl,
        imageSize,
        ...(location ? { location } : {}),
        ...(document ? { document } : {}),
        ...(replyTo ? { replyTo } : {})
      };

      await Chat.findOneAndUpdate(
        { participants: { $all: [senderId, receiverId] } },
        {
          lastMessage: text || (imageUrl ? '📷 Photo' : document ? `📄 ${document.name}` : '📍 Location shared'),
          lastMessageSender: senderId,
          lastMessageTime: new Date()
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
      );

      io.to(room).emit('receive-message', normalizedMessage);

      if (receiverId && connectedUsers.has(receiverId)) {
        io.to(connectedUsers.get(receiverId)).emit('receive-message', normalizedMessage);
        io.to(connectedUsers.get(receiverId)).emit('new-message-notification', {
          conversationId: senderId,
          senderId,
          messageId: message._id.toString(),
          createdAt: message.createdAt,
          text: text || (imageUrl ? '📷 Photo' : document ? `📄 ${document.name}` : '📍 Location shared')
        });
      }
    } catch (error) {
      console.error('Socket message error:', error);
      socket.emit('message-error', { message: 'Failed to send message' });
    }
  });

  socket.on('typing', async (payload = {}) => {
    try {
      const userId = socket.data.userId;
      const otherUserId = payload?.otherUserId;
      if (!(await hasConversationAccess(userId, otherUserId))) return;
      const roomId = getConversationRoomId(userId, otherUserId);
      if (!socket.data.joinedRooms.has(roomId)) return;
      socket.to(roomId).emit('typing', { userId });
    } catch (error) {
      console.error('Failed to authorize typing event:', error);
    }
  });

  socket.on('message-delivered', async (payload = {}) => {
    try {
      const receiverId = socket.data.userId;
      const messageId = payload?.messageId;
      if (!receiverId || !mongoose.Types.ObjectId.isValid(messageId)) return;

      const message = await Message.findOneAndUpdate(
        { _id: messageId, receiver: receiverId, isDelivered: false },
        { $set: { isDelivered: true } },
        { returnDocument: 'after' }
      ).select('sender');

      if (!message) return;
      const senderSocketId = connectedUsers.get(message.sender.toString());
      if (senderSocketId) {
        io.to(senderSocketId).emit('message-status', {
          messageId: message._id.toString(),
          isDelivered: true
        });
      }
    } catch (error) {
      console.error('Failed to update message delivery status:', error);
    }
  });

  socket.on('stop-typing', async (payload = {}) => {
    try {
      const userId = socket.data.userId;
      const otherUserId = payload?.otherUserId;
      if (!(await hasConversationAccess(userId, otherUserId))) return;
      const roomId = getConversationRoomId(userId, otherUserId);
      if (!socket.data.joinedRooms.has(roomId)) return;
      socket.to(roomId).emit('stop-typing', { userId });
    } catch (error) {
      console.error('Failed to authorize stop-typing event:', error);
    }
  });

  socket.on('disconnect', () => {
    if (connectedUsers.get(socket.data.userId) === socket.id) {
      connectedUsers.delete(socket.data.userId);
    }
    console.log('User disconnected:', socket.id);
  });
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

// 5. CONNECT TO MONGODB
const connectToMongo = async () => {
  if (!process.env.MONGO_URI) {
    console.warn('MongoDB URI missing; continuing without database connection.');
    return;
  }

  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB Connected');
  } catch (err) {
    console.error('MongoDB Error:', err.message);
  }
};

connectToMongo();

// 6. START SERVER
const startServer = () => {
  const requestedPort = Number(process.env.PORT) || PORT;
  const preferredPorts = [requestedPort, requestedPort + 1, requestedPort + 2, requestedPort + 3, requestedPort + 4, requestedPort + 5, requestedPort + 6, requestedPort + 7, requestedPort + 8, requestedPort + 9];
  let attempt = 0;

  const tryListen = () => {
    const port = preferredPorts[attempt];
    if (!port) {
      console.warn('No available ports left. Falling back to an ephemeral port.');
      httpServer.listen(0, '0.0.0.0', () => {
        const address = httpServer.address();
        console.log(`Server with Socket running on http://localhost:${address.port}`);
      });
      return;
    }

    const onError = (error) => {
      httpServer.removeListener('error', onError);
      if (error.code === 'EADDRINUSE') {
        attempt += 1;
        console.warn(`Port ${port} is already in use. Trying ${preferredPorts[attempt]}...`);
        tryListen();
        return;
      }

      console.error(error);
    };

    httpServer.once('error', onError);
    httpServer.listen(port, '0.0.0.0', () => {
      httpServer.removeListener('error', onError);
      const address = httpServer.address();
      console.log(`Server with Socket running on http://localhost:${address.port}`);
    });
  };

  tryListen();
};

startServer();