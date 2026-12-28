import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, maxlength: 120 },
  message: { type: String, required: true, maxlength: 2000 },
  isRead: { type: Boolean, default: false },
  eventKey: { type: String, default: undefined }
}, { timestamps: { createdAt: true, updatedAt: false } });

schema.index({ eventKey: 1 }, { unique: true, sparse: true });
schema.index({ userId: 1, createdAt: -1 });
export default mongoose.model('Notification', schema);
