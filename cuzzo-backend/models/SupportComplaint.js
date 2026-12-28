import mongoose from 'mongoose';

const supportComplaintSchema = new mongoose.Schema({
  requestType: {
    type: String,
    enum: ['feedback', 'human_support'],
    default: 'feedback'
  },
  category: {
    type: String,
    enum: ['App issue', 'Challenge I’m facing', 'Suggestion', 'Other'],
    required: true
  },
  message: {
    type: String,
    required: true,
    minlength: 10,
    maxlength: 2000
  },
  email: {
    type: String,
    maxlength: 254,
    default: ''
  },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  status: { type: String, enum: ['Open', 'In Progress', 'Resolved'], default: 'Open', index: true },
  adminSeen: { type: Boolean, default: false },
  adminReply: { type: String, maxlength: 2000, default: '' },
  repliedAt: { type: Date, default: null }
}, { timestamps: true });

export default mongoose.model('SupportComplaint', supportComplaintSchema);
