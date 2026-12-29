import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { DISCOVER_INTERESTS } from '../constants/discoverOptions.js';

const preferencesSchema = new mongoose.Schema({
  whoCanMessage: { type: String, enum: ['matches', 'nobody'], default: 'matches' },
  showOnlineStatus: { type: Boolean, default: true },
  readReceipts: { type: Boolean, default: true },
  messageNotifications: { type: Boolean, default: true },
  matchNotifications: { type: Boolean, default: true },
  emailNotifications: { type: Boolean, default: true },
  sound: { type: Boolean, default: true }
}, { _id: false });

const profilePrivacySchema = new mongoose.Schema({
  whoCanSeeMe: { type: String, enum: ['everyone', 'verified'], default: 'everyone' },
  showInSwipe: { type: Boolean, default: true },
  showAge: { type: Boolean, default: true },
  showDistance: { type: Boolean, default: true },
  showCity: { type: Boolean, default: true },
  incognito: { type: Boolean, default: false }
}, { _id: false });

const promptAnswerSchema = new mongoose.Schema({
  prompt: { type: String, maxlength: 120, default: '' },
  answer: { type: String, maxlength: 300, default: '' }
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
  username: {
    type: String,
    lowercase: true,
    trim: true,
    default: undefined
  },
  usernameChangedAt: { type: Date, default: null },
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
  passwordResetToken: { type: String, default: undefined, select: false },
  passwordResetExpiresAt: { type: Date, default: undefined, select: false },
  // Tokens carrying an older version are rejected.
  tokenVersion: { type: Number, default: 0 },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  loginAlert: {
    type: new mongoose.Schema({
      devices: [String],
      ips: [String],
      lastAlertAt: Date
    }, { _id: false }),
    default: undefined,
    select: false
  },

  // PROFILE FIELDS
  age: { type: Number },
  location: { type: String },
  state: { type: String, maxlength: 100, default: '' },
  country: { type: String },
  bio: { type: String, maxlength: 500, default: '' },
  aboutMe: { type: String, maxlength: 500, default: '' },
  phone: { type: String, default: '' },
  phoneVerified: { type: Boolean, default: false },
  phoneVerifiedAt: { type: Date, default: null },
  phoneVerificationLastSentAt: { type: Date, default: null, select: false },
  phoneVerification: {
    type: new mongoose.Schema({
      phone: { type: String, required: true },
      requestId: { type: String, required: true },
      verificationSid: { type: String },
      requestedAt: { type: Date, required: true },
      expiresAt: { type: Date, required: true },
      attempts: { type: Number, default: 0 }
    }, { _id: false }),
    default: undefined,
    select: false
  },
  gender: { type: String, default: '' },
  lookingFor: { type: String, default: '' },
  height: { type: String, default: '' },
  relationshipStatus: { type: String, default: '' },
  job: { type: String, maxlength: 100, default: '' },
  education: { type: String, default: '' },
  religion: { type: String, maxlength: 100, default: '' },
  languages: { type: [{ type: String, maxlength: 50 }], default: [] },
  smoking: { type: String, enum: ['', 'Prefer not to say', 'Never', 'Socially', 'Often'], default: '' },
  drinking: { type: String, enum: ['', 'Prefer not to say', 'Never', 'Socially', 'Often'], default: '' },
  seekingIntent: { type: String, enum: ['', 'Friendship', 'Dating', 'Serious', 'Just vibing'], default: '' },
  promptAnswers: { type: [promptAnswerSchema], default: [] },
  profilePic: {
    type: String,
    default: 'https://via.placeholder.com/350x450/ff9a9e/ffffff?text=CUZZO'
  },
  photos: {
    type: [String],
    default: []
  },
  profilePrivacy: { type: profilePrivacySchema, default: () => ({}) },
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
  chatWallpaper: { type: String, default: 'Midnight' },
  chatBubbleColor: { type: String, default: 'Coral' },
  chatFontSize: { type: String, enum: ['Small', 'Medium', 'Large'], default: 'Medium' },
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
  isBanned: { type: Boolean, default: false, index: true },
  adminSeen: { type: Boolean, default: false, select: false },
  banReason: { type: String, maxlength: 1000, default: '' },
  isShadowBanned: { type: Boolean, default: false, index: true },
  warningCount: { type: Number, default: 0 },
  warnedReports: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Report' }], default: [], select: false },
  lastSeen: {
    type: Date,
    default: Date.now
  },
  lastSeenAt: { type: Date, default: null, index: true },
  deletedAt: { type: Date, default: null },
  isDeactivated: { type: Boolean, default: false },
  deactivatedAt: { type: Date, default: null },
  deactivationReason: { type: String, default: '', select: false },
  deactivationAnswers: {
    type: [{
      reason: { type: String, required: true },
      createdAt: { type: Date, required: true }
    }],
    default: [],
    select: false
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

// True when the account's password was reset (or all devices logged out) after a token was issued.
userSchema.statics.hasNewerTokenVersion = async function(userId, version) {
  if (!mongoose.isValidObjectId(userId)) return false;
  return Boolean(await this.exists({ _id: userId, tokenVersion: { $gt: version } }));
};

export default mongoose.model('User', userSchema);