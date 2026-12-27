import { Resend } from 'resend';
import jwt from 'jsonwebtoken';
import { emailHeader, emailSpamNote } from '../utils/emailBranding.js';

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const safeName = (value) => String(value || 'Someone').replace(/[\r\n]+/g, ' ').trim().slice(0, 80) || 'Someone';

function frontendOrigin() {
  if (!process.env.FRONTEND_URL) throw new Error('FRONTEND_URL must be configured');
  const url = new URL(process.env.FRONTEND_URL);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('FRONTEND_URL must use HTTP or HTTPS');
  return url.origin;
}

export function createUnsubscribeToken(userId) {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET must be configured');
  return jwt.sign({ purpose: 'email-unsubscribe', userId: String(userId) }, process.env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn: '365d'
  });
}

export function createEmailContent(type, data, userId) {
  const origin = frontendOrigin();
  const name = safeName(data.senderName);
  const userPath = data.senderId ? encodeURIComponent(String(data.senderId)) : '';
  let subject;
  let heading;
  let body;
  let button;
  let destination;
  let viewerLinks = [];
  if (type === 'NEW_MESSAGE') {
    subject = `💬 ${name} just sent you a message`;
    heading = 'Your inbox is buzzing!';
    body = data.previewText ? `“${String(data.previewText).slice(0, 60)}”` : 'A new message is waiting for you.';
    button = 'Open your chat';
    destination = `/chat/${userPath}`;
  } else if (type === 'VIBE_MATCH') {
    const score = Math.max(0, Math.min(99, Math.round(Number(data.matchScore) || 0)));
    subject = `🔥 You + ${name} = ${score}% vibe match`;
    heading = 'That’s a vibe!';
    body = `You and ${name} matched. Time to say hello?`;
    button = 'Meet your match';
    destination = `/profile/${userPath}`;
  } else if (type === 'PROFILE_VIEW') {
    const count = Math.max(1, Number(data.viewerCount) || 1);
    const viewers = Array.isArray(data.viewers) ? data.viewers.slice(0, 3) : [];
    subject = count === 1 ? `👀 ${safeName(viewers[0]?.name)} checked out your profile` : `👀 ${count} people checked out your profile`;
    heading = count === 1 ? 'You caught someone’s eye!' : `${count} people checked out your profile!`;
    body = viewers.length ? `Say hello to ${viewers.map((viewer) => safeName(viewer.name)).join(', ')}.` : 'There’s new curiosity around your profile.';
    viewerLinks = viewers.map((viewer) => ({
      name: safeName(viewer.name),
      url: new URL(`/profile/${encodeURIComponent(String(viewer.id))}`, origin).toString()
    }));
    button = 'See a profile';
    destination = viewers.length ? `/profile/${encodeURIComponent(String(viewers[0].id))}` : '/discover';
  } else if (type === 'NEW_JOINER_DIGEST') {
    const count = Math.max(0, Number(data.newUserCount) || 0);
    subject = `✨ ${count} new people just joined near you`;
    heading = 'Fresh faces, new possibilities!';
    body = `${count} ${count === 1 ? 'person has' : 'people have'} joined near you. Your next great connection could be waiting.`;
    button = 'Discover who’s new';
    destination = '/discover';
  } else {
    throw new Error('Invalid email notification type');
  }
  const link = new URL(destination, origin).toString();
  const preferences = new URL('/settings/notifications', origin).toString();
  const unsubscribe = new URL(`/unsubscribe?token=${encodeURIComponent(createUnsubscribeToken(userId))}`, origin).toString();
  const viewerText = viewerLinks.map((viewer) => `${viewer.name}: ${viewer.url}`).join('\n');
  const viewerHtml = viewerLinks.map((viewer) => `<a href="${escapeHtml(viewer.url)}">${escapeHtml(viewer.name)}</a>`).join(' · ');
  const text = `${heading}\n\n${body}${viewerText ? `\n\n${viewerText}` : ''}\n\n${button}: ${link}\n\nManage Preferences: ${preferences}\nUnsubscribe: ${unsubscribe}`;
  const html = `<div style="font-family:Arial,sans-serif;background:#f5f3f7;padding:28px;color:#182132">
    <div style="max-width:560px;margin:auto">${emailHeader}
    <div style="background:#fff;border-radius:22px;padding:28px"><h1>${escapeHtml(heading)}</h1><p>${escapeHtml(body)}</p>${viewerHtml ? `<p>${viewerHtml}</p>` : ''}
    <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#e54858;color:#fff;padding:14px 24px;border-radius:14px;text-decoration:none;font-weight:bold">${escapeHtml(button)}</a></p></div>
    <p style="font-size:13px;color:#64748b"><a href="${escapeHtml(preferences)}">Manage Preferences</a> · <a href="${escapeHtml(unsubscribe)}">Unsubscribe</a></p>${emailSpamNote}</div></div>`;
  return { subject, html, text };
}

async function send(type, { to, userId, data, idempotencyKey }) {
  if (!process.env.RESEND_API_KEY || !process.env.FROM_EMAIL) {
    throw new Error('RESEND_API_KEY and FROM_EMAIL must be configured');
  }
  const content = createEmailContent(type, data, userId);
  const resend = new Resend(process.env.RESEND_API_KEY);
  const result = await resend.emails.send(
    { from: process.env.FROM_EMAIL, to, ...content },
    idempotencyKey ? { idempotencyKey } : undefined
  );
  if (result.error) throw new Error(result.error.message || 'Resend failed to send email');
  return { resendId: result.data?.id || '', subject: content.subject };
}

export const sendNewMessageEmail = (options) => send('NEW_MESSAGE', options);
export const sendVibeMatchEmail = (options) => send('VIBE_MATCH', options);
export const sendProfileViewEmail = (options) => send('PROFILE_VIEW', options);
export const sendNewJoinerDigestEmail = (options) => send('NEW_JOINER_DIGEST', options);
