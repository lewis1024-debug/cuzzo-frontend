import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import {
  createEmailContent, sendNewMessageEmail, sendVibeMatchEmail,
  sendProfileViewEmail, sendNewJoinerDigestEmail
} from '../services/emailService.js';

const userId = '507f1f77bcf86cd799439011';
const senderId = '507f1f77bcf86cd799439012';
const samples = [
  ['NEW_MESSAGE', { senderName: 'Alex', senderId, previewText: 'Hey! How is your day going?' }, sendNewMessageEmail],
  ['VIBE_MATCH', { senderName: 'Alex', senderId, matchScore: 87 }, sendVibeMatchEmail],
  ['PROFILE_VIEW', { viewerCount: 1, viewers: [{ id: senderId, name: 'Alex' }] }, sendProfileViewEmail],
  ['NEW_JOINER_DIGEST', { newUserCount: 3 }, sendNewJoinerDigestEmail]
];

const addressIndex = process.argv.indexOf('--to');
const to = addressIndex >= 0 ? process.argv[addressIndex + 1] : '';
const send = process.argv.includes('--send');
if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
  throw new Error('Provide your own email with --to you@example.com');
}
for (const [type, data] of samples) {
  console.log(`${type}: ${createEmailContent(type, data, userId).subject}`);
}
if (!send) {
  console.log('Dry run only. Add --send to send these four sample emails.');
} else {
  if (!stdin.isTTY) throw new Error('Sending requires an interactive terminal for confirmation.');
  const prompt = createInterface({ input: stdin, output: stdout });
  const answer = await prompt.question(`Send four sample emails to ${to}? Type SEND to confirm: `);
  prompt.close();
  if (answer !== 'SEND') throw new Error('Sending cancelled.');
  for (const [, data, sendEmail] of samples) {
    const result = await sendEmail({ to, userId, data });
    console.log(`Sent: ${result.subject} (${result.resendId})`);
  }
}
