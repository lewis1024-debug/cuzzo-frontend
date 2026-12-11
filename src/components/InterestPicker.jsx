import { DISCOVER_INTEREST_GROUPS } from '../utils/discoverOptions';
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
      {Object.entries(DISCOVER_INTEREST_GROUPS).map(([group, interests]) => (
        <section className="interest-group" key={group} aria-label={group}>
          <h3>{group}</h3>
          <div className="interest-group-options" role="group" aria-label={group}>
            {interests.map((interest) => {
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
        </section>
      ))}
    </div>
  );
}
