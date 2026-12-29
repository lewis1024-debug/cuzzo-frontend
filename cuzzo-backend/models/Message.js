import mongoose from 'mongoose';

const locationSchema = new mongoose.Schema({
  latitude: { type: Number, min: -90, max: 90, required: true },
  longitude: { type: Number, min: -180, max: 180, required: true },
  accuracy: { type: Number, min: 0 }
}, { _id: false });

const documentSchema = new mongoose.Schema({
  url: { type: String, default: '' },
  assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChatDocument' },
  name: { type: String, required: true },
  size: { type: Number, min: 0, required: true },
  mimeType: { type: String, default: '' }
}, { _id: false });

const replyToSchema = new mongoose.Schema({
  messageId: { type: String, default: '' },
  senderId: { type: String, default: '' },
  senderName: { type: String, default: '' },
  text: { type: String, default: '' },
  type: { type: String, enum: ['text', 'image', 'document', 'voice'] },
  imageUrl: { type: String, default: '' }
}, { _id: false });

const reactionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // Reactions saved before the chat rebuild use `user`; they are still read and removable.
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  emoji: { type: String, required: true },
  createdAt: { type: Date }
}, { _id: false });

const voiceSchema = new mongoose.Schema({
  assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChatDocument', required: true },
  duration: { type: Number, min: 0, default: 0 },
  waveform: { type: [Number], default: [] },
  size: { type: Number, min: 0, default: 0 },
  mimeType: { type: String, default: '' }
}, { _id: false });

const editSchema = new mongoose.Schema({
  text: { type: String, default: '' },
  editedAt: { type: Date, required: true }
}, { _id: false });

const messageSchema = new mongoose.Schema({
  room: { type: String, required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  isDelivered: { type: Boolean, default: true },
  isRead: { type: Boolean, default: true },
  text: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  imageSize: { type: Number, default: 0 },
  viewOnce: { type: Boolean, default: false },
  viewOnceStatus: { type: String, enum: ['available', 'viewed', 'expired'], default: undefined },
  viewOncePreview: { type: String, maxlength: 6000, default: '' },
  viewOnceAssetId: { type: String, default: '', select: false },
  viewOnceMimeType: { type: String, default: '', select: false },
  viewOnceExpiresAt: { type: Date, default: undefined },
  viewOnceViewedAt: { type: Date, default: undefined },
  location: { type: locationSchema, default: undefined },
  document: { type: documentSchema, default: undefined },
  replyTo: { type: replyToSchema, default: undefined },
  reactions: { type: [reactionSchema], default: [] },
  voice: { type: voiceSchema, default: undefined },
  // `type` and `status` have no defaults so older messages are derived from their content and read flags.
  type: { type: String, enum: ['text', 'image', 'document', 'voice', 'emoji'] },
  status: { type: String, enum: ['sent', 'delivered', 'read'] },
  deliveredAt: { type: Date },
  readAt: { type: Date },
  isForwarded: { type: Boolean, default: false },
  isEdited: { type: Boolean, default: false },
  editedAt: { type: Date },
  editHistory: { type: [editSchema], default: [] },
  deletedFor: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  deletedForEveryone: { type: Boolean, default: false },
  deletedAt: { type: Date },
}, { timestamps: true });

messageSchema.index({ room: 1, createdAt: -1 });

messageSchema.index({ viewOnce: 1, viewOnceStatus: 1, viewOnceExpiresAt: 1 });

export default mongoose.model('Message', messageSchema);
