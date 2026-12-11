import { useMemo, useState } from 'react';
import { DISCOVER_INTEREST_GROUPS } from '../utils/discoverOptions';
import './InterestPicker.css';

export default function InterestPicker({ value = [], onChange, disabled = false }) {
  const [search, setSearch] = useState('');
  const normalizedSearch = search.trim().toLowerCase();
  const selectedInterests = useMemo(
    () => value.filter((interest) => Object.values(DISCOVER_INTEREST_GROUPS).flat().includes(interest)),
    [value]
  );
  const visibleGroups = Object.entries(DISCOVER_INTEREST_GROUPS)
    .map(([group, interests]) => [
      group,
      interests.filter((interest) => !normalizedSearch || interest.toLowerCase().includes(normalizedSearch))
    ])
    .filter(([, interests]) => interests.length > 0);
  const toggleInterest = (interest) => {
    const next = value.includes(interest)
      ? value.filter((item) => item !== interest)
      : [...value, interest];
    onChange(next);
  };

  return (
    <div className="interest-picker" role="group" aria-label="Interests">
      {selectedInterests.length > 0 && (
        <section className="interest-selected" aria-label="Selected interests">
          <h3>Selected · {selectedInterests.length}</h3>
          <div className="interest-group-options">
            {selectedInterests.map((interest) => (
              <button
                key={interest}
                type="button"
                className="interest-chip selected"
                onClick={() => toggleInterest(interest)}
                disabled={disabled}
                aria-pressed="true"
              >
                {interest}
              </button>
            ))}
          </div>
        </section>
      )}
      <label className="interest-search">
        <span className="sr-only">Search interests</span>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search interests"
          disabled={disabled}
        />
      </label>
      {visibleGroups.map(([group, interests]) => (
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
