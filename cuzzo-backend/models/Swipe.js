import mongoose from 'mongoose';
const swipeSchema = new mongoose.Schema({
  swiper: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  swiped: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  type: { type: String, enum: ['like', 'pass'] },
}, { timestamps: true });
export default mongoose.model('Swipe', swipeSchema);