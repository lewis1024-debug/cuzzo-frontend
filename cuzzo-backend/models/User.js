import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { DISCOVER_INTERESTS } from '../constants/discoverOptions.js';

const preferencesSchema = new mongoose.Schema({
  whoCanMessage: { type: String, enum: ['matches', 'nobody'], default: 'matches' },
  showOnlineStatus: { type: Boolean, default: true },
  readReceipts: { type: Boolean, default: true },
  messageNotifications: { type: Boolean, default: true },
  matchNotifications: { type: Boolean, default: true },
  sound: { type: Boolean, default: true }
}, { _id: false });

const discoverFiltersSchema = new mongoose.Schema({
  minAge: { type: Number, min: 18, max: 60, default: 18 },
  maxAge: { type: Number, min: 18, max: 60, default: 60 },
  country: { type: String, default: 'All Countries' },
  city: { type: String, default: '' },
  distanceKm: { type: Number, enum: [5, 10, 25, 50, 100, null], default: null },
  interests: {
    type: [{ type: String, enum: DISCOVER_INTERESTS }],
    default: []
  },
  gender: { type: String, enum: ['all', 'women', 'men', 'non-binary'], default: 'all' },
  verifiedOnly: { type: Boolean, default: false },
  onlineOnly: { type: Boolean, default: false },
  hasPhoto: { type: Boolean, default: false },
  sortBy: { type: String, enum: ['compatible', 'newest', 'closest'], default: 'compatible' }
}, { _id: false });

const locationCoordinatesSchema = new mongoose.Schema({
  latitude: { type: Number, min: -90, max: 90, required: true },
  longitude: { type: Number, min: -180, max: 180, required: true },
  updatedAt: { type: Date, default: Date.now }
}, { _id: false });

const userSchema = new mongoose.Schema({
  // AUTH FIELDS
  name: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: true
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  verificationToken: {
    type: String,
    default: undefined,
    select: false
  },

  // PROFILE FIELDS
  age: { type: Number },
  location: { type: String },
  country: { type: String },
  bio: { type: String },
  aboutMe: { type: String },
  phone: { type: String, default: '' },
  gender: { type: String, default: '' },
  lookingFor: { type: String, default: '' },
  profilePic: {
    type: String,
    default: 'https://via.placeholder.com/350x450/ff9a9e/ffffff?text=CUZZO'
  },
  photos: {
    type: [String],
    default: []
  },
  interests: {
    type: [{ type: String, enum: DISCOVER_INTERESTS }],
    default: []
  },

  // SWIPE SYSTEM FIELDS
  likes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
  passes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
  matches: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }],
  blockedUsers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  preferences: { type: preferencesSchema, default: () => ({}) },
  discoverFilters: {
    type: discoverFiltersSchema,
    default: () => ({}),
    select: false
  },
  locationCoordinates: {
    type: locationCoordinatesSchema,
    default: undefined,
    select: false
  },

  // ONLINE STATUS FIELDS
  isOnline: {
    type: Boolean,
    default: false
  },
  lastSeen: {
    type: Date,
    default: Date.now
  },
}, { timestamps: true }); // adds createdAt and updatedAt

// PASSWORD HASHING MIDDLEWARE
userSchema.pre('save', async function() {
  if (!this.isModified('password')) {
    return;
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

export default mongoose.model('User', userSchema);