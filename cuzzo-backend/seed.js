import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';

dotenv.config();

const fakeUsers = [
  { 
    name: "Aisha", age: 24, email: "aisha1@test.com", password: "123456",
    bio: "Lagos foodie & gym girl 💪", 
    photo: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400" 
  },
  { 
    name: "Tunde", age: 27, email: "tunde2@test.com", password: "123456",
    bio: "Tech bro, Afrobeats lover 🎵", 
    photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400" 
  },
  { 
    name: "Chioma", age: 25, email: "chioma3@test.com", password: "123456",
    bio: "Fashion + Travel | CEO energy", 
    photo: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400" 
  },
  { 
    name: "Emeka", age: 29, email: "emeka4@test.com", password: "123456",
    bio: "Chef + Football ⚽", 
    photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400" 
  },
  { 
    name: "Blessing", age: 25, email: "blessing5@test.com", password: "123456",
    bio: "Nurse by day, DJ by night 🎧", 
    photo: "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=400" 
  },
  { 
    name: "David", age: 26, email: "david6@test.com", password: "123456",
    bio: "Photographer + Beach guy 🏖️", 
    photo: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400" 
  },
  { 
    name: "Fatima", age: 23, email: "fatima7@test.com", password: "123456",
    bio: "Bookworm + Coffee addict ☕", 
    photo: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400" 
  },
  { 
    name: "Victor", age: 28, email: "victor8@test.com", password: "123456",
    bio: "Marketing + Gym rat 🏋️", 
    photo: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400" 
  },
  { 
    name: "Zainab", age: 24, email: "zainab9@test.com", password: "123456",
    bio: "Makeup artist + Hollywood fan 🎬", 
    photo: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400" 
  },
  { 
    name: "Michael", age: 30, email: "michael10@test.com", password: "123456",
    bio: "Pilot + Adventure seeker ✈️", 
    photo: "https://images.unsplash.com/photo-1588345921523-c2dcdb7f1dcd?w=400" 
  },
  // PASTE THE 10 NEW ONES I GAVE YOU HERE WITH EMAIL TOO
  { name: "Kemi", age: 25, email: "kemi11@test.com", password: "123456", bio: "Fashion designer 👗", photo: "https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=400" },
  { name: "Dele", age: 28, email: "dele12@test.com", password: "123456", bio: "Photographer + Travel ✈️", photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400" },
  { name: "Grace", age: 23, email: "grace13@test.com", password: "123456", bio: "Nurse by day, DJ by night 🎧", photo: "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=400" },
  { name: "Ahmed", age: 30, email: "ahmed14@test.com", password: "123456", bio: "Real estate + Gym rat 🏋️", photo: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400" },
  { name: "Ngozi", age: 26, email: "ngozi15@test.com", password: "123456", bio: "Lawyer + Bookworm 📚", photo: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400" },
  { name: "Seyi", age: 24, email: "seyi16@test.com", password: "123456", bio: "UI/UX Designer | Anime ☕", photo: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400" },
  { name: "Halima", age: 27, email: "halima17@test.com", password: "123456", bio: "Marketing manager | Beach 🏖️", photo: "https://images.unsplash.com/photo-1499951360447-b19be8fe80f5?w=400" },
  { name: "Joshua", age: 29, email: "joshua18@test.com", password: "123456", bio: "Software dev + Gamer 🎮", photo: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400" },
  { name: "Precious", age: 22, email: "precious19@test.com", password: "123456", bio: "Content creator | Dance 💃", photo: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400" },
  { name: "Musa", age: 31, email: "musa20@test.com", password: "123456", bio: "Entrepreneur | Cars 🚗", photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400" },
];

mongoose.connect(process.env.MONGO_URI).then(async () => {
  await User.deleteMany({ email: /@test.com$/ }); // clear old test users
  await User.insertMany(fakeUsers);
  console.log("✅ 10 Fake users added!");
  process.exit();
});