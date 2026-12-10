import { DISCOVER_INTERESTS } from '../utils/discoverOptions';
import './InterestPicker.css';

export default function InterestPicker({ value = [], onChange, disabled = false }) {
  const toggleInterest = (interest) => {
    const next = value.includes(interest)
      ? value.filter((item) => item !== interest)
      : [...value, interest];
    onChange(next);
  };

  return (
    <div className="interest-picker" role="group" aria-label="Interests">
      {DISCOVER_INTERESTS.map((interest) => {
        const selected = value.includes(interest);
        return (
          <button
            key={interest}
            type="button"
            className={`interest-chip ${selected ? 'selected' : ''}`}
            onClick={() => toggleInterest(interest)}
            disabled={disabled}
            aria-pressed={selected}
          >
            {interest}
          </button>
        );
      })}
    </div>
  );
}
