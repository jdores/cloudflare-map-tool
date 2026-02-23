# Change Requests

> **Instructions for the LLM:** When processing this file, implement each outstanding change request in order. For each one:
> 1. Ask clarifying questions if anything is ambiguous — do not assume.
> 2. Check `design/references/` for any supporting context (images, logs, screenshots) mentioned in the request.
> 3. Check `design/assets/` for any app files (images, fonts, static files) that need to be integrated into the project. Always keep the originals in `design/assets/`.
> 4. Implement the code changes in `src/`.
> 5. Update `design/prd.md` to reflect the change.
> 6. Move the completed request from **Outstanding** to **Finalized** below.
> 7. Update `README.md` to reflect the current state of the project.
> 8. Append an entry to `design/changelog.md`.

---

## Outstanding

<!-- Add change requests here using the format below:

### CR-001: Short title
**Priority:** P0 / P1 / P2
**Description:** What needs to change and why.
**References:** (optional) List any files in design/references/ that provide context.
**Assets:** (optional) List any files in design/assets/ to integrate into the project.
**Acceptance criteria:**
- [ ] Criterion 1
- [ ] Criterion 2

-->
---

## Finalized

### CR-029: Marker size equalization
The blue prospect dots appeared bigger than the orange datacenter dots.

**Completed:** 2026-02-20

**Summary:** Confirmed that prospect (blue) markers had `radius: 7` and `weight: 1.5` while datacenter (orange) markers had `radius: 5` and `weight: 1`. This was the starting point for the marker sizing work in CR-030. Updated FR-011.

### CR-030: Overlapping marker visibility
When an orange datacenter dot and a blue prospect dot share the same location, one hides the other. Use differentiated sizing (orange `radius: 7`, blue `radius: 4`) so co-located markers show an orange ring around a blue center. Ensure blue markers always stay on top, even after toggling the datacenter layer or syncing.

**Completed:** 2026-02-20

**Summary:** Set datacenter (orange) markers to `radius: 7` and prospect (blue) markers to `radius: 4`. Added `prospectLayer.bringToFront()` after both the datacenter layer toggle (Show Datacenters) and the Sync Now datacenter rebuild, ensuring blue markers always render on top regardless of user interaction. When both marker types share a location, the smaller blue dot appears inside the larger orange dot, creating a clear co-location indicator. Updated FR-011.

### CR-027: Small edit to the Help overlay
Where you read "Ask the following prompt to your AI assistant:" replace with "Use this prompt with your preferred AI tool to generate the CSV:"

**Completed:** 2026-02-20

**Summary:** Replaced the Pro-tip intro text from "Ask the following prompt to your AI assistant:" to "Use this prompt with your preferred AI tool to generate the CSV:". Updated FR-015.

### CR-028: Rename button
"Download Template" should be renamed to "Download CSV Template"

**Completed:** 2026-02-20

**Summary:** Renamed the "Download Template" button to "Download CSV Template" in the header, and updated the matching entry in the Help overlay Buttons table. Updated FR-003, FR-017.

### CR-026: Additional information on the help button
Add a Pro-tip section at the bottom of the current help section with an AI assistant prompt template for generating CSV files.

**Completed:** 2026-02-20

**Summary:** Added a "Pro-tip" callout section at the bottom of the Help overlay with a copyable AI assistant prompt template. The prompt instructs an AI to research a company's points of presence and generate a CSV file matching the app's format, rules, and examples. Styled as a blue callout box (light blue background, blue border and heading). Updated FR-015.

### CR-025: Re-order buttons
The hide datacenters button should be moved to the right of the Buttons with the number of datacenters. The "CSV help" button should be the button most to the right.

**Completed:** 2026-02-20

**Summary:** Reordered header buttons to: Download Template, Upload CSV, Download Full Map, Download Current View, Datacenters, Hide/Show Datacenters, Help (rightmost). Updated FR-017.

### CR-026: Rename CSV help button
This button should be renamed to "Help".

**Completed:** 2026-02-20

**Summary:** Renamed the "CSV Help" button to "Help". Updated the overlay title from "CSV Template Instructions" to "Help". Updated FR-015.

### CR-027: Extend help instructions
Extend the instructions for the help buttons to include information the function of the different buttons.

**Completed:** 2026-02-20

**Summary:** Added a "Buttons" section to the Help overlay with a table describing each header button (Download Template, Upload CSV, Download Full Map, Download Current View, Datacenters, Hide/Show Datacenters). The CSV template instructions remain below. Made the overlay wider to accommodate the new content. Updated FR-015.

### CR-028: Modify footer
Remove "© 2026 José Dores." Keep the rest.

**Completed:** 2026-02-20

**Summary:** Removed "© 2026 José Dores." from the footer. Now reads: "Built with Cloudflare Workers / GitHub / GeoNames (CC-BY) / Map tiles: © OpenStreetMap contributors". Updated FR-022.

### CR-029: Consistent button design
All the buttons should have the same design, colour scheme, font and no bold on the text. The only exception is the "Hide Datacenters" button which should become dark grey with white letters when clicked and toggled to "Show Datacenters".

**Completed:** 2026-02-20

**Summary:** Changed `font-weight` from 500 to 400 on all `.btn` elements. The "Hide Datacenters" toggle now uses the same standard grey style as other buttons when active (datacenters visible), and switches to dark grey (`#404040`) with white text when toggled to "Show Datacenters" (datacenters hidden). Removed the previous Cloudflare orange toggle styling. Updated FR-024.

### CR-024: Hide Cloudflare datacenters
Add a toggle button that removes the Cloudflare datacenter locations from the map.

**Completed:** 2026-02-20

**Summary:** Added a "Hide Datacenters" / "Show Datacenters" toggle button in the header bar. When active (datacenters visible), the button is Cloudflare orange; when inactive, it uses the standard grey header button style. The toggle uses Leaflet's `map.removeLayer()` / `map.addLayer()` on the existing `datacenterLayer` feature group (FR-024).

### CR-023: Sync data doesn't persist across page refreshes
The parser is now working as expected and the correct number of datacenters shows up when I click the Sync Now button. However if I refresh the page, the old number and list of datacenters shows up.

**Completed:** 2026-02-20

**Summary:** The `GET /api/datacenters` response had `Cache-Control: public, max-age=3600`, causing the browser to serve a stale cached response for up to 1 hour after a sync. Changed the header to `Cache-Control: no-store` so the browser always fetches fresh data from KV on each page load. KV reads are sub-millisecond at the edge, so there is no performance penalty.

### CR-022: Datacenter parser noise — false locations from navigation/footer
The parser was picking up non-city entries from the Cloudflare website navigation and footer (see references/datacenters-window02.png).

**Completed:** 2026-02-20

**Summary:** Tightened the city-only fallback parser in `parseCitiesFromMarkdown()` to require a trailing `*` or `\*` suffix (which real city-only entries like `Taipei*` have, but navigation items don't) and reject ALL UPPERCASE text (catching nav items like "COMPANY", "COMPLIANCE"). This eliminates false positives from `htmlToText()` flattening the full page. Updated PRD edge case documentation.

### CR-022: Button for manual sync
I clicked the Sync Now button and it didn't pick up Taipei that is still missing. Not sure if the sync is still ongoing. The button should remain blank and unclickable while the sync is in progress.
I also dont understand the message "Loading datacenter locations..."
The Last updated: should show the data and the hour of the time the sync finished.
Screenshot of the window right now in references/datacenters-window.png

**Completed:** 2026-02-20

**Summary:** Fixed 4 issues: (1) Added a generic `.hidden { display: none !important; }` CSS rule — the "Loading datacenter locations..." text was visible alongside the data because the existing `.hidden` rules were scoped to specific classes. (2) Sync button now shows blank text with a CSS spinner animation while syncing, instead of "Syncing..." text. (3) "Last updated" now shows date and time (e.g. "Feb 20, 2026 02:36 PM") instead of date only. (4) Added HTML fallback parsing in `datacenter-fetcher.ts` — the deployed Worker's `fetch()` to cloudflare.com returns HTML instead of markdown; the new `htmlToText()` function converts HTML to line-per-element text that the existing parser handles, fixing the Taipei missing issue (FR-009, FR-023 updated).

### CR-021: Button for manual sync
The window for Cloudflare Datacenters should have a manual sync button that will trigger a sync of the datacenter locations.
If the number of locations changes, the button number should show the updated count.

**Completed:** 2026-02-20

**Summary:** Added a `POST /api/sync` endpoint (`src/routes/sync.ts`) that runs the same datacenter fetch/parse/geocode pipeline as the daily cron and returns the updated data. Added a "Sync Now" button in the datacenter overlay header. On click, the button disables with "Syncing..." text, calls the endpoint, and on success updates the overlay list, map markers, and header button count with the refreshed data (FR-023).

### CR-020: Update footer
Right now the footer shows City data: GeoNames (CC-BY) Map tiles: © OpenStreetMap contributors GitHub with the proper hyperlinks
I want it to show. "2026 José Dores. Built with Cloudflare Workers / Github / GeoNames (CC-BY) / Map tiles: © OpenStreetMap contributors"
Keep the same hyperlinks.

**Completed:** 2026-02-20

**Summary:** Replaced the footer content with "© 2026 José Dores. Built with Cloudflare Workers / GitHub / GeoNames (CC-BY) / Map tiles: © OpenStreetMap contributors". All names link to their respective sites: Cloudflare Workers → workers.cloudflare.com, GitHub → github.com/jdores/cloudflare-map-tool, GeoNames → geonames.org, OpenStreetMap → openstreetmap.org/copyright (FR-022 updated).

### CR-019: Taipei missing from Datacenter locations
Taipei was missed as a Cloudflare Datacenter location because it has no country code on the Cloudflare network page.

**Completed:** 2026-02-20

**Summary:** Added a fallback parser in `datacenter-fetcher.ts` for city entries without a 2-letter country code (e.g. `Taipei\*`). The existing regex patterns only matched `City, CC` format; the new fallback handles city-only lines by stripping trailing `\*`/`*` suffixes and emitting an entry with an empty country code. The geocoder resolves the city from the static table and the country is inferred from the geocode result label. Added edge case documentation to PRD.

### CR-018: Update README.md for self-deploy
Update the README.md instructions for developers that want to deploy this project on their own Cloudflare account.

**Completed:** 2026-02-20

**Summary:** Rewrote README.md with step-by-step self-deploy instructions: configure account_id, create KV namespaces, update wrangler.toml bindings, deploy, and trigger initial cron. Removed reference to being live at maps.jdores.xyz. Updated wrangler.toml to use placeholder values for account_id, custom domain, and KV namespace IDs. Updated PRD Manual Setup section accordingly.

### CR-017: Add GitHub link
Add a link to the GitHub repository on the website.

**Completed:** 2026-02-20

**Summary:** Added a GitHub repository link (`https://github.com/jdores/cloudflare-map-tool`) to the page footer alongside existing GeoNames and OpenStreetMap attribution links (FR-022).

### CR-017: Full static geolocation database
We started with a limited list of major cities to test the prototype. I would like us to upload the full database to our app now.

**Completed:** 2026-02-20

**Summary:** Replaced the curated ~500 city dataset with the full GeoNames cities15000 dataset (~40,000 entries covering all cities with population >= 15,000). Includes asciiname alternates (e.g. "Sao Paulo" for "São Paulo") and common aliases (e.g. "New York" for "New York City", "Bombay" for "Mumbai"). Added a Map-based index in the geocoder for O(1) city name lookups instead of linear scan. Bundle size: 4.5 MB / 936 KB gzipped (within 10 MB Worker limit).


### CR-016: Error messages
I uploaded the same test CSV file from before (see references/test.csv). Now the 3 entries got populated in the map but I still get an error (see references/test2.png). Fix it.

**Completed:** 2026-02-20

**Summary:** Fixed `prospectLayer.getBounds is not a function` error by changing `L.layerGroup()` to `L.featureGroup()` for both the datacenter and prospect layers. `L.layerGroup` does not support `getBounds()` which was being called to auto-fit the map viewport after adding markers.

### CR-015: Error messages
I uploaded a test CSV file (see references/test.csv). The first 2 entries worked (Abrantes and Girabolhos) but the third one (Guinea) failed.
The problem is that the error message is not helpful (see references/test.png). It should state what entries failed and why.

**Completed:** 2026-02-20

**Summary:** Improved error messages across the stack: (1) Server-side geocoding errors now include the input values that failed (e.g. `Could not geocode "Guinea" (row 4)`); (2) Added state-only fallback — if only the `state` column has a value, the geocoder tries to interpret it as a location (country static table then Nominatim), and if that fails, suggests the value may be in the wrong column; (3) Frontend catch-all error now includes the actual error detail instead of a generic "Please try again" message (FR-004, FR-005 updated).


### CR-014: Rename image files
The image downloaded should be named cloudflare-map-full.png for the "Download Full Map" button and cloudflare-map-viewport.png for the "Download Current View" button.

**Completed:** 2026-02-20

**Summary:** Updated download filenames in `captureMap()` in `src/public/app.js` to `cloudflare-map-full.png` and `cloudflare-map-viewport.png` respectively (FR-007, FR-008 updated).

---

### CR-013: Download current view button fix
The image downloaded by the "Download Current View" button is not showing the locations.

**Completed:** 2026-02-20

**Summary:** Switched Leaflet map to Canvas renderer (`preferCanvas: true`) so `html2canvas` can reliably capture circle markers. Added `waitForTiles()` helper to ensure tiles and canvas are fully rendered before capture for both full map and viewport downloads (FR-021).

---

### CR-010: Remove zoom controls from downloaded images
Remove the + and - zoom buttons from PNG downloads.

**Completed:** 2026-02-20

**Summary:** Leaflet zoom controls and attribution are now hidden before html2canvas capture and restored afterward. Downloaded PNGs are clean map images (FR-020).

---

### CR-011: Organize datacenter list by region
Group datacenters by region as per the Cloudflare website.

**Completed:** 2026-02-20

**Summary:** Updated the datacenter fetcher to preserve region info (North America, Latin America & the Caribbean, Africa, Europe, Middle East, Asia, Mainland China, Oceania) in the KV data. Updated the frontend overlay to display datacenter cities grouped by region with collapsible headings and per-region counts (FR-016 updated).

---

### CR-012: Change CSV template file name
Rename to customer-locations.csv.

**Completed:** 2026-02-20

**Summary:** Updated the `Content-Disposition` header in `src/routes/template.ts` to use filename `customer-locations.csv` (FR-019).

---

### CR-013: Upload CSV button style
Make Upload CSV match other header buttons.

**Completed:** 2026-02-20

**Summary:** Removed the `.btn-upload` orange accent class and CSS. Upload CSV now uses the same `.btn-header` styling as all other buttons (FR-017 updated).

---

### CR-002: Change logo
Replace the logo with the image provided in assets.

**Completed:** 2026-02-20

**Summary:** Replaced the inline SVG logo with a PNG image (`cloudflare-logo.png`) sourced from `design/assets/Cloudflare_Logo.svg`. Updated HTML and CSS.

---

### CR-003: Change to CSV template file
Remove the instructions from the CSV template file.

**Completed:** 2026-02-20

**Summary:** Removed all comment/instruction lines from the CSV template. The downloaded template now contains only the header row and example data rows.

---

### CR-004: Add a button to the website with CSV template instructions
The button should be in the top right corner of the website.

**Completed:** 2026-02-20

**Summary:** Added a "CSV Help" button in the header that opens a modal overlay with column descriptions, precedence rules, and usage examples (FR-015).

---

### CR-005: Datacenter locations
Add a button that shows the number and name of the location of the datacenters.

**Completed:** 2026-02-20

**Summary:** Added a "Datacenters" button in the header that shows the count (e.g. "336 Datacenters") and opens a modal overlay with an alphabetical grid of all datacenter cities, country codes, and metadata (FR-016).

---

### CR-006: Download map buttons
Move download buttons to the header.

**Completed:** 2026-02-20

**Summary:** Moved "Download Full Map" and "Download Current View" buttons from floating position to the header bar. Removed the old `.download-controls` floating div.

---

### CR-007: Consistent design of the top right buttons
All buttons have consistent styling and ordering.

**Completed:** 2026-02-20

**Summary:** Applied uniform `.btn-header` styling to all header buttons. Set order: Download Template, CSV Help, Upload CSV, Download Full Map, Download Current View, Datacenters. Upload CSV is distinguished with Cloudflare orange (FR-017).

---

### CR-008: Change title of the app
Change from "Prospect Map" to "Cloudflare Map Tool".

**Completed:** 2026-02-20

**Summary:** Updated the `<title>` tag and header `<h1>` to "Cloudflare Map Tool" (FR-018).

---

### CR-009: Update the favicon
Add favicon from assets/favicon.png.

**Completed:** 2026-02-20

**Summary:** Copied `favicon.png` from `design/assets/` to `src/public/` and added `<link rel="icon">` to the HTML `<head>`.

---

### CR-001: Initial implementation
Implement the PRD.

**Completed:** 2026-02-19

**Summary:** Full initial implementation of the Cloudflare Sales Prospect Map Tool per the PRD. Includes:
- Project scaffolding (Wrangler, TypeScript, KV namespaces)
- Static geocoding lookup tables (~500 cities, ~200 countries)
- Three-tier geocoding service (static table → KV cache → Nominatim fallback)
- Daily cron job to fetch Cloudflare datacenter locations from network page
- API routes for datacenter data, geocoding, and CSV template download
- Frontend with Leaflet.js map, Cloudflare branding, CSV upload, error reporting, and PNG download
- Custom domain `maps.jdores.xyz` with `workers.dev` disabled
