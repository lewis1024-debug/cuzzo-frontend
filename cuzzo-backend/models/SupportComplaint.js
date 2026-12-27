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
  }
}, { timestamps: true });

export default mongoose.model('SupportComplaint', supportComplaintSchema);
