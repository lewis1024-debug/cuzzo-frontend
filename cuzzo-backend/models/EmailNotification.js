import mongoose from 'mongoose';

const emailNotificationSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  type: { type: String, enum: ['message', 'profile_view', 'match', 'discovery', 'discovery_fanout'], required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  subjectUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cursor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  status: { type: String, enum: ['pending', 'processing', 'done'], default: 'pending' },
  availableAt: { type: Date, default: Date.now },
  lockedAt: { type: Date, default: null },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, default: null }
}, { timestamps: true });

emailNotificationSchema.index({ status: 1, availableAt: 1 });
emailNotificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('EmailNotification', emailNotificationSchema);
