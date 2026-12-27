import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true, index: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
});

export default mongoose.model('AdminSession', schema);
