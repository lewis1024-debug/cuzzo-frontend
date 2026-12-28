import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: Date, required: true }
});
schema.index({ userId: 1, day: 1 }, { unique: true });
schema.index({ day: 1 });
export default mongoose.model('LoginActivity', schema);
