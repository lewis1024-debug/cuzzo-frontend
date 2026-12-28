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
  text: { type: String, default: '' }
}, { _id: false });

const reactionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  emoji: { type: String, required: true }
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
}, { timestamps: true });

messageSchema.index({ viewOnce: 1, viewOnceStatus: 1, viewOnceExpiresAt: 1 });

export default mongoose.model('Message', messageSchema);
