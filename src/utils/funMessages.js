const wakeUpMessages = [
  'Got you... relax 😌', 'We are cooking... 👨‍🍳', 'Warming up the servers... 🔥',
  'Almost there, putting on makeup 💄', 'Finding your people... 👀',
  'Hold on, good things take a sec ✨', 'Calm down, we dey come... 😂',
  'No wahala, we dey cook am 🍲', 'Relax, your person dey road 👀',
  'Small small, we dey load am...', 'E don almost ready, hold on! 🔥',
  'We dey find your spec... 💘', 'No rush, better thing dey come ✨',
  'Just dey warm engine... 🚗💨', 'Abeg hold on, Lagos traffic for server too 😭😂'
];

const uploadMessages = [
  'Making you fine fine... ✨', 'Adding small filter, no wahala 😌',
  'This picture go scatter timeline! 🔥', 'Hold on, we dey polish am... 💎',
  'Your fine face dey load... 😍', 'Small small, e don almost ready...',
  'Camera no lie, you fine die! 📸', 'We dey make you shine pass NEPA light 💡😂'
];

const matchMessages = [
  'Checking if na your spec... 👀', 'We dey scan Lagos for you... 🔍',
  'Your person fit dey online now... 💘', 'Small small, love dey come... ✨',
  'No rush, we no go give you anyhow person 😌', 'Checking vibes... 99% match loading... 📶',
  'Hold on, your soulmate dey type... ⌨️😂', 'We dey find person wey go love your wahala ❤️',
  'Calm down, cupid dey work overtime 🏹', 'E fit be your neighbour oh... 👀🏠'
];

const chatMessages = [
  'Opening your gist... 💬', 'Your person dey type... 👀', 'Loading love messages... ❤️'
];

function shuffle(messages) {
  const result = [...messages];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function getWakeUpMessages() { return shuffle(wakeUpMessages); }
export function getUploadMessages() { return shuffle(uploadMessages); }
export function getMatchMessages() { return shuffle(matchMessages); }
export function getChatMessages() { return shuffle(chatMessages); }

export const funCopy = {
  button: 'Got you...',
  wakeSubtext: "First load can take up to 30 seconds - we're waking up for you",
  patience: 'Still cooking... thanks for your patience 🙏',
  back: 'Back',
  requestContinues: 'Your request is still in progress.',
  uploading: (progress) => `Uploading... ${progress}%`,
  uploadError: 'Omo, network do us strong thing. Try again 🙏',
  matchEmpty: 'No new spec yet... but we dey find. Check back in small time 🙏',
  matchError: 'Omo network don do us... Try again',
  refresh: 'Refresh Matches',
  retry: 'Retry'
};
