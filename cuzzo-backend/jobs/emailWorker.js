import cron from 'node-cron';
import { processPendingEmails, queueDailyJoinerDigests } from '../services/notificationQueue.js';
import User from '../models/User.js';

const run = (task) => () => Promise.resolve().then(task).catch((error) => console.error('Email worker failed:', error));

export function startEmailWorker() {
  const options = { timezone: 'Africa/Lagos', noOverlap: true };
  const tasks = [
    cron.schedule('* * * * *', run(() => User.updateMany(
      { isOnline: true, $or: [{ lastSeenAt: null }, { lastSeenAt: { $lte: new Date(Date.now() - 5 * 60 * 1000) } }] },
      { $set: { isOnline: false } }
    )), options),
    cron.schedule('*/15 * * * *', run(() => processPendingEmails(['NEW_MESSAGE', 'VIBE_MATCH'])), options),
    cron.schedule('0 */6 * * *', run(() => processPendingEmails(['PROFILE_VIEW'])), options),
    cron.schedule('0 9 * * *', run(async () => {
      await queueDailyJoinerDigests();
      await processPendingEmails(['NEW_JOINER_DIGEST']);
    }), options)
  ];
  run(async () => {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Lagos' }).format(new Date()));
    if (hour >= 9) {
      await queueDailyJoinerDigests();
      await processPendingEmails(['NEW_JOINER_DIGEST']);
    }
    await processPendingEmails(['NEW_MESSAGE', 'VIBE_MATCH', 'PROFILE_VIEW']);
  })();
  return () => tasks.forEach((task) => task.stop());
}
