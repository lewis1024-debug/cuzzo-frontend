import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({origin: 'http://localhost:5173'}));
app.use(express.json());
app.use('/api/auth', authRoutes);

app.get('/', (req, res) => {
  res.send('Cuzzo API is running'); 
});

// Connect to MongoDB - NON SRV FOR NIGERIA
mongoose.connect(process.env.MONGO_URI)
.then(() => {
  console.log('MongoDB Connected ✅');
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
})
.catch((err) => console.error('MongoDB Error:', err));