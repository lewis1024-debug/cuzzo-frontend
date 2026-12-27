import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema({
  reporter: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  reportedUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  reason: {
    type: String,
    enum: ['Fake', 'Harassment', 'Inappropriate', 'Spam'],
    required: true
  },
  details: {
    type: String,
    maxlength: 1000,
    default: ''
  },
  status: { type: String, enum: ['pending', 'resolved'], default: 'pending', index: true },
  resolution: { type: String, enum: ['ban_user', 'delete_content', 'dismiss'], default: undefined },
  resolutionNote: { type: String, maxlength: 1000, default: '' },
  resolvedAt: { type: Date, default: null },
  resolutionLock: { type: String, default: '' },
  resolutionLockAt: { type: Date, default: null }
}, { timestamps: true });

export default mongoose.model('Report', reportSchema);
