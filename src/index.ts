/**
 * Cloudflare Sales Prospect Map Tool — Worker entry point.
 *
 * Routes:
 *   GET  /                → Static frontend (served by Workers Static Assets)
 *   GET  /api/datacenters → Return cached datacenter locations
 *   POST /api/geocode     → Geocode prospect CSV rows
 *   POST /api/sync        → Trigger manual datacenter location sync
 *   GET  /api/template    → Download CSV template
 *
 * Cron:
 *   Scheduled trigger refreshes datacenter locations from Cloudflare network page.
 */

import { handleGetDatacenters } from './routes/datacenters';
import { handlePostGeocode } from './routes/geocode';
import { handlePostSync } from './routes/sync';
import { handleGetTemplate } from './routes/template';
import { fetchDatacenterLocations } from './services/datacenter-fetcher';

export interface Env {
  DATACENTERS: KVNamespace;
  GEOCODE_CACHE: KVNamespace;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    const start = Date.now();
    let response: Response;

    try {
      // API routes
      if (path === '/api/datacenters' && method === 'GET') {
        response = await handleGetDatacenters(env.DATACENTERS);
      } else if (path === '/api/geocode' && method === 'POST') {
        response = await handlePostGeocode(request, env.GEOCODE_CACHE);
      } else if (path === '/api/sync' && method === 'POST') {
        response = await handlePostSync(env.DATACENTERS, env.GEOCODE_CACHE);
      } else if (path === '/api/template' && method === 'GET') {
        response = await handleGetTemplate();
      } else if (path.startsWith('/api/')) {
        response = new Response(JSON.stringify({ error: 'Not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      } else {
        // Static assets are served automatically by Workers Static Assets
        // This fallback should not normally be reached
        response = new Response('Not found', { status: 404 });
      }
    } catch (error) {
      console.error(`Unhandled error on ${method} ${path}:`, error);
      response = new Response(
        JSON.stringify({ error: 'Internal server error' }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    const duration = Date.now() - start;
    console.log(`${method} ${path} → ${response.status} (${duration}ms)`);

    return response;
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    console.log(`Cron triggered at ${new Date(event.scheduledTime).toISOString()}`);
    ctx.waitUntil(fetchDatacenterLocations(env.DATACENTERS, env.GEOCODE_CACHE));
  },
};
