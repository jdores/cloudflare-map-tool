# Cloudflare Map Tool

A web-based tool for Cloudflare Sales employees to visualize prospect site locations against Cloudflare's global datacenter network.

**Live:** [maps.jdores.xyz](https://maps.jdores.xyz) (Cloudflare Access required)

## Features

- Interactive world map showing Cloudflare datacenter locations (orange markers)
- Upload prospect site locations via CSV (blue markers)
- Three-tier geocoding: static lookup table, KV cache, Nominatim fallback
- Hover tooltips on datacenter markers
- Download map as PNG (full world view or current viewport) — clean images without zoom controls
- Downloadable CSV template (`customer-locations.csv`)
- In-app CSV Help overlay explaining template format and usage
- Datacenter list overlay organized by region with counts and metadata
- Error reporting for failed geocoding rows
- Daily automatic refresh of datacenter locations from cloudflare.com
- All controls in a consistent header bar with Cloudflare branding

## Tech Stack

- **Runtime:** Cloudflare Workers
- **Storage:** Cloudflare KV (geocoding cache + datacenter data)
- **Frontend:** Vanilla JS, Leaflet.js, PapaParse, html2canvas
- **Geocoding:** Bundled GeoNames cities15000 dataset (~40K cities) + OpenStreetMap Nominatim fallback
- **Language:** TypeScript

## Getting Started

### Prerequisites

- Node.js 20+
- Cloudflare account with Workers enabled
- Wrangler CLI (installed as dev dependency)

### Development

```bash
npm install
npm run dev
```

This starts a local dev server at `http://localhost:8787`.

### Deploy

```bash
npm run deploy
```

Deploys to `maps.jdores.xyz` (custom domain configured in `wrangler.toml`).

### Trigger Datacenter Refresh

After first deploy, the datacenter data will be empty until the daily cron runs (01:00 UTC). To trigger it manually:

```bash
npx wrangler triggers run scheduled --cron "0 1 * * *"
```

## CSV Format

Download the template via the "Download Template" button in the app. The CSV has 5 columns:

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

## Manual Setup

1. **Cloudflare Access** — Create an Access application for `maps.jdores.xyz` to restrict access
2. **First deploy** — Run `npm run deploy`, then trigger the cron to populate datacenter data

## License

MIT
