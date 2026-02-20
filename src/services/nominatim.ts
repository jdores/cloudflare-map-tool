/**
 * OpenStreetMap Nominatim geocoding client with rate limiting.
 * Enforces max 1 request per second per OSM usage policy.
 */

export interface NominatimResult {
  lat: number;
  lon: number;
  displayName: string;
}

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org/search';
const USER_AGENT = 'CloudflareProspectMapTool/1.0 (internal sales tool)';
const MIN_REQUEST_INTERVAL_MS = 1100; // slightly over 1s for safety

let lastRequestTime = 0;

/**
 * Wait if necessary to respect Nominatim rate limiting.
 */
async function waitForRateLimit(): Promise<void> {
  const now = Date.now();
  const elapsed = now - lastRequestTime;
  if (elapsed < MIN_REQUEST_INTERVAL_MS) {
    await new Promise((resolve) => setTimeout(resolve, MIN_REQUEST_INTERVAL_MS - elapsed));
  }
  lastRequestTime = Date.now();
}

/**
 * Query Nominatim for a location string.
 * Returns the first result (highest relevance) or null.
 */
export async function geocodeWithNominatim(query: string): Promise<NominatimResult | null> {
  await waitForRateLimit();

  const url = new URL(NOMINATIM_BASE);
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');

  try {
    const response = await fetch(url.toString(), {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      console.error(`Nominatim returned status ${response.status} for query "${query}"`);
      return null;
    }

    const results = (await response.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>;

    if (!results || results.length === 0) {
      console.log(`Nominatim returned no results for query "${query}"`);
      return null;
    }

    return {
      lat: parseFloat(results[0].lat),
      lon: parseFloat(results[0].lon),
      displayName: results[0].display_name,
    };
  } catch (error) {
    console.error(`Nominatim request failed for query "${query}":`, error);

    // Retry once after delay
    try {
      await new Promise((resolve) => setTimeout(resolve, MIN_REQUEST_INTERVAL_MS));
      lastRequestTime = Date.now();

      const retryResponse = await fetch(url.toString(), {
        headers: {
          'User-Agent': USER_AGENT,
          'Accept': 'application/json',
        },
      });

      if (!retryResponse.ok) return null;

      const retryResults = (await retryResponse.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;

      if (!retryResults || retryResults.length === 0) return null;

      return {
        lat: parseFloat(retryResults[0].lat),
        lon: parseFloat(retryResults[0].lon),
        displayName: retryResults[0].display_name,
      };
    } catch (retryError) {
      console.error(`Nominatim retry also failed for query "${query}":`, retryError);
      return null;
    }
  }
}
