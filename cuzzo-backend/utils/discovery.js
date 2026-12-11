const EARTH_RADIUS_KM = 6371;

export const countSharedInterests = (first = [], second = []) => {
  const normalize = (interests) => (Array.isArray(interests) ? interests : [])
    .filter((interest) => typeof interest === 'string')
    .map((interest) => interest.toLocaleLowerCase());
  const firstInterests = new Set(normalize(first));
  return new Set(
    normalize(second).filter((interest) => firstInterests.has(interest))
  ).size;
};

export const distanceBetweenCoordinatesKm = (first, second) => {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDifference = toRadians(second.latitude - first.latitude);
  const longitudeDifference = toRadians(second.longitude - first.longitude);
  const haversine = Math.min(1, Math.sin(latitudeDifference / 2) ** 2
    + Math.cos(toRadians(first.latitude))
    * Math.cos(toRadians(second.latitude))
    * Math.sin(longitudeDifference / 2) ** 2);
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

export const hasProfilePhoto = (user) => {
  const profilePhoto = typeof user.profilePic === 'string' ? user.profilePic.trim() : '';
  return Boolean(
    (profilePhoto && !profilePhoto.includes('via.placeholder.com'))
    || user.photos?.some((photo) => typeof photo === 'string' && photo.trim())
  );
};
