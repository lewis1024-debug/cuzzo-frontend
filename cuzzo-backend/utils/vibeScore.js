import { countSharedInterests, distanceBetweenCoordinatesKm } from './discovery.js';

const clean = (value) => typeof value === 'string' ? value.trim().toLocaleLowerCase() : '';

export function calculateVibeScore(first, second, now = new Date()) {
  const interests = (user) => new Set((user.interests || []).map(clean).filter(Boolean));
  const firstInterests = interests(first);
  const secondInterests = interests(second);
  const total = new Set([...firstInterests, ...secondInterests]).size;
  const shared = countSharedInterests([...firstInterests], [...secondInterests]);
  const firstCity = clean(first.location);
  const secondCity = clean(second.location);
  const sameCountry = clean(first.country) && clean(first.country) === clean(second.country);
  const firstCoords = first.locationCoordinates;
  const secondCoords = second.locationCoordinates;
  const hasCoordinates = [firstCoords?.latitude, firstCoords?.longitude, secondCoords?.latitude, secondCoords?.longitude].every(Number.isFinite);
  const close = hasCoordinates && distanceBetweenCoordinatesKm(firstCoords, secondCoords) <= 50;
  const sameCity = sameCountry && firstCity && firstCity === secondCity;
  const sameState = sameCountry && clean(first.state) && clean(first.state) === clean(second.state);
  const locationScore = sameCity || close ? 30 : sameState ? 15 : 0;
  const ageGap = Number.isFinite(first.age) && Number.isFinite(second.age) ? Math.abs(first.age - second.age) : NaN;
  const ageScore = Number.isFinite(ageGap) ? ageGap <= 3 ? 20 : ageGap <= 7 ? 10 : ageGap <= 12 ? 5 : 0 : 0;
  const recent = (user) => {
    const time = new Date(user.lastSeenAt).getTime();
    return Number.isFinite(time) && time <= now.getTime() && now.getTime() - time <= 7 * 86400000;
  };
  const activityScore = recent(first) && recent(second) ? 10 : 0;
  const remaining = locationScore + ageScore + activityScore;
  return Math.min(99, Math.round(total ? (shared / total) * 40 + remaining : remaining * 100 / 60));
}
