/**
 * Cron job: Fetch Cloudflare datacenter locations from the network page.
 *
 * 1. Fetch https://www.cloudflare.com/en-gb/network/ with Accept: text/markdown
 * 2. Parse city/country names from the response (markdown or HTML fallback)
 * 3. Geocode each location using the geocoder service
 * 4. Store results in KV DATACENTERS namespace
 */

import { geocodeRow } from './geocoder';

interface DatacenterLocation {
  city: string;
  country: string;
  lat: number;
  lon: number;
  region: string;
}

interface DatacenterData {
  lastUpdated: string;
  locations: DatacenterLocation[];
}

const CF_NETWORK_URL = 'https://www.cloudflare.com/en-gb/network/';
const DATACENTERS_KV_KEY = 'datacenter_locations';

/**
 * Convert HTML to plain text suitable for the city parser.
 *
 * The Cloudflare network page sometimes returns HTML instead of markdown
 * (especially when fetched from within a Cloudflare Worker). This function
 * converts the HTML to a line-per-element text format that the existing
 * parseCitiesFromMarkdown() can parse.
 *
 * Strategy: replace closing tags and <br> with newlines, strip remaining tags,
 * decode common HTML entities, collapse blank lines.
 */
function htmlToText(html: string): string {
  return html
    // Replace closing tags with newlines (each element's text ends up on its own line)
    .replace(/<\/[^>]*>/g, '\n')
    // Replace <br> variants with newlines
    .replace(/<br\s*\/?>/gi, '\n')
    // Strip remaining HTML tags
    .replace(/<[^>]*>/g, '')
    // Decode common HTML entities
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&copy;/g, '©')
    .replace(/&nbsp;/g, ' ')
    // Collapse multiple blank lines
    .replace(/\n{3,}/g, '\n\n');
}

/**
 * Parse city names from the Cloudflare network page markdown.
 *
 * The page format (via Markdown for Agents) lists datacenter cities as:
 *   City, CountryCode\*
 *   City, CountryCode
 *   CityOnly\*          (no country code — e.g. "Taipei\*")
 *
 * Each on its own line, grouped under region headings like "North America", "Europe", etc.
 * The \* suffix indicates certain datacenter tiers and should be stripped.
 */
function parseCitiesFromMarkdown(markdown: string): Array<{ city: string; country: string; region: string }> {
  const locations: Array<{ city: string; country: string; region: string }> = [];
  const seen = new Set<string>();

  // Known region headings that precede city lists
  const regionHeadings = [
    'north america', 'latin america', 'africa', 'europe',
    'middle east', 'asia', 'mainland china', 'oceania',
    'south america', 'central america',
  ];

  const lines = markdown.split('\n');
  let currentRegion = '';

  for (const line of lines) {
    const trimmed = line.trim();

    // Skip empty lines
    if (!trimmed) continue;

    // Detect region headings (they start city list sections)
    const lower = trimmed.toLowerCase();
    const matchedRegion = regionHeadings.find((r) => lower === r || lower.startsWith(r));
    if (matchedRegion) {
      currentRegion = trimmed; // Preserve original casing
      continue;
    }

    // Detect end of city section (headings, links, horizontal rules, frontmatter)
    if (trimmed.startsWith('#') || trimmed.startsWith('[') || trimmed.startsWith('!') || trimmed === '---') {
      // "### Data Center Locations" heading starts the section but isn't a region
      if (lower.includes('data center locations') || lower.includes('data centre locations')) {
        currentRegion = ''; // Wait for a region heading
      }
      continue;
    }

    // Only parse cities if we're inside a region section
    if (!currentRegion) continue;

    // Match "City, CountryCode" pattern (with optional \* suffix)
    // Pattern: one or more words, comma, 2-letter country code, optional backslash-star
    const match = trimmed.match(/^(.+),\s*([A-Z]{2})\\\*?\s*$/);
    if (match) {
      const city = match[1].trim();
      const countryCode = match[2].trim();

      // Validate it looks like a real city entry
      if (city.length > 0 && city.length < 80 && !city.includes('http') && !city.includes('[')) {
        const key = `${city.toLowerCase()}:${countryCode.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          locations.push({ city, country: countryCode, region: currentRegion });
        }
      }
      continue;
    }

    // Also match without backslash: "City, CC*" or "City, CC"
    const matchAlt = trimmed.match(/^(.+),\s*([A-Z]{2})\*?\s*$/);
    if (matchAlt) {
      const city = matchAlt[1].trim();
      const countryCode = matchAlt[2].trim();

      if (city.length > 0 && city.length < 80 && !city.includes('http') && !city.includes('[')) {
        const key = `${city.toLowerCase()}:${countryCode.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          locations.push({ city, country: countryCode, region: currentRegion });
        }
      }
      continue;
    }

    // Fallback: city name without country code (e.g. "Taipei\*", "Taipei*")
    // On the CF network page, city-only entries always carry a trailing asterisk.
    // We require the * suffix to avoid matching navigation/footer text that
    // htmlToText() flattens into plain lines (e.g. "COMPANY", "Trust", "Sign up").
    if (!trimmed.includes(',') && /\\\*$|\*$/.test(trimmed)) {
      const cityOnly = trimmed.replace(/\\\*$/, '').replace(/\*$/, '').trim();
      if (
        cityOnly.length > 1 &&
        cityOnly.length < 80 &&
        /^[A-ZÀ-Ý]/.test(cityOnly) &&
        !/^[A-ZÀ-Ý\s]+$/.test(cityOnly) && // reject ALL UPPERCASE (nav items)
        !cityOnly.includes('http') &&
        !cityOnly.includes('[') &&
        !cityOnly.includes('!')
      ) {
        const key = `${cityOnly.toLowerCase()}:`;
        if (!seen.has(key)) {
          seen.add(key);
          locations.push({ city: cityOnly, country: '', region: currentRegion });
        }
      }
    }
  }

  return locations;
}

/**
 * Fetch and process Cloudflare datacenter locations.
 */
export async function fetchDatacenterLocations(
  kvDatacenters: KVNamespace,
  kvGeocodeCache: KVNamespace
): Promise<void> {
  console.log('Cron: Starting datacenter location refresh');

  let pageText: string;
  try {
    const response = await fetch(CF_NETWORK_URL, {
      headers: {
        'Accept': 'text/markdown',
        'User-Agent': 'CloudflareProspectMapTool/1.0 (internal sales tool)',
      },
    });

    if (!response.ok) {
      console.error(`Cron: Failed to fetch CF network page. Status: ${response.status}`);
      return;
    }

    const rawBody = await response.text();
    const contentType = response.headers.get('content-type') || '';
    console.log(`Cron: Fetched CF network page (${rawBody.length} chars, content-type: ${contentType})`);

    // Detect HTML response and convert to text for parsing
    const isHtml = contentType.includes('text/html') || rawBody.trimStart().startsWith('<!DOCTYPE') || rawBody.trimStart().startsWith('<html');
    if (isHtml) {
      console.log('Cron: Response is HTML — converting to text for parsing');
      pageText = htmlToText(rawBody);
    } else {
      pageText = rawBody;
    }
  } catch (error) {
    console.error('Cron: Failed to fetch CF network page:', error);
    return;
  }

  // Parse city names from text (works on both markdown and converted HTML)
  const parsedLocations = parseCitiesFromMarkdown(pageText);
  console.log(`Cron: Parsed ${parsedLocations.length} potential datacenter locations`);

  if (parsedLocations.length === 0) {
    console.warn('Cron: Parsed 0 datacenters — retaining existing KV data');
    return;
  }

  // Geocode each location
  const geocodedLocations: DatacenterLocation[] = [];
  let failedCount = 0;

  for (const loc of parsedLocations) {
    const { result, error } = await geocodeRow(
      {
        city: loc.city,
        state: '',
        country: loc.country,
        lat: null,
        lon: null,
        rowNumber: 0,
      },
      kvGeocodeCache
    );

    if (result) {
      geocodedLocations.push({
        city: loc.city,
        country: loc.country || result.label.split(', ').pop() || '',
        lat: result.lat,
        lon: result.lon,
        region: loc.region,
      });
    } else {
      failedCount++;
      console.warn(`Cron: Failed to geocode datacenter "${loc.city}": ${error}`);
    }
  }

  console.log(
    `Cron: Geocoded ${geocodedLocations.length} datacenters (${failedCount} failed)`
  );

  if (geocodedLocations.length === 0) {
    console.warn('Cron: All geocoding failed — retaining existing KV data');
    return;
  }

  // Store in KV
  const data: DatacenterData = {
    lastUpdated: new Date().toISOString(),
    locations: geocodedLocations,
  };

  try {
    await kvDatacenters.put(DATACENTERS_KV_KEY, JSON.stringify(data));
    console.log(`Cron: Stored ${geocodedLocations.length} datacenter locations in KV`);
  } catch (error) {
    console.error('Cron: Failed to store datacenter locations in KV:', error);
  }
}
