# Cloudflare Map Tool

A web-based tool for Cloudflare Sales employees to visualize prospect site locations against Cloudflare's global datacenter network.

## Features

- Interactive world map showing Cloudflare datacenter locations (orange markers)
- Upload prospect site locations via CSV (blue markers)
- Co-located markers show an orange ring around a blue center for clear visibility
- Three-tier geocoding: static lookup table, KV cache, Nominatim fallback
- Hover tooltips on datacenter markers
- Download map as PNG (full world view or current viewport) — clean images without zoom controls
- Downloadable CSV template via "Download CSV Template" button (`customer-locations.csv`)
- In-app Help overlay explaining button functions, CSV template format and usage
- Datacenter list overlay organized by region with counts and metadata
- Toggle button to show/hide datacenter markers on the map
- Manual sync button in datacenter overlay to refresh locations on demand
- Error reporting for failed geocoding rows
- Daily automatic refresh of datacenter locations from cloudflare.com (+ manual sync via API)
- All controls in a consistent header bar with Cloudflare branding

## Tech Stack

- **Runtime:** Cloudflare Workers
- **Storage:** Cloudflare KV (geocoding cache + datacenter data)
- **Frontend:** Vanilla JS, Leaflet.js, PapaParse, html2canvas
- **Geocoding:** Bundled GeoNames cities15000 dataset (~40K cities) + OpenStreetMap Nominatim fallback
- **Language:** TypeScript

## Deploy to Your Own Cloudflare Account

### Prerequisites

- Node.js 20+
- A Cloudflare account with Workers enabled
- Wrangler CLI (installed as a dev dependency via `npm install`)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure `wrangler.toml`

Open `wrangler.toml` and update the following values:

- **`account_id`** — Replace the placeholder with your Cloudflare account ID (find it in the Cloudflare dashboard under **Workers & Pages > Overview**).
- **`pattern`** — Replace `maps.example.com` with your custom domain, or remove the `[[routes]]` block entirely and set `workers_dev = true` to use the default `*.workers.dev` subdomain.

### 3. Create KV namespaces

Run these commands to create the two required KV namespaces:

```bash
npx wrangler kv namespace create DATACENTERS
npx wrangler kv namespace create GEOCODE_CACHE
```

Each command will output a namespace ID. Update the `id` fields in `wrangler.toml` under `[[kv_namespaces]]` with the returned IDs:

```toml
[[kv_namespaces]]
binding = "DATACENTERS"
id = "<your-datacenters-namespace-id>"

[[kv_namespaces]]
binding = "GEOCODE_CACHE"
id = "<your-geocode-cache-namespace-id>"
```

### 4. Deploy

```bash
npm run deploy
```

### 5. Populate datacenter data

After the first deploy, the datacenter data will be empty until the daily cron runs (01:00 UTC). To populate immediately, open the app and click the **Sync Now** button in the Datacenters overlay, or call the API directly:

```bash
curl -X POST https://your-domain/api/sync
```

### 6. (Optional) Restrict access with Cloudflare Access

To limit who can use the tool, create a Cloudflare Access application for your domain in the Zero Trust dashboard.

## Local Development

```bash
npm run dev
```

This starts a local dev server at `http://localhost:8787`.

## CSV Format

Download the template via the "Download CSV Template" button in the app. The CSV has 5 columns:

| Column | Required | Example |
|--------|----------|---------|
| `city` | No | `Lisbon` |
| `state` | No | `California` |
| `country` | No | `Portugal` |
| `lat` | No | `38.7223` |
| `lon` | No | `-9.1393` |

- Not all columns are required per row
- `lat`/`lon` takes precedence over city/state/country
- `city` takes precedence over `country` alone

## Project Structure

```
src/
  index.ts                  # Worker entry point (router + cron)
  routes/
    datacenters.ts          # GET /api/datacenters
    geocode.ts              # POST /api/geocode
    sync.ts                 # POST /api/sync (manual datacenter refresh)
    template.ts             # GET /api/template
  services/
    geocoder.ts             # Three-tier geocoding logic
    nominatim.ts            # Nominatim API client (rate-limited)
    datacenter-fetcher.ts   # Cron: fetch CF network page
  data/
    cities.json             # ~40K cities (GeoNames cities15000)
    countries.json          # ~200 countries/territories
  utils/
    normalize.ts            # String normalization for lookups
    csv.ts                  # CSV template generation
  public/
    index.html              # Frontend with Leaflet map and overlays
    style.css               # Styles + Cloudflare branding + overlays
    app.js                  # Client-side JS (map, CSV, overlays, PNG)
    cloudflare-logo.png     # Cloudflare logo
    favicon.png             # Browser favicon
```

## License

MIT
