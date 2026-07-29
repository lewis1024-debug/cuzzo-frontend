import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import auth from '../middleware/auth.js';
import authMiddleware from '../middleware/auth.js';

const router = express.Router();


// SIGNUP
router.post('/register', async (req, res) => {
  console.log("1. GOT REQUEST:", req.body);
  try {
    const { name, email, password, age, gender, lookingFor } = req.body;
    console.log("2. FIELDS:", name, email);

    const existingUser = await User.findOne({ email });
    console.log("3. USER FOUND:", existingUser);

    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(password, salt);

    const user = new User({
      name, email, password: hashed, age, gender, lookingFor}); // NO _id
    console.log("4. USER OBJECT CREATED");

    await user.save();
console.log('5. SAVED TO DB');

const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
console.log('6. TOKEN CREATED');

res.status(201).json({ 
  token, // SEND TOKEN
  user: { // SEND USER DATA
    _id: user._id,
    name: user.name,
    email: user.email
  }
});
  } catch (error) {
    console.log("ERROR HAPPENED:", error.message); // THIS IS KEY
    console.log(error);
    res.status(400).json({ msg: 'Registration failed' });
  }
});

// @route   POST /api/auth/login
// @desc    Login user
router.post('/login', async (req, res) => {
  console.log('1. LOGIN REQUEST GOT');
  const { email, password } = req.body;
  
  try {
    // 1. Check if user exists
    let user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ msg: 'Invalid credentials' });
    }
    console.log('2. USER FOUND:', user.email);

    // 2. Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ msg: 'Invalid credentials' });
    }
    console.log('3. PASSWORD MATCHED');

    // 3. Return token + user
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    
    res.json({ 
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email
      }
    });
    console.log('4. LOGIN SUCCESS - TOKEN SENT');

  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server error');
  }
});

// GET CURRENT USER - for profile page
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ msg: 'User not found' });
    res.json(user);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ msg: 'Server error' });
  }
});

export default router;