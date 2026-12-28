import BlockedWord from '../models/BlockedWord.js';
import Report from '../models/Report.js';

export async function flagBlockedContent(userId, text, contentType, messageId) {
  if (typeof text !== 'string' || !text.trim()) return false;
  const words = await BlockedWord.find().select('word').lean();
  const lower = text.toLowerCase();
  const blocked = words.some(({ word }) => word && lower.includes(word.toLowerCase()));
  const phone = /(?:^|[^\d])\+?\d[\d\s().-]{5,}\d(?:$|[^\d])/.test(text);
  const instagram = /(?:^|[^\w.@])@[a-z0-9_][a-z0-9_.]{0,29}\b|(?:instagram\.com|instagr\.am)\/[a-z0-9_.]+/i.test(text);
  if (!blocked && !phone && !instagram) return false;
  await Report.create({
    reportedUser: userId,
    reason: 'Auto-flagged: blocked content',
    contentType,
    ...(messageId ? { messageId } : {})
  });
  return true;
}
