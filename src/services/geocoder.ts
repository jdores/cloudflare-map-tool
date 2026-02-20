/**
 * Three-tier geocoding service:
 * 1. Static lookup table (bundled JSON)
 * 2. KV cache (previously resolved Nominatim results)
 * 3. Nominatim fallback (external API, results cached to KV)
 */

import citiesData from '../data/cities.json';
import countriesData from '../data/countries.json';
import { normalize, buildCityCacheKey, buildCountryCacheKey } from '../utils/normalize';
import { geocodeWithNominatim } from './nominatim';

interface CityEntry {
  city: string;
  state: string;
  country: string;
  country_name: string;
  lat: number;
  lon: number;
}

interface CountryEntry {
  country: string;
  code: string;
  lat: number;
  lon: number;
}

interface CacheEntry {
  lat: number;
  lon: number;
  source: string;
  cachedAt: string;
}

export interface GeocodeResult {
  lat: number;
  lon: number;
  label: string;
}

const cities = citiesData as CityEntry[];
const countries = countriesData as CountryEntry[];

/**
 * Pre-built index: normalized city name → array of matching entries.
 * Built once at module load for O(1) city name lookups.
 */
const cityIndex = new Map<string, CityEntry[]>();
for (const c of cities) {
  const key = normalize(c.city);
  const existing = cityIndex.get(key);
  if (existing) {
    existing.push(c);
  } else {
    cityIndex.set(key, [c]);
  }
}

/**
 * Lookup a city in the static table.
 * Matches on normalized city name, optionally narrowed by state and country.
 */
function lookupCityStatic(city: string, state: string, country: string): GeocodeResult | null {
  const normCity = normalize(city);
  const normState = normalize(state);
  const normCountry = normalize(country);

  const candidates = cityIndex.get(normCity);
  if (!candidates) return null;

  const matches = candidates.filter((c) => {
    if (normState && normalize(c.state) !== normState) return false;
    if (normCountry) {
      if (normalize(c.country) !== normCountry && normalize(c.country_name) !== normCountry) {
        return false;
      }
    }
    return true;
  });

  if (matches.length === 0) return null;

  // If multiple matches, prefer exact state+country match, otherwise take first
  const entry = matches[0];
  const labelParts = [entry.city];
  if (entry.state) labelParts.push(entry.state);
  labelParts.push(entry.country_name);

  return {
    lat: entry.lat,
    lon: entry.lon,
    label: labelParts.join(', '),
  };
}

/**
 * Lookup a country in the static table.
 */
function lookupCountryStatic(country: string): GeocodeResult | null {
  const normCountry = normalize(country);

  const entry = countries.find(
    (c) => normalize(c.country) === normCountry || normalize(c.code) === normCountry
  );

  if (!entry) return null;

  return {
    lat: entry.lat,
    lon: entry.lon,
    label: entry.country,
  };
}

/**
 * Check KV cache for a geocoding result.
 */
async function lookupKvCache(
  kv: KVNamespace,
  cacheKey: string
): Promise<GeocodeResult | null> {
  try {
    const cached = await kv.get(cacheKey, 'json') as CacheEntry | null;
    if (cached) {
      return {
        lat: cached.lat,
        lon: cached.lon,
        label: '', // Label will be rebuilt by caller
      };
    }
  } catch (error) {
    console.error(`KV cache read failed for key "${cacheKey}":`, error);
  }
  return null;
}

/**
 * Store a geocoding result in KV cache.
 */
async function storeKvCache(
  kv: KVNamespace,
  cacheKey: string,
  lat: number,
  lon: number,
  source: string
): Promise<void> {
  const entry: CacheEntry = {
    lat,
    lon,
    source,
    cachedAt: new Date().toISOString(),
  };
  try {
    await kv.put(cacheKey, JSON.stringify(entry));
  } catch (error) {
    console.error(`KV cache write failed for key "${cacheKey}":`, error);
  }
}

/**
 * Build a Nominatim query string from city/state/country fields.
 */
function buildNominatimQuery(city: string, state: string, country: string): string {
  const parts: string[] = [];
  if (city) parts.push(city.trim());
  if (state) parts.push(state.trim());
  if (country) parts.push(country.trim());
  return parts.join(', ');
}

/**
 * Geocode a single row.
 * Priority: lat/lon > city lookup > country lookup
 */
export async function geocodeRow(
  row: {
    city: string;
    state: string;
    country: string;
    lat: number | null;
    lon: number | null;
    rowNumber: number;
  },
  kvCache: KVNamespace
): Promise<{ result: GeocodeResult | null; error: string | null }> {
  // 1. If lat/lon provided, use directly
  if (row.lat !== null && row.lon !== null) {
    if (row.lat < -90 || row.lat > 90) {
      return {
        result: null,
        error: `Invalid latitude ${row.lat} on row ${row.rowNumber}. Must be between -90 and 90.`,
      };
    }
    if (row.lon < -180 || row.lon > 180) {
      return {
        result: null,
        error: `Invalid longitude ${row.lon} on row ${row.rowNumber}. Must be between -180 and 180.`,
      };
    }
    return {
      result: { lat: row.lat, lon: row.lon, label: `${row.lat}, ${row.lon}` },
      error: null,
    };
  }

  // Check for partial lat/lon
  if ((row.lat !== null && row.lon === null) || (row.lat === null && row.lon !== null)) {
    return {
      result: null,
      error: `Row ${row.rowNumber} has latitude but no longitude (or vice versa). Both are required.`,
    };
  }

  // 2. City-based lookup
  if (row.city) {
    const cacheKey = buildCityCacheKey(row.city, row.state, row.country);

    // 2a. Static table
    const staticResult = lookupCityStatic(row.city, row.state, row.country);
    if (staticResult) return { result: staticResult, error: null };

    // 2b. KV cache
    const kvResult = await lookupKvCache(kvCache, cacheKey);
    if (kvResult) {
      const labelParts = [row.city];
      if (row.state) labelParts.push(row.state);
      if (row.country) labelParts.push(row.country);
      kvResult.label = labelParts.join(', ');
      return { result: kvResult, error: null };
    }

    // 2c. Nominatim fallback
    const query = buildNominatimQuery(row.city, row.state, row.country);
    console.log(`Nominatim fallback for city query: "${query}" (row ${row.rowNumber})`);
    const nominatimResult = await geocodeWithNominatim(query);
    if (nominatimResult) {
      await storeKvCache(kvCache, cacheKey, nominatimResult.lat, nominatimResult.lon, 'nominatim');
      const labelParts = [row.city];
      if (row.state) labelParts.push(row.state);
      if (row.country) labelParts.push(row.country);
      return {
        result: {
          lat: nominatimResult.lat,
          lon: nominatimResult.lon,
          label: labelParts.join(', '),
        },
        error: null,
      };
    }

    const inputDesc = [row.city, row.state, row.country].filter(Boolean).join(', ');
    return {
      result: null,
      error: `Could not geocode "${inputDesc}" (row ${row.rowNumber}). Check the city, state, and country values.`,
    };
  }

  // 3. Country-only lookup
  if (row.country) {
    const cacheKey = buildCountryCacheKey(row.country);

    // 3a. Static table
    const staticResult = lookupCountryStatic(row.country);
    if (staticResult) return { result: staticResult, error: null };

    // 3b. KV cache
    const kvResult = await lookupKvCache(kvCache, cacheKey);
    if (kvResult) {
      kvResult.label = row.country;
      return { result: kvResult, error: null };
    }

    // 3c. Nominatim fallback
    console.log(`Nominatim fallback for country query: "${row.country}" (row ${row.rowNumber})`);
    const nominatimResult = await geocodeWithNominatim(row.country);
    if (nominatimResult) {
      await storeKvCache(kvCache, cacheKey, nominatimResult.lat, nominatimResult.lon, 'nominatim');
      return {
        result: {
          lat: nominatimResult.lat,
          lon: nominatimResult.lon,
          label: row.country,
        },
        error: null,
      };
    }

    return {
      result: null,
      error: `Could not geocode country "${row.country}" (row ${row.rowNumber}). Check the country name or code.`,
    };
  }

  // If only state is provided (no city, no country), try to interpret it as a country
  if (row.state) {
    // User may have put a country name in the state column
    const staticResult = lookupCountryStatic(row.state);
    if (staticResult) return { result: staticResult, error: null };

    // Try Nominatim
    console.log(`Nominatim fallback for state-as-location query: "${row.state}" (row ${row.rowNumber})`);
    const nominatimResult = await geocodeWithNominatim(row.state);
    if (nominatimResult) {
      const cacheKey = buildCountryCacheKey(row.state);
      await storeKvCache(kvCache, cacheKey, nominatimResult.lat, nominatimResult.lon, 'nominatim');
      return {
        result: {
          lat: nominatimResult.lat,
          lon: nominatimResult.lon,
          label: row.state,
        },
        error: null,
      };
    }

    return {
      result: null,
      error: `Could not geocode "${row.state}" (row ${row.rowNumber}). This value was in the "state" column — did you mean to put it in the "city" or "country" column?`,
    };
  }

  // No usable data in this row
  return {
    result: null,
    error: `Row ${row.rowNumber} has no location data. Provide at least a city, country, or lat/lon coordinates.`,
  };
}
