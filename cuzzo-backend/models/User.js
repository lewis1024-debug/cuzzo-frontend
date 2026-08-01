import mongoose from 'mongoose';


const userSchema = new mongoose.Schema({
  // AUTH FIELDS
  name: { 
    type: String, 
    required: true 
  },
  email: { 
    type: String, 
    required: true, 
    unique: true 
  },
  password: { 
    type: String, 
    required: true 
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

  // SWIPE SYSTEM FIELDS
  likes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: []
  }],
  passes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: []
  }],
  matches: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: []
  }],

  // ONLINE STATUS FIELDS
  isOnline: { 
    type: Boolean,
    default: false
  },
  lastSeen: { 
    type: Date,
    default: Date.now
  }
  
}, { timestamps: true }); // adds createdAt and updatedAt

export default mongoose.model('User', userSchema);