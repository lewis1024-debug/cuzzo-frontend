import mongoose from 'mongoose';
const chatSchema = new mongoose.Schema({
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  participantKey: { type: String },
  deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  lastMessage: { type: String, default: "" },
  lastMessageSender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  lastMessageTime: { type: Date, default: Date.now },
}, { timestamps: true });

chatSchema.index({ participantKey: 1 }, { unique: true, sparse: true });

export default mongoose.model('Chat', chatSchema);