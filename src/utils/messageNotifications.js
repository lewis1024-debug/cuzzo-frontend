export function createMessageNotificationHandler({ currentUserId, getActiveConversationId, getSettings, playSound, markUnread }) {
  const seen = new Set();

  return ({ conversationId, senderId, messageId, text, createdAt } = {}) => {
    if (!conversationId || !senderId || String(senderId) === String(currentUserId)) return;
    if (messageId && seen.has(String(messageId))) return;
    if (messageId) {
      seen.add(String(messageId));
      if (seen.size > 200) seen.delete(seen.values().next().value);
    }

    if (String(conversationId) !== String(getActiveConversationId() || '')) {
      markUnread({
        conversationId,
        lastMessageText: text || '',
        lastMessageTime: createdAt || new Date().toISOString(),
        senderId,
        currentUserId
      });
    }

    const settings = getSettings();
    if (settings.sound && settings.messageNotifications) playSound();
  };
}

export function createMessageSound() {
  let context;

  const unlock = () => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    try {
      context ||= new AudioContext();
      if (context.state === 'suspended') {
        context.resume().catch((error) => console.warn('Could not enable message sounds:', error));
      }
    } catch (error) {
      console.warn('Could not enable message sounds:', error);
    }
  };

  return {
    unlock,
    play() {
      if (!context || context.state !== 'running') return;
      try {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const now = context.currentTime;
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(740, now);
        oscillator.frequency.exponentialRampToValueAtTime(480, now + 0.1);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.13, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(now);
        oscillator.stop(now + 0.15);
      } catch (error) {
        console.warn('Could not play message sound:', error);
      }
    },
    close() {
      if (context && context.state !== 'closed') {
        context.close().catch((error) => console.warn('Could not close message audio:', error));
      }
    }
  };
}
