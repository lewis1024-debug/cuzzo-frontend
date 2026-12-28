import { useEffect, useState } from 'react';
import { funCopy, getChatMessages, getMatchMessages, getUploadMessages, getWakeUpMessages } from '../utils/funMessages';
import './FunLoading.css';

const settings = {
  wake: { getMessages: getWakeUpMessages, delay: 2000, interval: 2500 },
  upload: { getMessages: getUploadMessages, delay: 1500, interval: 2000 },
  match: { getMessages: getMatchMessages, delay: 2000, interval: 2500 },
  chat: { getMessages: getChatMessages, delay: 2000, interval: 2500 }
};

export default function FunLoading({ active, kind, progress, background = false }) {
  const [state, setState] = useState({ visible: false, index: 0, messages: [], patient: false });
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!active) {
      setState({ visible: false, index: 0, messages: [], patient: false });
      setDismissed(false);
      return undefined;
    }
    const { getMessages, interval } = settings[kind];
    const delay = background ? 1000 : settings[kind].delay;
    setState({ visible: false, index: 0, messages: getMessages(), patient: false });
    let rotate;
    const show = window.setTimeout(() => {
      setState((current) => ({ ...current, visible: true }));
      rotate = window.setInterval(() => setState((current) => ({ ...current, index: current.index + 1 })), interval);
    }, delay);
    const patient = window.setTimeout(() => setState((current) => ({ ...current, patient: true })), 15000);
    return () => {
      window.clearTimeout(show);
      window.clearInterval(rotate);
      window.clearTimeout(patient);
    };
  }, [active, kind, background]);

  if (!active || !state.visible || dismissed || !state.messages.length) return null;
  const content = (
    <div className="fun-loading-content" role="status" aria-live="polite">
      {kind === 'match' && <div className="fun-skeletons" aria-hidden="true"><span /><span /><span /></div>}
      <p>{state.messages[state.index % state.messages.length]}</p>
      {kind === 'wake' && <small>{funCopy.wakeSubtext}</small>}
      {kind === 'wake' && state.patient && <small>{funCopy.patience}</small>}
      {kind === 'upload' && Number.isFinite(progress) ? (
        <div className="fun-progress"><span>{funCopy.uploading(progress)}</span><progress max="100" value={progress} /></div>
      ) : <span className="fun-dots" aria-hidden="true"><i /><i /><i /></span>}
      {kind === 'wake' && !background && <><button type="button" onClick={() => setDismissed(true)}>{funCopy.back}</button><small>{funCopy.requestContinues}</small></>}
    </div>
  );
  return kind === 'wake' ? <div className={background ? 'fun-loading-background' : 'fun-loading-overlay'}>{content}</div> : content;
}
