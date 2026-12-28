import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
  title: { type: String, required: true, maxlength: 120 },
  message: { type: String, required: true, maxlength: 2000 },
  target: { type: String, required: true },
  recipients: { type: Number, default: 0 },
  status: { type: String, enum: ['sending', 'sent', 'failed'], default: 'sending' }
}, { timestamps: { createdAt: true, updatedAt: false } });

export default mongoose.model('Broadcast', schema);
