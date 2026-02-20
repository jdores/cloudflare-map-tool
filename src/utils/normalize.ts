/**
 * String normalization utilities for geocoding lookups.
 */

/**
 * Normalize a string for lookup: trim, lowercase, collapse whitespace.
 */
export function normalize(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Build a KV cache key for a city lookup.
 * Format: city:<city>:<state>:<country>
 */
export function buildCityCacheKey(city: string, state: string, country: string): string {
  const parts = ['city', normalize(city)];
  if (state) parts.push(normalize(state));
  if (country) parts.push(normalize(country));
  return parts.join(':');
}

/**
 * Build a KV cache key for a country lookup.
 * Format: country:<country>
 */
export function buildCountryCacheKey(country: string): string {
  return `country:${normalize(country)}`;
}
