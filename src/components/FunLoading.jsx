import { useEffect, useState } from 'react';
import { getChatMessages, getMatchMessages, getUploadMessages, getWakeUpMessages } from '../utils/funMessages';
import './FunLoading.css';

const messageSources = {
  wake: getWakeUpMessages,
  upload: getUploadMessages,
  match: getMatchMessages,
  chat: getChatMessages
};
const ROTATE_MS = 3500;

export function LoadingSpinner() {
  return <span className="fun-spinner" aria-hidden="true" />;
}

export default function FunLoading({ active, kind, progress, spinner = true }) {
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!active) return undefined;
    const messages = messageSources[kind]();
    let index = 0;
    setMessage(messages[0]);
    const rotate = window.setInterval(() => {
      index += 1;
      setMessage(messages[index % messages.length]);
    }, ROTATE_MS);
    return () => {
      window.clearInterval(rotate);
      setMessage('');
    };
  }, [active, kind]);

  if (!active || !message) return null;
  return (
    <p className="fun-inline" role="status">
      {spinner && <LoadingSpinner />}
      <span>{message}{Number.isFinite(progress) && ` ${progress}%`}</span>
    </p>
  );
}
