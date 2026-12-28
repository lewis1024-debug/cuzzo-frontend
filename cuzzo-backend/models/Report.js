import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema({
  reporter: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  reportedUser: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  reason: {
    type: String,
    enum: ['Fake', 'Harassment', 'Inappropriate', 'Spam', 'Auto-flagged: blocked content'],
    required: true
  },
  details: {
    type: String,
    maxlength: 1000,
    default: ''
  },
  status: { type: String, enum: ['pending', 'resolved', 'reviewed', 'actioned', 'dismissed', 'Pending', 'Reviewed', 'Actioned', 'Dismissed'], default: 'Pending', index: true },
  adminSeen: { type: Boolean, default: false },
  resolution: { type: String, enum: ['ban_user', 'delete_content', 'dismiss', 'warn', 'ban'], default: undefined },
  resolutionNote: { type: String, maxlength: 1000, default: '' },
  adminNote: { type: String, maxlength: 1000, default: '' },
  contentType: { type: String, enum: ['bio', 'message'], default: undefined },
  messageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: undefined },
  resolvedAt: { type: Date, default: null },
  resolutionLock: { type: String, default: '' },
  resolutionLockAt: { type: Date, default: null }
}, { timestamps: true });

export default mongoose.model('Report', reportSchema);
