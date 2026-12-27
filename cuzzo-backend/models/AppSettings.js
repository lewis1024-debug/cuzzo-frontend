import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: { type: String, default: 'global' },
  signupsEnabled: { type: Boolean, default: true },
  notificationsEnabled: { type: Boolean, default: true }
});

export default mongoose.model('AppSettings', schema);
