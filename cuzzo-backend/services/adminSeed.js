import Admin from '../models/Admin.js';

export async function seedAdmin() {
  await Admin.init();
  if (await Admin.exists({ role: 'admin' })) return;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email && !password) {
    console.warn('Admin account not configured; set ADMIN_EMAIL and ADMIN_PASSWORD to enable admin login.');
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters and at most 72 UTF-8 bytes are required to create an admin.');
  }
  try {
    await Admin.create({ name: 'Cuzzo Admin', email, password });
  } catch (error) {
    if (error.code !== 11000 || !await Admin.exists({ role: 'admin' })) throw error;
  }
}
