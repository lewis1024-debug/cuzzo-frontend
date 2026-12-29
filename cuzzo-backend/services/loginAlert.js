import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import EmailLog from '../models/EmailLog.js';
import { sendEmailViaResend } from '../utils/email.js';
import { emailHeader, emailSpamNote } from '../utils/emailBranding.js';
import { getFrontendUrl } from '../config.js';
import { getLoginAlertsEnabled } from './appSettings.js';

export const LOGIN_ALERT_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;
const SUBJECT = 'New login to your Cuzzo account';
const SUPPORT_URL = `mailto:support@cuzzo.com.ng?subject=${encodeURIComponent('Suspicious login on my Cuzzo account')}`;
const template = readFileSync(new URL('../templates/loginAlert.html', import.meta.url), 'utf8');

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export function getClientIp(req) {
  // Render sits behind Cloudflare, where req.ip can be a proxy rather than the visitor.
  const ip = (process.env.RENDER && req.get('cf-connecting-ip')) || req.ip || '';
  return ip.replace(/^::ffff:(?=\d+\.)/i, '');
}

// IPv6 privacy addresses rotate often, so a network is identified by its /64 prefix.
function networkKey(ip) {
  if (isIP(ip) !== 6) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const zeros = tail === undefined ? [] : Array(8 - start.length - end.length).fill('0');
  return [...start, ...zeros, ...end].slice(0, 4).join(':');
}

export function describeDevice(userAgent = '') {
  const find = (rules, fallback) => rules.find(([pattern]) => pattern.test(userAgent))?.[1] || fallback;
  const browser = find([
    [/Edg(e|A|iOS)?\//, 'Microsoft Edge'],
    [/OPR\/|Opera/, 'Opera'],
    [/SamsungBrowser\//, 'Samsung Internet'],
    [/Firefox\/|FxiOS\//, 'Firefox'],
    [/Chrome\/|CriOS\//, 'Chrome'],
    [/Safari\//, 'Safari']
  ], 'Unknown browser');
  const system = find([
    [/Android/, 'Android'],
    [/iPhone/, 'iPhone'],
    [/iPad/, 'iPad'],
    [/Windows/, 'Windows'],
    [/Mac OS X/, 'macOS'],
    [/CrOS/, 'ChromeOS'],
    [/Linux/, 'Linux']
  ], 'unknown device');
  return `${system} - ${browser}`;
}

function formatLagosTime(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    weekday: 'long', day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Lagos'
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.weekday}, ${parts.day} ${parts.month} ${parts.year} at ${parts.hour}:${parts.minute} ${parts.dayPeriod} (WAT)`;
}

async function lookupLocation(ip) {
  if (!isIP(ip)) return 'Unknown';
  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,country`, {
      signal: AbortSignal.timeout(3000)
    });
    const data = await response.json();
    if (!response.ok || data.success !== true) return 'Unknown';
    return [data.city, data.country].filter(Boolean).join(', ') || 'Unknown';
  } catch (error) {
    console.warn('Login location lookup failed:', error.message);
    return 'Unknown';
  }
}

export function createLogoutAllToken(userId) {
  return jwt.sign({ purpose: 'logout-all', userId: String(userId) }, process.env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn: '7d'
  });
}

export function readLogoutAllToken(token) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return payload.purpose === 'logout-all' && typeof payload.userId === 'string' ? payload.userId : null;
  } catch {
    return null;
  }
}

export async function sendLoginAlert(user, { ip, userAgent, at = new Date() }) {
  if (!(await getLoginAlertsEnabled())) return false;
  const hash = (value) => createHmac('sha256', process.env.JWT_SECRET).update(`login-alert:${value}`).digest('hex');
  const device = describeDevice(userAgent);
  const deviceHash = hash(device);
  const ipHash = hash(networkKey(ip));
  const state = (await User.findById(user._id).select('+loginAlert').lean())?.loginAlert;
  const newDevice = !state?.devices?.includes(deviceHash);
  const newIp = !state?.ips?.includes(ipHash);
  const due = !state?.lastAlertAt || at - new Date(state.lastAlertAt) >= LOGIN_ALERT_INTERVAL_MS;
  if (!newDevice && !newIp && !due) return false;

  const origin = getFrontendUrl();
  const location = await lookupLocation(ip);
  const details = {
    name: user.name?.trim().split(/\s+/)[0] || 'there',
    time: formatLagosTime(at),
    device,
    ip: ip || 'Unknown',
    location: location === 'Unknown' ? location : `${location} (approximate)`,
    changePasswordUrl: `${origin}/forgot-password`,
    // The token is kept in the fragment so it does not reach web server logs.
    logoutAllUrl: `${origin}/security/logout-all#token=${createLogoutAllToken(user._id)}`,
    supportUrl: SUPPORT_URL
  };
  const values = Object.fromEntries(Object.entries(details).map(([key, value]) => [key, escapeHtml(value)]));
  Object.assign(values, { header: emailHeader, footer: emailSpamNote });
  const html = template.replace(/\{\{(\w+)\}\}/g, (match, key) => values[key] ?? match);
  const text = `Hi ${details.name},
We noticed a new login to your Cuzzo account.

When: ${details.time}
Device: ${details.device}
Location: ${details.location}
IP Address: ${details.ip}

Was this you?
If yes, you don't need to do anything. Just keep enjoying Cuzzo.

If this wasn't you, act now:
Change your password immediately: ${details.changePasswordUrl}
Log out of all devices: ${details.logoutAllUrl}
Check your email - if someone changed your password, reset it from a device you trust
Never share your OTP / verification code with anyone - Cuzzo will never ask for it
Contact us: support@cuzzo.com.ng

Stay safe,
The Cuzzo Team
cuzzo.com.ng

If you didn't log in, please ignore any other email asking you to click a link - only use the buttons in this email or type cuzzo.com.ng directly in your browser.`;

  const log = { userId: user._id, type: 'LOGIN_ALERT', subject: SUBJECT };
  let delivery;
  try {
    delivery = await sendEmailViaResend({ to: user.email, subject: SUBJECT, html, text });
  } catch (error) {
    await EmailLog.create({ ...log, status: 'failed' });
    throw error;
  }

  const remember = {};
  if (newDevice) remember['loginAlert.devices'] = { $each: [deviceHash], $slice: -20 };
  if (newIp) remember['loginAlert.ips'] = { $each: [ipHash], $slice: -50 };
  await User.updateOne({ _id: user._id }, {
    $set: { 'loginAlert.lastAlertAt': at },
    ...((newDevice || newIp) && { $push: remember })
  });
  await EmailLog.create({ ...log, status: 'sent', resendId: delivery?.id || '' });
  console.log(`Login alert email sent for user ${user._id}`);
  return true;
}
