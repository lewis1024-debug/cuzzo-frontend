import Notification from '../models/Notification.js';
import User from '../models/User.js';

const nameOf = async (userId) => (await User.findById(userId).select('name').lean())?.name || 'Someone';
const messageKey = (receiverId, senderId) => `message:${receiverId}:${senderId}`;

export async function createMatchAlerts(firstId, secondId) {
  const [firstName, secondName] = await Promise.all([nameOf(firstId), nameOf(secondId)]);
  await Notification.insertMany([
    { userId: firstId, type: 'match', relatedUserId: secondId, title: 'New match', message: `You and ${secondName} liked each other.` },
    { userId: secondId, type: 'match', relatedUserId: firstId, title: 'New match', message: `You and ${firstName} liked each other.` }
  ]);
}

// One alert per conversation: a newer message replaces the older alert.
export async function createMessageAlert(senderId, receiverId) {
  const name = await nameOf(senderId);
  const eventKey = messageKey(receiverId, senderId);
  await Notification.deleteOne({ eventKey });
  try {
    await Notification.create({
      userId: receiverId, type: 'message', relatedUserId: senderId,
      title: 'New message', message: `${name} sent you a message.`, eventKey
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}

export const readMessageAlert = (receiverId, senderId) =>
  Notification.updateOne({ eventKey: messageKey(receiverId, senderId) }, { $set: { isRead: true } });
