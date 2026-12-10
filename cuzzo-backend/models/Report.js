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
  }
}, { timestamps: true });

export default mongoose.model('Report', reportSchema);
