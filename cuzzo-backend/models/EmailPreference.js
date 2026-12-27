import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  newMessage: { type: Boolean, default: true },
  vibeMatch: { type: Boolean, default: true },
  profileView: { type: Boolean, default: true },
  newJoiner: { type: Boolean, default: true },
  lastMessageQueuedAt: { type: Date, default: null },
  lastVibeQueuedAt: { type: Date, default: null },
  lastMessageSentAt: { type: Date, default: null },
  lastVibeSentAt: { type: Date, default: null },
  lastJoinerSentDay: { type: String, default: '' },
  joinerDeliveryId: { type: String, default: '' }
}, { timestamps: true });

export default mongoose.model('EmailPreference', schema);
