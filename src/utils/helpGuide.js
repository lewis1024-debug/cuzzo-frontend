export function getGuideAnswer(question, isAuthenticated = false) {
  const text = String(question || '').toLowerCase();

  if (text.includes('match') || text.includes('swipe')) {
    return isAuthenticated
      ? 'Swipe on people whose profiles you like. When both people select each other, Cuzzo creates a match and you can start chatting.'
      : 'Create an account and complete your profile, then swipe on people you like. A match is created when both people select each other.';
  }

  if (text.includes('profile') || text.includes('photo') || text.includes('bio')) {
    return 'Open Profile or Complete Profile to add photos, update your bio, and keep your location and preferences accurate.';
  }

  if (text.includes('message') || text.includes('chat')) {
    return 'Open Matches, choose a person you matched with, and send your first message. Only matches can chat in Cuzzo.';
  }

  if (text.includes('privacy') || text.includes('block') || text.includes('report')) {
    return 'Use Privacy Choices in Settings to control permissions and visibility. You can also report or block a person from their profile or chat.';
  }

  if (text.includes('get started') || text.includes('register') || text.includes('sign up')) {
    return 'Tap Register, enter your details, verify your phone when prompted, and complete your profile before starting to discover matches.';
  }

  if (text.includes('delete') || text.includes('deactivate') || text.includes('account')) {
    return 'Open Settings and choose Account or Deactivation. Cuzzo asks for a reason before you deactivate, and you can reactivate by logging back in.';
  }

  if (text.includes('notification')) {
    return 'New matches and messages appear through Cuzzo notifications. Check the badge in the navigation and open Matches or Chat to view updates.';
  }

  if (text.includes('password') || text.includes('login') || text.includes('sign in')) {
    return 'Use Login with your registered email and password. If you cannot access the account, use the password recovery option on the login page.';
  }

  return 'Tell me more about which Cuzzo feature you need help with, or choose one of the suggested questions.';
}
