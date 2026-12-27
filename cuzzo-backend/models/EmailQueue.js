import mongoose from 'mongoose';

export const EMAIL_TYPES = ['NEW_MESSAGE', 'VIBE_MATCH', 'PROFILE_VIEW', 'NEW_JOINER_DIGEST'];

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: EMAIL_TYPES, required: true },
  data: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
  status: { type: String, enum: ['pending', 'sent', 'skipped', 'failed'], default: 'pending' },
  sendAt: { type: Date, required: true },
  sentAt: { type: Date, default: null },
  error: { type: String, default: '' },
  attempts: { type: Number, default: 0 },
  lockedAt: { type: Date, default: null },
  lockToken: { type: String, default: '' },
  dedupKey: { type: String, required: true, unique: true }
}, { timestamps: { createdAt: true, updatedAt: false } });

schema.index({ status: 1, type: 1, sendAt: 1 });
export default mongoose.model('EmailQueue', schema);
