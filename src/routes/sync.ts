/**
 * POST /api/sync — Trigger a manual refresh of Cloudflare datacenter locations.
 *
 * Calls the same pipeline as the daily cron (fetch CF network page, parse,
 * geocode, store in KV), then returns the updated datacenter data.
 */

import { fetchDatacenterLocations } from '../services/datacenter-fetcher';

const DATACENTERS_KV_KEY = 'datacenter_locations';

export async function handlePostSync(
  kvDatacenters: KVNamespace,
  kvGeocodeCache: KVNamespace
): Promise<Response> {
  try {
    await fetchDatacenterLocations(kvDatacenters, kvGeocodeCache);

    // Read the updated data from KV
    const data = await kvDatacenters.get(DATACENTERS_KV_KEY, 'text');

    if (!data) {
      return new Response(
        JSON.stringify({ error: 'Sync completed but no datacenter data found in KV.' }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    return new Response(data, {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Sync failed:', error);
    return new Response(
      JSON.stringify({ error: 'Sync failed. Check server logs for details.' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}
