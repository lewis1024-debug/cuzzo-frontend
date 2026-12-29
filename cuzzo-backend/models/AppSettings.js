import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: { type: String, default: 'global' },
  signupsEnabled: { type: Boolean, default: true },
  turnstileEnabled: { type: Boolean, default: true },
  notificationsEnabled: { type: Boolean, default: true },
  allowLoginAlerts: { type: Boolean, default: true },
  maintenanceMode: { type: Boolean, default: false },
  maintenanceMessage: { type: String, default: '', maxlength: 500 },
  announcementText: { type: String, default: '', maxlength: 500 },
  announcementEnabled: { type: Boolean, default: false },
  announcementType: { type: String, enum: ['info', 'warning', 'success'], default: 'info' }
});

export default mongoose.model('AppSettings', schema);
