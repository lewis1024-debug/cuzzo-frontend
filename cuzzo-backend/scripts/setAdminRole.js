// One-time: node scripts/setAdminRole.js
// Gives admin@cuzzo.com the app "admin" role. No other account is changed.
import dns from 'node:dns';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../models/User.js';

const EMAIL = 'admin@cuzzo.com';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });

try {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI or MONGO_URI must be configured in the backend environment.');
  if (process.env.MONGO_DNS_SERVER) dns.setServers([process.env.MONGO_DNS_SERVER]);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });

  const user = await User.findOneAndUpdate(
    { email: EMAIL },
    { $set: { role: 'admin' } },
    { returnDocument: 'after' }
  );
  if (!user) throw new Error(`No account exists for ${EMAIL}. Register and verify it, then run this again.`);
  console.log(`${EMAIL} now has role "${user.role}".`);
  if (!user.isVerified) console.warn('This account is not email-verified yet, so it cannot sign in.');
} catch (error) {
  console.error(`Could not set the admin role: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
