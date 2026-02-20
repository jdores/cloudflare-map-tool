# Changelog

## 2026-02-20 — CR-019: Fix Taipei missing from datacenter locations

**Description:** Fixed the datacenter markdown parser to handle city entries without a 2-letter country code, which caused Taipei to be silently skipped.

**Changes:**

- Added a fallback parsing path in `parseCitiesFromMarkdown()` for lines that don't contain a comma (i.e., no `City, CC` pattern). The fallback strips trailing `\*` or `*` suffixes, validates the text looks like a city name (starts with a capital letter, reasonable length, no URLs/markdown), and emits an entry with an empty country code. The existing geocoder resolves the city from the static lookup table, and the country is inferred from the geocode result label (line 196: `loc.country || result.label.split(', ').pop()`).
- Updated JSDoc comment to document the city-only pattern.

**Files modified:**
- `src/services/datacenter-fetcher.ts` — Added city-only fallback parser; updated JSDoc
- `design/prd.md` — Added edge case for datacenter entries without country codes
- `design/change-request.md` — Moved CR-019 to Finalized

**Rationale:** CR-019 (FR-009 bugfix).

---

## 2026-02-20 — CR-017 & CR-018: GitHub link and self-deploy README

**Description:** Added a GitHub repository link to the website footer and rewrote README.md with self-deploy instructions.

**Changes:**

- **CR-017 (GitHub link):** Added a link to `https://github.com/jdores/cloudflare-map-tool` in the page footer (`index.html`), alongside the existing GeoNames and OpenStreetMap attribution links.
- **CR-018 (Self-deploy README):** Rewrote `README.md` with step-by-step instructions for deploying on any Cloudflare account: configure `account_id`, create KV namespaces, update `wrangler.toml` bindings, deploy, trigger initial cron, and optionally set up Cloudflare Access. Removed reference to being live at `maps.jdores.xyz`. Updated `wrangler.toml` to use placeholder values (`<your-account-id>`, `maps.example.com`, `<your-datacenters-namespace-id>`, `<your-geocode-cache-namespace-id>`). Updated PRD Manual Setup section to match.

**Files modified:**
- `src/public/index.html` — Added GitHub link to footer
- `README.md` — Full rewrite with self-deploy instructions
- `wrangler.toml` — Replaced account_id, domain, and KV namespace IDs with placeholders
- `design/prd.md` — Added FR-022; updated Manual Setup section with placeholder instructions
- `design/change-request.md` — Moved CR-017 and CR-018 to Finalized

**Rationale:** CR-017 (FR-022), CR-018.

---

## 2026-02-20 — CR-017: Full GeoNames cities15000 static geolocation database

**Description:** Replaced the prototype ~500 city dataset with the complete GeoNames cities15000 dataset for comprehensive worldwide city coverage.

**Changes:**

- Downloaded and processed the GeoNames `cities15000.txt` dataset (all cities with population >= 15,000)
- Added asciiname alternates (~6,800 entries) so ASCII searches match cities with diacritics (e.g. "Sao Paulo" matches "São Paulo")
- Added 14 common aliases for well-known city name variants: New York → New York City, Bombay → Mumbai, Calcutta → Kolkata, Madras → Chennai, Bangalore → Bengaluru, Peking → Beijing, Canton → Guangzhou, Saigon → Ho Chi Minh City, Rangoon → Yangon, etc.
- Final dataset: ~40,000 entries across 244 countries
- Added a Map-based index (`cityIndex`) in the geocoder to replace linear array scan — O(1) city name lookup instead of O(n) per query
- Bundle size increased from ~96 KB to ~4.5 MB (936 KB gzipped), well within the 10 MB Worker limit

**Files modified:**
- `src/data/cities.json` — Replaced with full GeoNames dataset (~40K entries, 4.3 MB)
- `src/services/geocoder.ts` — Added `cityIndex` Map for O(1) lookups; `lookupCityStatic` now uses index
- `design/prd.md` — Updated city data references from ~500 to ~40K
- `design/change-request.md` — Moved CR-017 to Finalized

**Rationale:** CR-017 (FR-004).

---

## 2026-02-20 — CR-016: Fix getBounds error after CSV upload

**Description:** Fixed a runtime error (`prospectLayer.getBounds is not a function`) that occurred after successfully geocoding CSV locations.

**Changes:**

- Changed `datacenterLayer` and `prospectLayer` from `L.layerGroup()` to `L.featureGroup()`. `L.layerGroup` does not have a `getBounds()` method — only `L.featureGroup` does. The code was calling `prospectLayer.getBounds()` and `datacenterLayer.getBounds()` to fit the map viewport after adding markers, which threw an error.

**Files modified:**
- `src/public/app.js` — Switched layer groups to feature groups

**Rationale:** CR-016 (FR-002 bugfix).

---

## 2026-02-20 — CR-015: Descriptive error messages and state-column fallback

**Description:** Improved geocoding error messages to include the input values that failed, and added a fallback for values placed in the `state` column.

**Changes:**

- **Server-side (geocoder.ts):** All error messages now include the actual input values that failed geocoding (e.g. `Could not geocode "Guinea" (row 4)` instead of generic `Could not geocode location on row 4`). Lat/lon validation errors include the invalid value. Added a new state-only fallback path: if only the `state` column has a value (no city, no country), the geocoder attempts to interpret it as a location via the static country table and Nominatim, with a helpful error message suggesting the value may be in the wrong column if lookup fails.
- **Frontend (app.js):** The catch-all error message now includes the actual error detail (`err.message`) instead of just "Please try again". The non-200 status handler now shows the HTTP status code when no error body is available.

**Files modified:**
- `src/services/geocoder.ts` — Descriptive error messages with input values; state-only geocoding fallback
- `src/public/app.js` — Improved error display for failed requests and non-200 responses
- `design/prd.md` — Updated FR-004, FR-005; updated edge cases for wrong-column values and lat/lon errors
- `design/change-request.md` — Moved CR-015 to Finalized

**Rationale:** CR-015 (FR-004, FR-005).

---

## 2026-02-20 — CR-013 (fix) & CR-014: Canvas renderer for reliable PNG capture, renamed download files

**Description:** Fixed "Download Current View" not showing markers in the captured PNG, and renamed download filenames.

**Changes:**

- **CR-013 (Download current view fix):** The root cause was that Leaflet renders circle markers as SVG elements by default, which `html2canvas` cannot reliably capture. Switched the Leaflet map to use the Canvas renderer via `preferCanvas: true`, so all markers are drawn on a `<canvas>` element that `html2canvas` can capture. Also added a `waitForTiles()` helper that waits for tile layers to finish loading (with a timeout fallback) before triggering the capture — this applies to both full map and viewport downloads, replacing the previous hardcoded 1500ms delay.
- **CR-014 (Rename image files):** Changed download filenames from `cloudflare-prospect-map-full.png` / `cloudflare-prospect-map-viewport.png` to `cloudflare-map-full.png` / `cloudflare-map-viewport.png`.

**Files modified:**
- `src/public/app.js` — Added `preferCanvas: true` to map init; added `waitForTiles()` helper; updated `captureMap()` to use tile-load waiting for both paths; changed download filenames
- `design/prd.md` — Updated FR-007, FR-008 with new filenames and tile-wait behavior; added FR-021 (Canvas renderer)
- `design/change-request.md` — Moved CR-013 (fix) and CR-014 to Finalized

**Rationale:** CR-013 (FR-021), CR-014 (FR-007, FR-008).

---

## 2026-02-20 — CR-010 through CR-013: Clean PNGs, region-grouped datacenters, template rename, button consistency

**Description:** Implemented 4 change requests for cleaner downloads, region-organized datacenter list, CSV template rename, and uniform button styling.

**Changes:**

- **CR-010 (Clean PNGs):** Modified `captureMap()` in `app.js` to hide Leaflet zoom controls (`.leaflet-control-zoom`) and attribution (`.leaflet-control-attribution`) before html2canvas capture, then restore them afterward.
- **CR-011 (Region-grouped datacenters):** Updated `datacenter-fetcher.ts` to preserve region names (North America, Latin America & the Caribbean, Africa, Europe, Middle East, Asia, Mainland China, Oceania) from the CF network page markdown. Added `region` field to `DatacenterLocation` interface and KV data. Updated frontend overlay JS to group datacenters by region with headings and per-region counts. Added `.dc-region-heading` and `.dc-region-grid` CSS.
- **CR-012 (Template rename):** Changed `Content-Disposition` filename from `prospect-locations-template.csv` to `customer-locations.csv` in `src/routes/template.ts`.
- **CR-013 (Button consistency):** Removed `.btn-upload` class from the Upload CSV label in `index.html` and removed the corresponding orange CSS rules. All header buttons now share identical `.btn-header` styling.

**Files modified:**
- `src/public/app.js` — Hide/restore Leaflet controls during capture; region-grouped datacenter list rendering
- `src/public/style.css` — Removed `.btn-upload` styles; added `.dc-region-heading` and `.dc-region-grid` styles; replaced flat grid with region-grouped layout
- `src/public/index.html` — Removed `btn-upload` class from Upload CSV label
- `src/services/datacenter-fetcher.ts` — Added `region` field to data model; parser now tracks current region heading
- `src/routes/template.ts` — Changed download filename to `customer-locations.csv`
- `design/prd.md` — Updated FR-007, FR-008, FR-016, FR-017; added FR-019, FR-020; updated KV data model
- `design/change-request.md` — Moved CR-010 through CR-013 to Finalized

**Rationale:** CR-010 (FR-020), CR-011 (FR-016), CR-012 (FR-019), CR-013 (FR-017).

---

## 2026-02-20 — CR-002 through CR-009: UI refinements and new features

**Description:** Implemented 8 change requests covering logo, CSV template, overlays, button layout, title, and favicon.

**Changes:**

- **CR-002 (Logo):** Replaced inline SVG logo with PNG image from `design/assets/Cloudflare_Logo.svg`. Copied to `src/public/cloudflare-logo.png`. Updated `index.html` to use `<img>` tag and CSS for sizing.
- **CR-003 (CSV template):** Removed all comment/instruction lines from `src/utils/csv.ts`. Template now contains only header + example rows.
- **CR-004 (CSV Help overlay):** Added "CSV Help" button in header. New modal overlay in `index.html` with column descriptions, precedence rules, and examples. Added overlay CSS and JS handlers.
- **CR-005 (Datacenter list):** Added "Datacenters" button in header showing count (updates dynamically after data loads). Modal overlay displays alphabetical grid of all datacenter cities with country codes, total count, unique countries, and last-updated date.
- **CR-006 (Download buttons):** Moved "Download Full Map" and "Download Current View" from floating position to header bar. Removed `.download-controls` div and CSS.
- **CR-007 (Consistent buttons):** Applied uniform `.btn-header` styling to all header buttons. Set order: Download Template, CSV Help, Upload CSV, Download Full Map, Download Current View, Datacenters. Upload CSV distinguished with Cloudflare orange.
- **CR-008 (Title):** Changed page title and header from "Prospect Map" / "Cloudflare Prospect Map" to "Cloudflare Map Tool".
- **CR-009 (Favicon):** Copied `favicon.png` from `design/assets/` to `src/public/`. Added `<link rel="icon">` tag.
- **Housekeeping:** Removed `remote = true` from KV namespace bindings in `wrangler.toml` (was temporarily added for cron testing against production KV).

**Files created:**
- `src/public/cloudflare-logo.png` — Cloudflare logo (from `design/assets/Cloudflare_Logo.svg`)
- `src/public/favicon.png` — Favicon (from `design/assets/favicon.png`)

**Files modified:**
- `src/public/index.html` — New logo, favicon, title, button layout, CSV Help overlay, datacenter list overlay
- `src/public/style.css` — Unified `.btn-header` styles, overlay/modal styles, datacenter list grid, removed floating controls
- `src/public/app.js` — Overlay open/close logic, datacenter list rendering, dynamic button count, updated html2canvas check
- `src/utils/csv.ts` — Removed comment/instruction lines from template
- `wrangler.toml` — Removed `remote = true` from KV bindings
- `design/prd.md` — Added FR-015 through FR-018, updated FR-003, FR-007, FR-008, FR-010 descriptions
- `design/change-request.md` — Moved CR-002 through CR-009 to Finalized
- `README.md` — Updated features, title references

**Rationale:** CR-002, CR-003, CR-004, CR-005, CR-006, CR-007, CR-008, CR-009 implementing FR-015, FR-016, FR-017, FR-018.

---

## 2026-02-19 — CR-001: Initial implementation

**Description:** Full initial implementation of the Cloudflare Sales Prospect Map Tool.

**Files created:**
- `package.json` — Project manifest with dev dependencies (Wrangler 4.67.0, TypeScript 5.9.x)
- `tsconfig.json` — TypeScript config using Wrangler-generated runtime types
- `wrangler.toml` — Worker config with KV bindings, cron trigger (01:00 UTC daily), custom domain `maps.jdores.xyz`, `workers_dev = false`, observability enabled
- `worker-configuration.d.ts` — Generated runtime types via `wrangler types`
- `LICENSE` — MIT license
- `.gitignore` — Standard ignores for Node/Wrangler/OS files
- `src/index.ts` — Worker entry point with request routing and cron handler
- `src/routes/datacenters.ts` — `GET /api/datacenters` handler
- `src/routes/geocode.ts` — `POST /api/geocode` handler
- `src/routes/template.ts` — `GET /api/template` handler
- `src/services/geocoder.ts` — Three-tier geocoding (static table → KV cache → Nominatim)
- `src/services/nominatim.ts` — Nominatim API client with 1 req/sec rate limiting
- `src/services/datacenter-fetcher.ts` — Cron job to fetch/geocode CF datacenter locations
- `src/utils/normalize.ts` — String normalization and KV cache key builders
- `src/utils/csv.ts` — CSV template generation
- `src/data/cities.json` — Static city lookup table (~500 major world cities)
- `src/data/countries.json` — Static country centroid table (~200 countries/territories)
- `src/public/index.html` — Frontend HTML with Leaflet map, Cloudflare branding, controls
- `src/public/style.css` — Styles with Cloudflare orange branding, responsive layout
- `src/public/app.js` — Client-side JS for map, CSV upload/parsing, geocoding, PNG download

**Files modified:**
- `design/prd.md` — Updated to reflect actual implementation details (routes syntax, tech versions, KV IDs)
- `design/change-request.md` — Moved CR-001 from Outstanding to Finalized

**KV namespaces created:**
- `DATACENTERS` (id: `f4fcd97d2e724a25b878de1471d074a7`)
- `GEOCODE_CACHE` (id: `6b89124a4d8b48df84340e715c11e2ee`)

**Rationale:** CR-001, implementing FR-001 through FR-014.
