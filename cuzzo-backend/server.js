import 'dotenv/config'
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import http from 'http';
import { Server } from 'socket.io';
import Message from './models/Message.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/user.js';
import User from './models/User.js';
import uploadRoutes from './routes/upload.js';
import profileRoutes from './routes/profile.js'; // add .js


dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "cuzzosecretkey";

// 1. CREATE HTTP SERVER FOR SOCKET
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

// MIDDLEWARE
app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/profile', profileRoutes);

// 2. VERIFY TOKEN MIDDLEWARE

const verifyToken = (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ message: 'No token, authorization denied' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Invalid token' });
  }
};

// ROUTES
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/matches', userRoutes);

// 3. GET CURRENT USER
app.get('/api/auth/me', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// 4. GET USER BY ID
app.get('/api/users/:id', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// 5. GET OLD MESSAGES
app.get('/api/messages/:roomId', verifyToken, async (req, res) => {
  try {
    const messages = await Message.find({ room: req.params.roomId }).sort('createdAt');
    res.json(messages);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// 6. TEMP SEED ROUTE
app.get('/api/seed', async (req, res) => {
  await User.deleteMany();
  await User.create([
    { name: "Ada", email: "ada@test.com", password: await bcrypt.hash("1234", 10), age: 23, bio: "I love jollof", location: "Lagos" },
    { name: "Chike", email: "chike@test.com", password: await bcrypt.hash("1234", 10), age: 26, bio: "Gym rat", location: "Abuja" },
    { name: "Blessing", email: "blessing@test.com", password: await bcrypt.hash("1234", 10), age: 22, bio: "Content creator", location: "PH" },
  ]);
  res.send("Users seeded!");
});

// 7. TEST ROUTE
app.get('/', (req, res) => {
  res.send("Cuzzo API is running 🚀");
});

// 8. SOCKET.IO LOGIC - FINAL VERSION
const onlineUsers = new Map();

io.on('connection', (socket) => {
  console.log('✅ User connected:', socket.id);

  socket.on('user-online', async (userId) => {
    socket.userId = userId; // SAVE USERID TO SOCKET
    onlineUsers.set(userId, socket.id);
    await User.findByIdAndUpdate(userId, { isOnline: true });
    io.emit('status-change', { userId, isOnline: true });
    console.log('🟢 User online:', userId);
  });

  socket.on('join-room', (roomId) => {
    socket.join(roomId);
    console.log(`👤 User ${socket.userId} JOINED ROOM: ${roomId}`);
  });

  socket.on('typing', (data) => {
    socket.to(data.room).emit('typing', { userId: data.userId, isTyping: data.isTyping });
  });

  socket.on('send-message', async (data) => {
    console.log(`💬 Message from ${data.sender} to room ${data.room}: ${data.text}`);

    // Save to DB - FIXED FIELD NAMES
    const newMsg = new Message({
      room: data.room,
      sender: data.sender, // CHANGED FROM senderId
      receiver: data.receiver,
      text: data.text,
      time: data.time,
    });
    await newMsg.save();

    // SEND TO EVERYONE IN ROOM INCLUDING SENDER
    io.to(data.room).emit("receive-message", newMsg);
    console.log(`📢 Message broadcasted to room: ${data.room}`);
  });

  socket.on('disconnect', async () => {
    if (socket.userId) {
      onlineUsers.delete(socket.userId);
      await User.findByIdAndUpdate(socket.userId, {
        isOnline: false,
        lastSeen: new Date()
      });
      io.emit('status-change', { userId: socket.userId, isOnline: false });
      console.log('🔴 User offline:', socket.userId);
    }
    console.log('❌ User disconnected:', socket.id);
  });
});

// 9. CONNECT TO MONGODB
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB Connected'))
  .catch(err => console.error('❌ MongoDB Error:', err));

// 10. START SERVER
server.listen(PORT, () => console.log(`🚀 Server with Socket running on http://localhost:${PORT}`));