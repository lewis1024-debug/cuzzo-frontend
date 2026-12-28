import mongoose from 'mongoose';
import { EMAIL_TYPES } from './EmailQueue.js';

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: [...EMAIL_TYPES, 'VERIFICATION', 'PASSWORD_RESET', 'LOGIN_ALERT'], required: true },
  resendId: { type: String, default: '' },
  subject: { type: String, default: '' },
  status: { type: String, enum: ['sent', 'skipped', 'failed'], required: true }
}, { timestamps: { createdAt: true, updatedAt: false } });

export default mongoose.model('EmailLog', schema);
