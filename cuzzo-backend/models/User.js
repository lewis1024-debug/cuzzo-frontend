import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  age: { type: Number, required: true },
  bio: { type: String, default: "New to Cuzzo 💙" },
  photo: { type: String, default: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300" },
  matches: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true });

export default mongoose.model('User', UserSchema);