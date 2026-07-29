import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
  room: { 
    type: String, 
    required: true,
    index: true // makes finding messages faster
  },
  sender: { 
    type: String, 
    required: true 
  },
  receiver: { 
    type: String, 
    required: true  // CHANGED FROM receiverId
  },
  text: { 
    type: String, 
    required: true 
  },
  time: { 
    type: String 
  },
}, { timestamps: true }); // this adds createdAt and updatedAt automatically

export default mongoose.model('Message', messageSchema);