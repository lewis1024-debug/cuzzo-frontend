import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';
import './PrivacyChoices.css';

export default function PrivacyChoices() {
  const { pathname } = useLocation();
  const { preferences, error, open, openPreferences, closePreferences, save } = usePrivacy();
  const [externalMedia, setExternalMedia] = useState(false);
  const onLanding = pathname === '/' || pathname === '/landing';

  useEffect(() => {
    if (open) setExternalMedia(preferences?.externalMedia === true);
  }, [open, preferences]);

  if (!open && (!onLanding || preferences)) return null;

  const review = () => {
    setExternalMedia(preferences?.externalMedia === true);
    openPreferences();
  };

  return (
    <section className="privacy-choices" aria-labelledby="privacy-choices-heading">
      <div className="privacy-choices-title">
        <span><ShieldCheck size={20} aria-hidden="true" /></span>
        <div>
          <strong id="privacy-choices-heading">Your privacy, your choice</strong>
          <p>Review how Cuzzo uses browser storage and optional content.</p>
        </div>
      </div>
      <p>Essential storage keeps your sign-in, app preferences and this choice working. It cannot be switched off here.</p>
      {open && (
        <div className="privacy-choices-details">
          <label>
            <input type="checkbox" checked={externalMedia} onChange={(event) => setExternalMedia(event.target.checked)} />
            <span><strong>Optional landing-page photos</strong><small>Load stock photos from Unsplash. Unsplash receives your network information when photos load.</small></span>
          </label>
          <p>Google Fonts and providers needed for app features may still receive network information. This choice only controls landing-page stock photos. No analytics or advertising trackers are currently integrated in this app.</p>
        </div>
      )}
      <p><Link to="/privacy" onClick={closePreferences}>Read the draft Privacy Policy</Link>. Change these choices later in the footer or Settings.</p>
      {error && <p className="privacy-choices-error" role="alert">{error}</p>}
      <div className="privacy-choices-actions">
        {open ? (
          <>
            <button type="button" className="privacy-choices-primary" onClick={() => save(externalMedia)}>Save choices</button>
            <button type="button" onClick={() => save(false)}>Reject optional</button>
            {preferences && <button type="button" onClick={closePreferences}>Cancel</button>}
          </>
        ) : (
          <>
            <button type="button" className="privacy-choices-primary" onClick={() => save(true)}>Allow photos</button>
            <button type="button" onClick={() => save(false)}>Reject optional</button>
            <button type="button" onClick={review}>Review options</button>
          </>
        )}
      </div>
    </section>
  );
}
