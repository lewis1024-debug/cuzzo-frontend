import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true, index: true },
  adminEmail: { type: String, default: '' },
  action: { type: String, required: true },
  targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  note: { type: String, maxlength: 1000, default: '' },
  reason: { type: String, maxlength: 1000, default: '' }
}, { timestamps: { createdAt: true, updatedAt: false } });

export default mongoose.model('AdminLog', schema);
