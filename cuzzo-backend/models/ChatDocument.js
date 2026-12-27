import mongoose from 'mongoose';

const chatDocumentSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  storage: { type: String, enum: ['local', 'cloudinary'], required: true },
  storageKey: { type: String, required: true, select: false },
  name: { type: String, required: true, maxlength: 255 },
  size: { type: Number, required: true, min: 0 },
  mimeType: { type: String, default: '', maxlength: 120 }
}, { timestamps: true });

export default mongoose.model('ChatDocument', chatDocumentSchema);
