import EmailPreference from '../models/EmailPreference.js';
import User from '../models/User.js';

export const PREFERENCE_KEYS = ['newMessage', 'vibeMatch', 'profileView', 'newJoiner'];
export const TYPE_PREFERENCE = {
  NEW_MESSAGE: 'newMessage',
  VIBE_MATCH: 'vibeMatch',
  PROFILE_VIEW: 'profileView',
  NEW_JOINER_DIGEST: 'newJoiner'
};

export async function getEmailPreference(userId) {
  let preference = await EmailPreference.findOne({ userId });
  if (preference) return preference;
  const user = await User.findById(userId).select('preferences.emailNotifications').lean();
  if (!user) return null;
  const enabled = user.preferences?.emailNotifications !== false;
  try {
    preference = await EmailPreference.findOneAndUpdate(
      { userId },
      { $setOnInsert: { userId, newMessage: enabled, vibeMatch: enabled, profileView: enabled, newJoiner: enabled } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    preference = await EmailPreference.findOne({ userId });
  }
  return preference;
}
