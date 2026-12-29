import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import api from '../../api/userApi';
import { formatDuration } from '../../utils/chatMessages';

const flatWaveform = Array.from({ length: 30 }, () => 30);

export default function VoiceNote({ messageId, voice, onError }) {
  const audioRef = useRef(null);
  const [url, setUrl] = useState('');
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState(0);
  const bars = voice.waveform?.length ? voice.waveform : flatWaveform;
  const duration = voice.duration || 0;

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const toggle = async () => {
    if (playing) {
      audioRef.current?.pause();
      return;
    }
    try {
      if (!url) {
        setLoading(true);
        // Voice notes are private, so they are fetched with the session token before playing.
        const response = await api.get(`/chats/messages/${messageId}/voice`, { responseType: 'blob' });
        const nextUrl = URL.createObjectURL(new Blob([response.data], { type: voice.mimeType || 'audio/webm' }));
        audioRef.current.src = nextUrl;
        setUrl(nextUrl);
      }
      await audioRef.current.play();
    } catch (error) {
      console.error('Could not play voice note:', error);
      onError('Could not play this voice note.');
    } finally {
      setLoading(false);
    }
  };

  const played = duration ? position / duration : 0;

  return (
    <div className="voice-note">
      <button type="button" onClick={toggle} disabled={loading} aria-label={playing ? 'Pause voice note' : 'Play voice note'}>
        {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
      </button>
      <div className="voice-waveform" aria-hidden="true">
        {bars.map((level, index) => (
          <span
            key={index}
            className={index / bars.length < played ? 'is-played' : ''}
            style={{ height: `${Math.max(12, level)}%` }}
          />
        ))}
      </div>
      <span className="voice-duration">{formatDuration(position || duration)}</span>
      <audio
        ref={audioRef}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        onEnded={() => setPosition(0)}
      />
    </div>
  );
}
