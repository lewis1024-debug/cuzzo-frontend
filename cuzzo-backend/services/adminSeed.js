import Admin from '../models/Admin.js';
import AdminSession from '../models/AdminSession.js';

export function getAdminCredentials({ required = false } = {}) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email && !password && !required) return null;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters and at most 72 UTF-8 bytes are required to create an admin.');
  }
  return { email, password };
}

export async function seedAdmin({ updateExisting = false } = {}) {
  await Admin.init();
  const exists = await Admin.exists({ role: 'admin' });
  if (exists && !updateExisting) return 'unchanged';
  const credentials = getAdminCredentials({ required: updateExisting });
  if (!credentials) {
    console.warn('Admin account not configured; set ADMIN_EMAIL and ADMIN_PASSWORD to enable admin login.');
    return 'unconfigured';
  }
  if (exists) {
    const admin = await Admin.findOne({ role: 'admin' }).select('+password');
    if (!admin) throw new Error('Admin account changed during initialization');
    await AdminSession.deleteMany({ adminId: admin._id });
    admin.email = credentials.email;
    admin.password = credentials.password;
    await admin.save();
    return 'updated';
  }
  try {
    await Admin.create({ name: 'Cuzzo Admin', ...credentials });
    return 'created';
  } catch (error) {
    if (updateExisting || error.code !== 11000 || !await Admin.exists({ role: 'admin' })) throw error;
    return 'unchanged';
  }
}
