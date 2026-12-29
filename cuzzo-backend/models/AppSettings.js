import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  _id: { type: String, default: 'global' },
  signupsEnabled: { type: Boolean, default: true },
  notificationsEnabled: { type: Boolean, default: true },
  allowLoginAlerts: { type: Boolean, default: true },
  maintenanceMode: { type: Boolean, default: false },
  maintenanceMessage: { type: String, default: '', maxlength: 500 }
});

export default mongoose.model('AppSettings', schema);
