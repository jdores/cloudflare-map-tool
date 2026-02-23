# PRD — Cloudflare Sales Prospect Map Tool

## 1. Overview

### Problem Statement
Cloudflare Sales employees need a way to visually compare prospect site locations against Cloudflare's global datacenter network to demonstrate proximity and coverage during sales conversations.

### Proposed Solution
A web-based tool that displays Cloudflare datacenter locations on an interactive map and allows sales employees to upload prospect site locations via CSV. The tool overlays both datasets on a Leaflet.js map with distinct colors and supports downloading the map as a PNG image.

### Target User Persona
Cloudflare Sales employees preparing for prospect meetings. They have a list of prospect office/site locations and want to quickly generate a visual showing how close those sites are to Cloudflare's network. They are non-technical — the tool must be simple: upload a file, see the map, download the image.

---

## 2. Technical Architecture

### System Diagram

```
┌──────────────────────────────────────────────────────────────┐
│                         Browser                               │
│                                                              │
│  ┌──────────┐  ┌───────────┐  ┌──────────┐  ┌────────────┐  │
│  │ Leaflet  │  │ PapaParse │  │html2canvas│  │  Vanilla   │  │
│  │  Map     │  │ CSV Parse │  │ PNG Export│  │    JS      │  │
│  └────┬─────┘  └─────┬─────┘  └─────┬────┘  └─────┬──────┘  │
│       │              │              │              │          │
│       └──────────────┴──────────────┴──────────────┘          │
│                          │                                    │
└──────────────────────────┼────────────────────────────────────┘
                           │ HTTP
                           │ https://maps.jdores.xyz
┌──────────────────────────┼────────────────────────────────────┐
│                  Cloudflare Worker                             │
│                                                              │
│  ┌────────────┐  ┌──────────────┐  ┌───────────────────────┐ │
│  │ Static     │  │ API Routes   │  │ Cron Trigger          │ │
│  │ Frontend   │  │              │  │ (configurable via     │ │
│  │ (HTML/CSS/ │  │ GET /api/    │  │  wrangler.toml)       │ │
│  │  JS)       │  │  datacenters │  │                       │ │
│  │            │  │ POST /api/   │  │ 1. Fetch CF network   │ │
│  │            │  │  geocode     │  │    page as markdown   │ │
│  │            │  │ GET /api/    │  │ 2. Parse city names   │ │
│  │            │  │  template    │  │ 3. Geocode locations  │ │
│  └────────────┘  └──────┬───────┘  │ 4. Store in KV       │ │
│                         │          └───────────┬───────────┘ │
│  ┌──────────────────────┼──────────────────────┼───────────┐ │
│  │              Static Lookup Tables           │           │ │
│  │  src/data/cities.json (~40K entries)        │           │ │
│  │  src/data/countries.json (~200 entries)     │           │ │
│  └──────────────────────┼──────────────────────┼───────────┘ │
│                         │                      │             │
└─────────────────────────┼──────────────────────┼─────────────┘
                          │                      │
                ┌─────────┴──────────┐  ┌───────┴──────────┐
                │   Cloudflare KV    │  │    Nominatim     │
                │                    │  │  (OSM Geocoding) │
                │ NS: GEOCODE_CACHE  │  │  Fallback only   │
                │ NS: DATACENTERS    │  │  1 req/sec max   │
                └────────────────────┘  └──────────────────┘
```

### Cloudflare Services Used

| Service | Purpose |
|---|---|
| **Workers** | Single worker serving static frontend, API routes, and cron trigger |
| **Workers Static Assets** | Serves HTML, CSS, JS, and static files from the `src/public/` directory |
| **KV (GEOCODE_CACHE)** | Caches geocoding results from Nominatim to avoid repeated external lookups |
| **KV (DATACENTERS)** | Stores the latest geocoded Cloudflare datacenter locations, refreshed daily by cron |
| **Cron Triggers** | Scheduled trigger to refresh datacenter locations from cloudflare.com/en-gb/network/ |
| **Custom Domain** | `maps.jdores.xyz` — the Worker is served exclusively on this domain; `workers.dev` subdomain is disabled |
| **Cloudflare Access** | Authentication — configured manually by the user, not managed by this codebase |

### Hosting & Domain Configuration

- **Custom domain**: `maps.jdores.xyz`
- **workers.dev disabled**: The `wrangler.toml` must include `workers_dev = false` to prevent the default `*.workers.dev` subdomain from being accessible.
- **DNS**: Managed automatically by Wrangler via `[[routes]]` with `custom_domain = true` in `wrangler.toml`. No manual DNS record configuration required.

### Data Model

**KV: DATACENTERS**

Key: `datacenter_locations`

Value (JSON):
```json
{
  "lastUpdated": "2025-02-19T01:00:00.000Z",
  "locations": [
    {
      "city": "Lisbon",
      "country": "PT",
      "lat": 38.7223,
      "lon": -9.1393,
      "region": "Europe"
    }
  ]
}
```

**KV: GEOCODE_CACHE**

Key: Normalized lookup string, e.g., `city:london:gb`, `country:brazil`, `city:springfield:illinois:us`

Value (JSON):
```json
{
  "lat": 51.5074,
  "lon": -0.1278,
  "source": "nominatim",
  "cachedAt": "2025-02-19T12:00:00.000Z"
}
```

**Static Lookup Tables (bundled JSON)**

`src/data/cities.json` — Array of objects:
```json
[
  {
    "city": "London",
    "state": "",
    "country": "GB",
    "lat": 51.5074,
    "lon": -0.1278
  }
]
```

`src/data/countries.json` — Array of objects:
```json
[
  {
    "country": "Brazil",
    "code": "BR",
    "lat": -14.235,
    "lon": -51.9253
  }
]
```

**CSV Template (user-facing)**

Columns: `city`, `state`, `country`, `lat`, `lon`

```csv
city,state,country,lat,lon
Lisbon,,Portugal,,
,,Brazil,,
,,,38.7223,-9.1393
New York,New York,United States,,
```

The template contains only the header and example rows — no comments or instructions. Instructions are available in the app via the "CSV Help" button overlay (FR-015).

### API Design

#### `GET /`
Serves the static frontend (HTML/CSS/JS).

#### `GET /api/datacenters`

Returns the cached Cloudflare datacenter locations. Response uses `Cache-Control: no-store` to ensure the browser always fetches fresh data (required for sync updates to be visible on page refresh).

**Response `200 OK`:**
```json
{
  "lastUpdated": "2025-02-19T01:00:00.000Z",
  "locations": [
    {
      "city": "Lisbon",
      "country": "Portugal",
      "lat": 38.7223,
      "lon": -9.1393
    }
  ]
}
```

**Response `503 Service Unavailable`** (if cron has never run):
```json
{
  "error": "Datacenter locations not yet available. Please try again later."
}
```

#### `POST /api/geocode`

Accepts an array of parsed CSV rows and returns geocoded coordinates.

**Request body:**
```json
{
  "rows": [
    { "city": "Lisbon", "state": "", "country": "Portugal", "lat": null, "lon": null, "rowNumber": 2 },
    { "city": "", "state": "", "country": "Brazil", "lat": null, "lon": null, "rowNumber": 3 },
    { "city": "", "state": "", "country": "", "lat": 38.7223, "lon": -9.1393, "rowNumber": 4 }
  ]
}
```

**Response `200 OK`:**
```json
{
  "results": [
    { "rowNumber": 2, "lat": 38.7223, "lon": -9.1393, "label": "Lisbon, Portugal", "status": "ok" },
    { "rowNumber": 3, "lat": -14.235, "lon": -51.9253, "label": "Brazil", "status": "ok" },
    { "rowNumber": 4, "lat": 38.7223, "lon": -9.1393, "label": "38.7223, -9.1393", "status": "ok" }
  ],
  "errors": []
}
```

**Response `200 OK` (partial failures):**
```json
{
  "results": [
    { "rowNumber": 2, "lat": 38.7223, "lon": -9.1393, "label": "Lisbon, Portugal", "status": "ok" }
  ],
  "errors": [
    { "rowNumber": 3, "message": "Could not geocode location. Check the city, state, and country values." }
  ]
}
```

**Response `400 Bad Request`:**
```json
{
  "error": "Invalid request body. Expected { rows: [...] }."
}
```

#### `POST /api/sync`

Triggers a manual refresh of Cloudflare datacenter locations. Runs the same pipeline as the daily cron.

**Response `200 OK`:**
Returns the full datacenter data object (same shape as `GET /api/datacenters`):
```json
{
  "lastUpdated": "2025-02-19T12:00:00.000Z",
  "locations": [...]
}
```

**Response `500 Internal Server Error`:**
```json
{
  "error": "Sync failed. Check server logs for details."
}
```

#### `GET /api/template`

Returns the CSV template file as a download.

**Response `200 OK`:**
- `Content-Type: text/csv`
- `Content-Disposition: attachment; filename="customer-locations.csv"`
- Body: CSV content with header row and example rows with comments

---

## 3. Functional Requirements

| ID | Description | Acceptance Criteria | Priority |
|---|---|---|---|
| **FR-001** | Display world map with Cloudflare datacenter locations on page load | Map renders using Leaflet.js with OpenStreetMap tiles. Orange markers show all cached datacenter locations. If no datacenter data is available, show a warning banner. | P0 |
| **FR-002** | Upload prospect locations via CSV file | User clicks an upload button, selects a CSV file. File is parsed client-side with PapaParse. Parsed rows are sent to `POST /api/geocode`. Valid results render as blue markers on the map. | P0 |
| **FR-003** | CSV template download | A "Download CSV Template" button serves a CSV file with the header `city,state,country,lat,lon` and example rows. The template contains only the header and example data rows — no comments or instructions. | P0 |
| **FR-004** | Geocoding with static table + KV cache + Nominatim fallback | For each row: (1) if lat/lon provided, use directly; (2) if city provided, check static table → KV → Nominatim; (3) if only country provided, check static table → KV → Nominatim; (4) if only state provided (no city/country), attempt to interpret as a location via static country table → Nominatim; (5) store successful Nominatim results in KV. If all fail, return a descriptive error for that row including the input values. | P0 |
| **FR-005** | Error reporting for failed CSV rows | When some rows fail geocoding, the map still renders with successful locations. An error banner lists the failed row numbers with the input values that failed and a descriptive message for each (e.g. `Could not geocode "Guinea" (row 4). This value was in the "state" column — did you mean to put it in the "city" or "country" column?`). Network/server errors include the error detail rather than a generic message. | P0 |
| **FR-006** | Datacenter hover tooltip | When the user hovers over an orange datacenter marker, a tooltip shows the datacenter city name. | P1 |
| **FR-007** | Download map as PNG (full world view) | A "Download Full Map" button in the header captures the map at a zoom level showing the entire world and saves it as `cloudflare-map-full.png`. Leaflet zoom controls and attribution are hidden during capture. The capture waits for tiles to load before proceeding. | P0 |
| **FR-008** | Download map as PNG (current viewport) | A "Download Current View" button in the header captures the map at its current zoom level and position and saves it as `cloudflare-map-viewport.png`. Leaflet zoom controls and attribution are hidden during capture. The capture waits for tiles to load before proceeding. | P0 |
| **FR-009** | Daily cron refresh of datacenter locations | A scheduled cron trigger (time configurable in `wrangler.toml`) fetches `https://www.cloudflare.com/en-gb/network/` with `Accept: text/markdown` header. If the response is HTML (common when fetching from within a Cloudflare Worker), it is converted to text via `htmlToText()` before parsing. City/country names are parsed, geocoded, and stored in KV under the `DATACENTERS` namespace. | P0 |
| **FR-010** | Cloudflare branding on page | The page header displays the Cloudflare logo (PNG image from `cloudflare-logo.png`) and a tool title. A favicon (`favicon.png`) is set. Branding appears on the page UI only, not on the map itself. | P1 |
| **FR-011** | Distinct marker colors and layered sizing | Datacenter markers are orange (`radius: 7`) and prospect markers are blue (`radius: 4`). The prospect layer always renders on top of the datacenter layer — enforced via `prospectLayer.bringToFront()` after datacenter layer toggle and sync operations. When both exist at the same location the blue dot appears inside an orange ring — clearly showing co-location. Colors must be visually distinguishable. | P0 |
| **FR-012** | CSV validation | Reject CSV files missing the required header row (`city,state,country,lat,lon`). Show a clear error message: "Invalid CSV format. Please use the provided template." | P0 |
| **FR-013** | Lat/Lon validation | Validate that lat is between -90 and 90, lon is between -180 and 180. Invalid coordinates produce a row-level error. | P1 |
| **FR-014** | Custom domain and workers.dev disabled | The Worker is served exclusively at `maps.jdores.xyz` using `[[routes]]` with `custom_domain = true` in `wrangler.toml` (DNS record created automatically by Wrangler). The `workers.dev` subdomain is disabled via `workers_dev = false`. | P0 |
| **FR-015** | Help overlay | A "Help" button (rightmost in the header) opens a modal overlay. The overlay contains: (1) a Buttons section with a table describing each header button; (2) CSV Template column descriptions; (3) precedence rules; (4) usage examples; (5) a Pro-tip callout box (blue background) with a copyable prompt for generating CSV files with the user's preferred AI tool, including the correct format, rules, and examples. | P1 |
| **FR-016** | Datacenter locations list | A "Datacenters" button in the header (showing the count after data loads, e.g. "336 Datacenters") opens a modal overlay listing all datacenter cities grouped by region (as per the Cloudflare website), with country codes, total count, unique country count, and last-updated date and time (e.g. "Feb 20, 2026 02:36 PM"). | P1 |
| **FR-017** | Consistent header button layout | All action buttons are in the header bar with consistent styling (`font-weight: 400`, no bold). Order left-to-right: Download CSV Template, Upload CSV, Download Full Map, Download Current View, Datacenters, Hide/Show Datacenters, Help. All buttons share the same grey visual style. The datacenter toggle uses dark grey with white text when in "Show Datacenters" (hidden) state. | P1 |
| **FR-018** | App title and tab name | The page title (header and browser tab) is "Cloudflare Map Tool". | P1 |
| **FR-019** | CSV template filename | The downloaded CSV template is named `customer-locations.csv`. | P1 |
| **FR-020** | Clean PNG capture | Downloaded PNG images do not include Leaflet zoom controls (+/-) or attribution text. These are hidden during capture and restored afterward. | P1 |
| **FR-021** | Canvas renderer for reliable capture | The Leaflet map uses `preferCanvas: true` so markers are drawn on a `<canvas>` element rather than SVGs, ensuring `html2canvas` can reliably capture all markers (datacenter and prospect) in downloaded PNGs. | P0 |
| **FR-022** | Footer attribution | The page footer displays: "Built with Cloudflare Workers / GitHub / GeoNames (CC-BY) / Map tiles: © OpenStreetMap contributors". Each name links to its respective site (Cloudflare Workers → `workers.cloudflare.com`, GitHub → `github.com/jdores/cloudflare-map-tool`, GeoNames → `geonames.org`, OpenStreetMap → `openstreetmap.org/copyright`). | P2 |
| **FR-023** | Manual datacenter sync | The Cloudflare Datacenters overlay includes a "Sync Now" button that triggers a `POST /api/sync` request. The sync runs the same pipeline as the daily cron (fetch CF network page, parse with HTML fallback, geocode, store in KV). On success, the overlay list, map markers, and header button count are all updated to reflect the new data. While syncing, the button is blank (no text), disabled, and shows a CSS spinner animation. | P1 |
| **FR-024** | Datacenter layer toggle | A "Hide Datacenters" / "Show Datacenters" toggle button in the header allows the user to show or hide all datacenter markers on the map. When active (datacenters visible), the button uses the standard grey header style. When inactive (datacenters hidden), the button switches to dark grey (`#404040`) with white text. Uses Leaflet's `removeLayer()` / `addLayer()` on the datacenter feature group. | P1 |

---

## 4. Non-Functional Requirements

### Performance
- **Page load** — Initial map render (with datacenter pins) must complete within 2 seconds on a standard connection. Datacenter data is served from KV (sub-millisecond reads at the edge).
- **Geocoding** — For a 100-row CSV where all locations are in the static table or KV cache, the response must return within 1 second. Nominatim fallback may add up to 1 second per uncached location due to rate limiting.
- **Progress feedback** — If geocoding takes more than 2 seconds (due to Nominatim calls), the frontend must show a progress indicator.

### Security
- **Cloudflare Access** — Authentication is handled externally via Cloudflare Access (Zero Trust), configured manually by the operator. The application code does not implement auth.
- **No data persistence** — Prospect data is not stored server-side. CSV data is sent to the API for geocoding and discarded after the response. Only geocoding cache entries (city/country → coordinates) are persisted in KV.
- **Input sanitization** — All CSV inputs must be sanitized before use. City/state/country strings are trimmed, lowercased for lookup, and never inserted into HTML without escaping.
- **Nominatim requests** — External requests to Nominatim include a descriptive `User-Agent` header per OSM usage policy.

### Observability
- **Workers Observability** — Enabled in `wrangler.toml` via `[observability] enabled = true`.
- **Logging** — The Worker logs:
  - Cron trigger start/completion with datacenter count and any geocoding failures.
  - Each API request with route, status code, and duration.
  - Nominatim fallback calls (to monitor external dependency usage).
- **Error handling** — All errors return structured JSON responses with appropriate HTTP status codes. Unhandled exceptions are caught and logged.

### Rate Limiting
- **Nominatim** — The Worker enforces a max of 1 request per second to Nominatim (sequential processing with delay). This is a hard requirement per OSM's usage policy.
- **API abuse** — Cloudflare Access provides the primary gate. No additional rate limiting in V1 since the tool is internal-only.

---

## 5. Implementation Plan

### File/Directory Structure

```
project-root/
├── design/
│   ├── rules.md
│   ├── prd-creator.md
│   ├── initial-idea.md
│   ├── prd.md
│   ├── change-request.md
│   ├── changelog.md
│   ├── references/
│   └── assets/
├── src/
│   ├── index.ts                  # Worker entry point — router + cron handler
│   ├── routes/
│   │   ├── datacenters.ts        # GET /api/datacenters handler
│   │   ├── geocode.ts            # POST /api/geocode handler
│   │   ├── sync.ts               # POST /api/sync handler
│   │   └── template.ts           # GET /api/template handler
│   ├── services/
│   │   ├── geocoder.ts           # Geocoding logic (static → KV → Nominatim)
│   │   ├── nominatim.ts          # Nominatim API client with rate limiting
│   │   └── datacenter-fetcher.ts # Cron: fetch + parse CF network page
│   ├── data/
│   │   ├── cities.json           # Static city lookup table (~40K entries, GeoNames cities15000)
│   │   └── countries.json        # Static country centroid table (~200 entries)
│   ├── utils/
│   │   ├── csv.ts                # CSV template generation
│   │   └── normalize.ts          # String normalization for lookups
│   └── public/
│       ├── index.html            # Main page with Leaflet map, overlays
│       ├── style.css             # Styles + Cloudflare branding + overlay styles
│       ├── app.js                # Client-side JS (CSV upload, map rendering, PNG export, overlays)
│       ├── cloudflare-logo.png   # Cloudflare logo image (from design/assets/)
│       └── favicon.png           # Browser tab favicon (from design/assets/)
├── wrangler.toml                 # Worker config, KV bindings, cron trigger, custom domain
├── package.json
├── tsconfig.json
├── LICENSE
├── README.md
└── .gitignore
```

### Implementation Tasks (ordered)

| Task | Scope | Dependencies | Description |
|---|---|---|---|
| **T-001** | Project scaffolding | None | Initialize Wrangler project, `package.json`, `tsconfig.json`, `.gitignore`, `LICENSE`, `wrangler.toml` with KV namespace bindings, cron trigger config, `workers_dev = false`, `[[routes]]` with `custom_domain = true` for `maps.jdores.xyz`, and observability enabled. |
| **T-002** | Static lookup data | None | Download and process GeoNames city dataset and country centroids. Create `src/data/cities.json` and `src/data/countries.json`. |
| **T-003** | Worker router + entry point | T-001 | Create `src/index.ts` with request routing for `/`, `/api/datacenters`, `/api/geocode`, `/api/template`, and the scheduled cron handler. |
| **T-004** | Geocoding service | T-002 | Implement `src/services/geocoder.ts` with the three-tier lookup: static table → KV cache → Nominatim fallback. Implement `src/services/nominatim.ts` with rate limiting. Implement `src/utils/normalize.ts`. |
| **T-005** | Datacenter fetcher cron | T-003, T-004 | Implement `src/services/datacenter-fetcher.ts`. Fetch CF network page as markdown, parse city/country names, geocode via geocoder service, store in KV `DATACENTERS` namespace. |
| **T-006** | API routes | T-003, T-004 | Implement `GET /api/datacenters`, `POST /api/geocode`, `GET /api/template` handlers. |
| **T-007** | Frontend — map + branding | T-006 | Create `src/public/index.html`, `style.css`, `app.js`. Leaflet map with OpenStreetMap tiles. Cloudflare branding in page header. Load and display datacenter markers (orange) on page load. |
| **T-008** | Frontend — CSV upload + prospect pins | T-007 | CSV upload button, PapaParse integration, call `/api/geocode`, render blue prospect markers, error banner for failed rows. Download template button. |
| **T-009** | Frontend — PNG download | T-008 | Two download buttons: "Download Full Map" (world view) and "Download Current View" (viewport). Use html2canvas or leaflet-image for capture. |
| **T-010** | Testing + polish | T-009 | End-to-end manual testing. Verify cron trigger locally with `wrangler dev`. Test CSV edge cases (empty rows, missing columns, invalid coordinates). Verify Nominatim fallback. Check observability logs. |

### Tech Stack & Key Libraries

| Component | Library/Tool | Version | Notes |
|---|---|---|---|
| Runtime | Cloudflare Workers | — | Generated runtime types via `wrangler types` |
| Language | TypeScript | 5.9.x | |
| Bundler/Dev | Wrangler | 4.67.0+ | Per `design/rules.md`, always update to latest before use |
| Map | Leaflet.js | 1.9.4 | CDN-loaded |
| Map tiles | OpenStreetMap | — | Free, attribution required (Leaflet default) |
| CSV parsing | PapaParse | 5.4.1 | CDN-loaded, client-side |
| PNG export | html2canvas | 1.4.1 | CDN-loaded, client-side |
| Geocoding fallback | OpenStreetMap Nominatim | — | Free, 1 req/sec, custom User-Agent required |
| City data | GeoNames cities15000 | — | ~40,000 cities (pop >= 15K) + asciiname alternates + common aliases. CC-BY compatible. |
| Country data | Curated dataset | — | ~200 countries and territories |

---

## 6. Edge Cases & Error Handling

| Case | Handling |
|---|---|
| **CSV with no valid rows** | Return `200` with empty `results` and all rows in `errors`. Frontend shows error banner, no prospect markers rendered. |
| **CSV with no header row or wrong headers** | Frontend validates headers before sending to API. Show error: "Invalid CSV format. Please use the provided template." |
| **CSV with empty rows** | Skip empty rows silently during parsing. Do not count them as errors. |
| **Row with only whitespace values** | Treat as empty row, skip silently. |
| **Duplicate locations in CSV** | Render duplicate markers (stacked). No deduplication in V1. |
| **Nominatim returns multiple results** | Use the first result (highest relevance). |
| **Nominatim is unreachable or returns error** | Log the failure. Return a row-level error with the input values: `Could not geocode "<input>" (row N).` |
| **Value in wrong CSV column** | If only the `state` column has a value (no city, no country), attempt to geocode it as a location (static country table → Nominatim). If it fails, return a helpful error suggesting the value may be in the wrong column. |
| **Nominatim rate limit exceeded** | The Worker enforces 1 req/sec sequentially. If a timeout occurs, retry once after 1 second. If retry fails, return row-level error. |
| **KV read failure** | Log the error. For datacenter endpoint: return `503`. For geocode endpoint: fall through to Nominatim. |
| **Cron fails to fetch CF network page** | Log the error. Existing KV data remains unchanged (stale but available). |
| **CF network page returns HTML instead of markdown** | Detected via content-type header or `<!DOCTYPE`/`<html` prefix. The `htmlToText()` function converts HTML to line-per-element text (closing tags → newlines, strip remaining tags, decode entities). The existing `parseCitiesFromMarkdown()` parser handles the converted text. |
| **Cron parses 0 datacenters** | Log a warning. Do NOT overwrite existing KV data with empty result — retain previous data. |
| **Datacenter entry without country code** | Some entries on the CF network page omit the 2-letter country code (e.g. `Taipei\*` instead of `Taipei, TW\*`). The parser only accepts city-only entries that end with `*` or `\*` (the asterisk suffix used on the CF network page) and rejects ALL UPPERCASE text. This prevents navigation/footer items (e.g. "COMPANY", "Trust", "Sign up") from being misidentified as datacenter cities when HTML is converted to text. The geocoder resolves the city via the static table and the country is inferred from the geocode result label. |
| **Lat out of range (-90 to 90)** | Return row-level error: "Invalid latitude {value} on row {N}. Must be between -90 and 90." |
| **Lon out of range (-180 to 180)** | Return row-level error: "Invalid longitude {value} on row {N}. Must be between -180 and 180." |
| **Lat provided without lon (or vice versa)** | Return row-level error: "Row {N} has latitude but no longitude (or vice versa). Both are required." |
| **Very large CSV (>1000 rows)** | Accept and process. Nominatim calls may take minutes if many are uncached. Frontend shows progress indicator. |
| **PNG download fails** | Show error message: "Failed to capture map image. Please try again." Log the error client-side. |
| **Browser does not support html2canvas** | Gracefully hide download buttons if canvas capture is not supported. |

---

## 7. Future Considerations

| Feature | Reason for Deferral |
|---|---|
| **Click interaction on markers** | Not needed for V1. Hover tooltip on datacenter markers is sufficient. Prospect marker tooltips could be added later. |
| **Prospect data persistence / user sessions** | V1 is stateless. If sales teams want to save and share maps, this would require D1 or R2 storage and authentication-aware sessions. |
| **SVG/PDF export** | V1 supports PNG only. PDF export would require a server-side rendering approach (e.g., Browser Rendering API). |
| **Prospect labels on markers** | Adding a `name` column to the CSV and showing it on hover/click. Simple extension of the current data model. |
| **Proximity analysis** | Calculating and displaying distances between prospect sites and nearest datacenters. Useful for sales conversations but adds complexity. |
| **Multiple map styles** | Allow switching between map tile providers (satellite, dark mode, etc.). |
| **Bulk geocoding optimization** | Batch Nominatim calls or switch to a bulk geocoding provider if CSV sizes grow significantly. |

---

## Manual Setup Required

The following must be configured manually outside of the codebase:

1. **Cloudflare Account** — Update `account_id` in `wrangler.toml` with your Cloudflare account ID.
2. **Custom Domain** — Update the `[[routes]]` `pattern` in `wrangler.toml` with your domain, or remove the `[[routes]]` block and set `workers_dev = true` to use the default `*.workers.dev` subdomain.
3. **KV Namespaces** — Create two KV namespaces (`npx wrangler kv namespace create DATACENTERS` and `npx wrangler kv namespace create GEOCODE_CACHE`) and update the `id` fields in `wrangler.toml` with the returned IDs.
4. **Cloudflare Access** (optional) — Create an Access application for your domain to restrict access.
5. **Initial datacenter data** — After first deploy, click the **Sync Now** button in the Datacenters overlay, or call `POST /api/sync` directly, or wait for the scheduled 01:00 UTC cron to populate datacenter locations.
