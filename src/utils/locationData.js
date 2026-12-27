import { COUNTRIES } from './countries.js';
import { iso31661, iso31662 } from 'iso-3166';

export const countryOptions = COUNTRIES;

const countryAliases = {
  Bolivia: 'BO',
  Brunei: 'BN',
  'Congo (Brazzaville)': 'CG',
  'Congo (Democratic Republic)': 'CD',
  'Côte d’Ivoire': 'CI',
  Iran: 'IR',
  Laos: 'LA',
  Micronesia: 'FM',
  Moldova: 'MD',
  Netherlands: 'NL',
  'North Korea': 'KP',
  Palestine: 'PS',
  Russia: 'RU',
  'South Korea': 'KR',
  Syria: 'SY',
  Tanzania: 'TZ',
  Turkey: 'TR',
  'United Kingdom': 'GB',
  'United States': 'US',
  'Vatican City': 'VA',
  Venezuela: 'VE',
  Vietnam: 'VN'
};
const countriesByName = new Map(iso31661.map((country) => [country.name, country.alpha2]));

export const locationStates = Object.fromEntries(COUNTRIES.map((country) => {
  const code = countryAliases[country] || countriesByName.get(country);
  if (!code) throw new Error(`Missing region data for ${country}`);
  const regions = [...new Set(iso31662.filter((region) => region.code.startsWith(`${code}-`))
    .map((region) => region.name))].sort((a, b) => a.localeCompare(b));
  return [country, regions.includes('Other') ? regions : [...regions, 'Other']];
}));
locationStates.Other = ['Other'];

export const getStateOptions = (country) => locationStates[country] || locationStates.Other;

export const updateLocationFields = (form, name, value) => ({
  ...form,
  [name]: value,
  ...(name === 'country' && value !== form.country ? { state: '', location: '' } : {}),
  ...(name === 'state' && form.state && value !== form.state ? { location: '' } : {})
});

export const formatProfileLocation = ({ location, state, country }, showLocality = true) => {
  const parts = showLocality ? [location, state, country] : [country];
  return parts.filter((value, index) => {
    if (typeof value !== 'string' || !value.trim()) return false;
    return parts.findIndex((other) => typeof other === 'string' && other.trim().toLowerCase() === value.trim().toLowerCase()) === index;
  }).map((value) => value.trim()).join(', ');
};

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
