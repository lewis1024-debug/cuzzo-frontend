import { useEffect, useRef, useState } from 'react';
import { formatDuration, buildWaveform } from '../../utils/chatMessages';
import { Mic } from 'lucide-react';

const MIME_TYPES = [
  ['audio/webm;codecs=opus', 'webm'],
  ['audio/mp4', 'm4a'],
  ['audio/ogg;codecs=opus', 'ogg']
];
const CANCEL_DISTANCE = 80;

// Hold to record, release to send, slide left to cancel.
export default function VoiceRecorder({ disabled, onSend, onError, onRecordingChange }) {
  const session = useRef(null);
  const [elapsed, setElapsed] = useState(null);
  const [levels, setLevels] = useState([]);
  const [willCancel, setWillCancel] = useState(false);
  const recording = elapsed !== null;

  const release = (current) => {
    window.clearInterval(current.timer);
    current.stream?.getTracks().forEach((track) => track.stop());
    current.audioContext?.close().catch(() => {});
  };

  const stop = (send) => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    current.send = send;
    if (current.recorder?.state === 'recording') current.recorder.stop();
    else release(current);
    setElapsed(null);
    setLevels([]);
    setWillCancel(false);
    onRecordingChange(false);
  };

  useEffect(() => () => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    current.send = false;
    if (current.recorder?.state === 'recording') current.recorder.stop();
    release(current);
  }, []);

  const start = async (x) => {
    if (session.current) return;
    const current = { x, samples: [], chunks: [], send: false };
    session.current = current;
    try {
      const format = MIME_TYPES.find(([type]) => window.MediaRecorder?.isTypeSupported(type));
      if (!format || !navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
      current.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // The button may have been released while the permission prompt was open.
      if (session.current !== current) {
        release(current);
        return;
      }
      const [mimeType, extension] = format;
      current.recorder = new MediaRecorder(current.stream, { mimeType });
      let analyser = null;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        current.audioContext = new AudioContextClass();
        analyser = current.audioContext.createAnalyser();
        current.audioContext.createMediaStreamSource(current.stream).connect(analyser);
      }
      const buffer = analyser && new Uint8Array(analyser.fftSize);
      current.startedAt = Date.now();
      current.recorder.ondataavailable = (event) => current.chunks.push(event.data);
      current.recorder.onstop = () => {
        const duration = (Date.now() - current.startedAt) / 1000;
        release(current);
        if (!current.send || duration < 1) return;
        onSend({
          blob: new Blob(current.chunks, { type: mimeType.split(';')[0] }),
          extension,
          duration: Math.round(duration),
          waveform: buildWaveform(current.samples)
        });
      };
      current.recorder.start();
      current.timer = window.setInterval(() => {
        if (analyser) {
          analyser.getByteTimeDomainData(buffer);
          const peak = buffer.reduce((max, value) => Math.max(max, Math.abs(value - 128)), 0) / 128;
          current.samples.push(peak);
          setLevels(current.samples.slice(-30));
        }
        const seconds = (Date.now() - current.startedAt) / 1000;
        setElapsed(seconds);
        if (seconds >= 300) stop(true);
      }, 100);
      setElapsed(0);
      onRecordingChange(true);
    } catch (error) {
      if (session.current === current) session.current = null;
      release(current);
      onError(error.name === 'NotAllowedError'
        ? 'Microphone permission was denied.'
        : 'Voice notes are not available on this device or browser.');
    }
  };

  return (
    <>
      {recording && (
        <div className="voice-recording" role="status">
          <span className="voice-recording-dot" aria-hidden="true" />
          <span>{formatDuration(elapsed)}</span>
          <div className="voice-waveform" aria-hidden="true">
            {levels.map((level, index) => (
              <span key={index} style={{ height: `${Math.max(12, Math.min(100, level * 250))}%` }} />
            ))}
          </div>
          <small>{willCancel ? 'Release to cancel' : 'Release to send · slide left to cancel'}</small>
        </div>
      )}
      <button
        type="button"
        className={`composer-send composer-mic${recording ? ' is-recording' : ''}${willCancel ? ' is-cancelling' : ''}`}
        disabled={disabled}
        aria-label="Hold to record a voice note"
        title="Hold to record"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          start(event.clientX);
        }}
        onPointerMove={(event) => {
          if (session.current) setWillCancel(session.current.x - event.clientX > CANCEL_DISTANCE);
        }}
        onPointerUp={(event) => {
          if (session.current) stop(session.current.x - event.clientX <= CANCEL_DISTANCE);
        }}
        onPointerCancel={() => stop(false)}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          // Keyboard users cannot hold, so Enter/Space starts and then sends.
          if (event.detail !== 0) return;
          if (session.current) stop(true);
          else start(0);
        }}
      >
        <Mic size={20} aria-hidden="true" />
      </button>
    </>
  );
}
