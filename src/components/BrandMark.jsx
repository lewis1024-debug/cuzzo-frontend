import { Sparkles } from 'lucide-react';
import './BrandMark.css';

export default function BrandMark({ variant = 'nav' }) {
  return (
    <span className={`brand-lockup brand-lockup--${variant}`} aria-hidden="true">
      <span className="brand-lockup-icon">
        <img src="/cuzzo-logo.png" alt="" draggable="false" />
        <Sparkles className="brand-lockup-sparkle" size={14} strokeWidth={2.2} />
      </span>
      <span className="brand-lockup-copy">
        <span className="brand-lockup-name">Cuzzo</span>
        <span className="brand-lockup-tagline">Real connections</span>
      </span>
    </span>
  );
}
