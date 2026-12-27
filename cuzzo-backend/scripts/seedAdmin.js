import dns from 'node:dns';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import Admin from '../models/Admin.js';
import { getAdminCredentials, seedAdmin } from '../services/adminSeed.js';

export { seedAdmin };

async function main() {
  const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  dotenv.config({ path: path.join(backendDir, '.env'), quiet: true });
  const { email, password } = getAdminCredentials({ required: true });
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI or MONGO_URI must be configured in the backend environment.');
  if (process.env.MONGO_DNS_SERVER) dns.setServers([process.env.MONGO_DNS_SERVER]);
  try {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
    } catch {
      throw new Error('MongoDB connection failed. Check the MongoDB URI and network connectivity.');
    }
    let result;
    try {
      result = await seedAdmin({ updateExisting: true });
      const admin = await Admin.findOne({ role: 'admin' }).select('+password');
      if (!admin || admin.email !== email || !await bcrypt.compare(password, admin.password)) {
        throw new Error('Verification failed');
      }
    } catch {
      throw new Error('Admin update or verification failed. Check the database and retry.');
    }
    console.log(`Admin ${result} and credentials verified.`);
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`Admin seed failed: ${error.message}`);
    process.exitCode = 1;
  });
}
