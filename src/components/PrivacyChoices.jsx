import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';
import './PrivacyChoices.css';

export default function PrivacyChoices() {
  const { pathname } = useLocation();
  const { preferences, error, open, openPreferences, closePreferences, save } = usePrivacy();
  const [externalMedia, setExternalMedia] = useState(false);
  const dialogRef = useRef(null);
  const onLanding = pathname === '/' || pathname === '/landing';
  const visible = open || (onLanding && !preferences);

  useEffect(() => {
    if (open) setExternalMedia(preferences?.externalMedia === true);
  }, [open, preferences]);

  useEffect(() => {
    if (!visible) return undefined;
    const previousFocus = document.activeElement;
    dialogRef.current?.focus();
    return () => {
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [visible]);

  if (!visible) return null;

  const review = () => {
    setExternalMedia(preferences?.externalMedia === true);
    openPreferences();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape' && preferences && open) {
      closePreferences();
    }
    if (event.key !== 'Tab') return;
    const controls = dialogRef.current.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="privacy-choices-backdrop">
      <section ref={dialogRef} tabIndex={-1} onKeyDown={handleKeyDown} className="privacy-choices" role="dialog" aria-modal="true" aria-labelledby="privacy-choices-heading" aria-describedby="privacy-choices-description">
        <div className="privacy-choices-title">
          <span><ShieldCheck size={20} aria-hidden="true" /></span>
          <div>
            <strong id="privacy-choices-heading">Privacy and cookie choices</strong>
          </div>
        </div>
        <p id="privacy-choices-description">Essential storage keeps Cuzzo secure and cannot be switched off. Choose whether to allow optional placeholder photos. You can change your choice in Settings or the footer.</p>
        {open && (
          <div className="privacy-choices-details">
            <label>
              <input type="checkbox" autoFocus checked={externalMedia} onChange={(event) => setExternalMedia(event.target.checked)} />
              <span><strong>Allow optional placeholder photos</strong><small>These may be loaded from Pravatar when a profile has no photo. Your choice is saved on this device.</small></span>
            </label>
          </div>
        )}
        <p className="privacy-choices-links">
          <Link to="/privacy" onClick={closePreferences}>Privacy Policy</Link>
          <span aria-hidden="true">·</span>
          <Link to="/cookies" onClick={closePreferences}>Cookie Policy</Link>
        </p>
        {error && <p className="privacy-choices-error" role="alert">{error}</p>}
        <div className="privacy-choices-actions">
          <button type="button" className="privacy-choices-primary" onClick={() => save(true)}>Accept all</button>
          <button type="button" onClick={() => save(false)}>Reject optional</button>
          {open
            ? <button type="button" onClick={() => save(externalMedia)}>Save choices</button>
            : <button type="button" onClick={review}>Review options</button>}
          {open && preferences && <button type="button" onClick={closePreferences}>Cancel</button>}
        </div>
      </section>
    </div>
  );
}
