/**
 * GET /api/datacenters — Return cached Cloudflare datacenter locations from KV.
 */

const DATACENTERS_KV_KEY = 'datacenter_locations';

export async function handleGetDatacenters(kvDatacenters: KVNamespace): Promise<Response> {
  try {
    const data = await kvDatacenters.get(DATACENTERS_KV_KEY, 'text');

    if (!data) {
      return new Response(
        JSON.stringify({ error: 'Datacenter locations not yet available. Please try again later.' }),
        {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    return new Response(data, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    console.error('Failed to read datacenter locations from KV:', error);
    return new Response(
      JSON.stringify({ error: 'Datacenter locations not yet available. Please try again later.' }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}
