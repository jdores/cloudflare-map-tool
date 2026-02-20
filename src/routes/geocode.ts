/**
 * POST /api/geocode — Accept parsed CSV rows and return geocoded coordinates.
 */

import { geocodeRow, GeocodeResult } from '../services/geocoder';

interface GeocodedRow {
  city: string;
  state: string;
  country: string;
  lat: number | null;
  lon: number | null;
  rowNumber: number;
}

interface GeocodeRequestBody {
  rows: GeocodedRow[];
}

interface GeocodeSuccessResult {
  rowNumber: number;
  lat: number;
  lon: number;
  label: string;
  status: 'ok';
}

interface GeocodeErrorResult {
  rowNumber: number;
  message: string;
}

export async function handlePostGeocode(
  request: Request,
  kvGeocodeCache: KVNamespace
): Promise<Response> {
  // Parse request body
  let body: GeocodeRequestBody;
  try {
    body = (await request.json()) as GeocodeRequestBody;
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid request body. Expected JSON.' }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  if (!body.rows || !Array.isArray(body.rows)) {
    return new Response(
      JSON.stringify({ error: 'Invalid request body. Expected { rows: [...] }.' }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  const results: GeocodeSuccessResult[] = [];
  const errors: GeocodeErrorResult[] = [];

  for (const row of body.rows) {
    const { result, error } = await geocodeRow(
      {
        city: row.city || '',
        state: row.state || '',
        country: row.country || '',
        lat: row.lat != null && String(row.lat) !== '' ? Number(row.lat) : null,
        lon: row.lon != null && String(row.lon) !== '' ? Number(row.lon) : null,
        rowNumber: row.rowNumber,
      },
      kvGeocodeCache
    );

    if (result) {
      results.push({
        rowNumber: row.rowNumber,
        lat: result.lat,
        lon: result.lon,
        label: result.label,
        status: 'ok',
      });
    } else if (error) {
      errors.push({
        rowNumber: row.rowNumber,
        message: error,
      });
    }
  }

  return new Response(JSON.stringify({ results, errors }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
