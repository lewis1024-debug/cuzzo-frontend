import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  word: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 80 }
}, { timestamps: { createdAt: true, updatedAt: false } });

export default mongoose.model('BlockedWord', schema);
