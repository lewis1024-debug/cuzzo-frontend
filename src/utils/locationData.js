export const countryOptions = [
  'Nigeria',
  'Ghana',
  'Kenya',
  'South Africa',
  'United States',
  'United Kingdom',
  'Canada',
  'India',
  'United Arab Emirates',
  'Other'
];

export const locationStates = {
  Nigeria: [
    'Lagos',
    'Abuja',
    'Rivers',
    'Oyo',
    'Kano',
    'Kaduna',
    'Enugu',
    'Delta',
    'Ogun',
    'Akwa Ibom',
    'Anambra',
    'Borno',
    'Edo',
    'Imo',
    'Osun',
    'Ondo',
    'Plateau',
    'Katsina',
    'Benue',
    'Other'
  ],
  Ghana: ['Accra', 'Kumasi', 'Tamale', 'Cape Coast', 'Takoradi', 'Tema', 'Other'],
  Kenya: ['Nairobi', 'Mombasa', 'Kisumu', 'Nakuru', 'Eldoret', 'Kakamega', 'Other'],
  'South Africa': ['Johannesburg', 'Cape Town', 'Durban', 'Pretoria', 'Bloemfontein', 'Other'],
  'United States': ['California', 'Texas', 'New York', 'Florida', 'Illinois', 'Georgia', 'Washington', 'Colorado', 'Arizona', 'Other'],
  'United Kingdom': ['London', 'Manchester', 'Birmingham', 'Leeds', 'Glasgow', 'Liverpool', 'Other'],
  Canada: ['Ontario', 'Alberta', 'British Columbia', 'Quebec', 'Manitoba', 'Nova Scotia', 'Other'],
  India: ['Delhi', 'Mumbai', 'Bengaluru', 'Chennai', 'Kolkata', 'Hyderabad', 'Pune', 'Other'],
  'United Arab Emirates': ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Other'],
  Other: ['Other']
};

export const getStateOptions = (country) => locationStates[country] || locationStates.Other;

export const rankProfilesByLocation = (profiles, currentUserLocation) => {
  const currentCountry = (currentUserLocation?.country || '').trim().toLowerCase();
  const currentState = (currentUserLocation?.state || '').trim().toLowerCase();

  return [...profiles].sort((a, b) => {
    const aCountry = (a.country || '').trim().toLowerCase();
    const aState = (a.state || '').trim().toLowerCase();
    const bCountry = (b.country || '').trim().toLowerCase();
    const bState = (b.state || '').trim().toLowerCase();

    const aSameCountry = aCountry === currentCountry;
    const bSameCountry = bCountry === currentCountry;
    const aSameState = aSameCountry && aState === currentState;
    const bSameState = bSameCountry && bState === currentState;

    if (aSameState && !bSameState) return -1;
    if (!aSameState && bSameState) return 1;
    if (aSameCountry && !bSameCountry) return -1;
    if (!aSameCountry && bSameCountry) return 1;
    return 0;
  });
};
