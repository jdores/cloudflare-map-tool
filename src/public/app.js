/**
 * Cloudflare Sales Prospect Map Tool — Client-side application.
 *
 * Handles:
 * - Leaflet map initialization with OpenStreetMap tiles
 * - Loading and displaying datacenter markers (orange)
 * - CSV upload, parsing (PapaParse), and geocoding via API
 * - Displaying prospect markers (blue)
 * - Error banner for failed geocoding rows
 * - PNG download (full world view + current viewport)
 */

// ============================================================
// Map initialization
// ============================================================

const map = L.map('map', {
  center: [20, 0],
  zoom: 2,
  minZoom: 2,
  worldCopyJump: true,
  preferCanvas: true,  // Use Canvas renderer so html2canvas can capture markers
});

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
}).addTo(map);

// Layer groups — use featureGroup so getBounds() is available for fitBounds
const datacenterLayer = L.featureGroup().addTo(map);
const prospectLayer = L.featureGroup().addTo(map);

// ============================================================
// Marker factories
// ============================================================

/**
 * Create an orange circle marker for a datacenter.
 */
function createDatacenterMarker(lat, lon, city) {
  const marker = L.circleMarker([lat, lon], {
    radius: 7,
    fillColor: '#f6821f',
    color: '#c45a00',
    weight: 1,
    opacity: 1,
    fillOpacity: 0.85,
  });

  if (city) {
    marker.bindTooltip(city, {
      className: 'dc-tooltip',
      direction: 'top',
      offset: [0, -8],
    });
  }

  return marker;
}

/**
 * Create a blue circle marker for a prospect location.
 */
function createProspectMarker(lat, lon, label) {
  return L.circleMarker([lat, lon], {
    radius: 4,
    fillColor: '#2563eb',
    color: '#1e40af',
    weight: 1,
    opacity: 1,
    fillOpacity: 0.85,
  }).bindTooltip(label || '', {
    direction: 'top',
    offset: [0, -5],
  });
}

// ============================================================
// Banner helpers
// ============================================================

const bannerEl = document.getElementById('banner');

function showBanner(message, type) {
  bannerEl.className = 'banner ' + type;
  bannerEl.innerHTML =
    '<button class="banner-close" onclick="closeBanner()">&times;</button>' + message;
}

function closeBanner() {
  bannerEl.className = 'banner hidden';
  bannerEl.innerHTML = '';
}

// Make closeBanner available globally for the onclick handler
window.closeBanner = closeBanner;

// ============================================================
// Progress helpers
// ============================================================

const progressEl = document.getElementById('progress');

function showProgress(text) {
  progressEl.classList.remove('hidden');
  progressEl.querySelector('.progress-text').textContent = text || 'Geocoding locations...';
}

function hideProgress() {
  progressEl.classList.add('hidden');
}

// ============================================================
// Load datacenter locations on page load
// ============================================================

async function loadDatacenters() {
  try {
    const response = await fetch('/api/datacenters');

    if (response.status === 503) {
      showBanner(
        'Datacenter locations are not yet available. The daily sync has not run yet. ' +
        'Prospect locations can still be uploaded.',
        'warning'
      );
      return;
    }

    if (!response.ok) {
      showBanner('Failed to load datacenter locations.', 'error');
      return;
    }

    const data = await response.json();

    if (!data.locations || data.locations.length === 0) {
      showBanner('No datacenter locations found.', 'warning');
      return;
    }

    datacenterLayer.clearLayers();
    for (const loc of data.locations) {
      createDatacenterMarker(loc.lat, loc.lon, loc.city).addTo(datacenterLayer);
    }

    // Update datacenter button with count
    document.getElementById('btn-datacenters').textContent = data.locations.length + ' Datacenters';

    // Cache for overlay use
    datacenterData = data;

    console.log('Loaded ' + data.locations.length + ' datacenter locations (updated: ' + data.lastUpdated + ')');
  } catch (err) {
    console.error('Failed to load datacenters:', err);
    showBanner('Failed to load datacenter locations. Please refresh the page.', 'error');
  }
}

loadDatacenters();

// ============================================================
// Overlay helpers
// ============================================================

function openOverlay(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeOverlay(id) {
  document.getElementById(id).classList.add('hidden');
}

// Close buttons
document.querySelectorAll('.overlay-close').forEach(function (btn) {
  btn.addEventListener('click', function () {
    closeOverlay(btn.getAttribute('data-overlay'));
  });
});

// Close on backdrop click
document.querySelectorAll('.overlay').forEach(function (overlay) {
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) {
      overlay.classList.add('hidden');
    }
  });
});

// Close on Escape key
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    document.querySelectorAll('.overlay:not(.hidden)').forEach(function (overlay) {
      overlay.classList.add('hidden');
    });
  }
});

// ============================================================
// Datacenter layer toggle
// ============================================================

document.getElementById('btn-toggle-dc').addEventListener('click', function () {
  var btn = document.getElementById('btn-toggle-dc');
  if (map.hasLayer(datacenterLayer)) {
    map.removeLayer(datacenterLayer);
    btn.textContent = 'Show Datacenters';
    btn.classList.remove('active');
  } else {
    map.addLayer(datacenterLayer);
    prospectLayer.bringToFront();
    btn.textContent = 'Hide Datacenters';
    btn.classList.add('active');
  }
});

// ============================================================
// CSV Help overlay
// ============================================================

document.getElementById('btn-csv-help').addEventListener('click', function () {
  openOverlay('overlay-csv-help');
});

// ============================================================
// Datacenter list overlay
// ============================================================

var datacenterData = null; // Cached after first load

document.getElementById('btn-datacenters').addEventListener('click', function () {
  openOverlay('overlay-datacenters');
  populateDatacenterList();
});

function populateDatacenterList() {
  if (datacenterData) {
    renderDatacenterList(datacenterData);
    return;
  }

  var loading = document.getElementById('dc-list-loading');
  var content = document.getElementById('dc-list-content');

  loading.classList.remove('hidden');
  content.classList.add('hidden');

  fetch('/api/datacenters')
    .then(function (res) {
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    })
    .then(function (data) {
      datacenterData = data;
      renderDatacenterList(data);
    })
    .catch(function () {
      loading.textContent = 'Failed to load datacenter locations.';
    });
}

function renderDatacenterList(data) {
  var loading = document.getElementById('dc-list-loading');
  var content = document.getElementById('dc-list-content');
  var summary = document.getElementById('dc-list-summary');
  var grid = document.getElementById('dc-list-grid');
  var title = document.getElementById('dc-overlay-title');

  var locs = data.locations || [];

  title.textContent = 'Cloudflare Datacenters (' + locs.length + ')';
  summary.textContent = locs.length + ' datacenter locations across ' + countUniqueCountries(locs) + ' countries. Last updated: ' + formatDate(data.lastUpdated);

  // Group by region, preserving order of first appearance
  var regionOrder = [];
  var regionMap = {};
  for (var i = 0; i < locs.length; i++) {
    var region = locs[i].region || 'Other';
    if (!regionMap[region]) {
      regionMap[region] = [];
      regionOrder.push(region);
    }
    regionMap[region].push(locs[i]);
  }

  // Sort cities within each region alphabetically
  for (var r = 0; r < regionOrder.length; r++) {
    regionMap[regionOrder[r]].sort(function (a, b) {
      return a.city.localeCompare(b.city);
    });
  }

  grid.innerHTML = '';
  for (var r = 0; r < regionOrder.length; r++) {
    var regionName = regionOrder[r];
    var regionLocs = regionMap[regionName];

    // Region heading
    var heading = document.createElement('div');
    heading.className = 'dc-region-heading';
    heading.textContent = regionName + ' (' + regionLocs.length + ')';
    grid.appendChild(heading);

    // Cities grid for this region
    var regionGrid = document.createElement('div');
    regionGrid.className = 'dc-region-grid';
    for (var j = 0; j < regionLocs.length; j++) {
      var item = document.createElement('div');
      item.className = 'dc-list-item';
      item.innerHTML = regionLocs[j].city + ' <span class="dc-country">' + regionLocs[j].country + '</span>';
      regionGrid.appendChild(item);
    }
    grid.appendChild(regionGrid);
  }

  loading.classList.add('hidden');
  content.classList.remove('hidden');
}

// ============================================================
// Manual sync
// ============================================================

document.getElementById('btn-sync').addEventListener('click', async function () {
  var btn = document.getElementById('btn-sync');
  var originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = '';

  try {
    var response = await fetch('/api/sync', { method: 'POST' });

    if (!response.ok) {
      var errData = await response.json().catch(function () { return {}; });
      var detail = errData.error || 'Server returned status ' + response.status;
      showBanner('Sync failed: ' + detail, 'error');
      btn.disabled = false;
      btn.textContent = originalText;
      return;
    }

    var data = await response.json();

    // Update cached data
    datacenterData = data;

    // Re-render datacenter markers on the map
    datacenterLayer.clearLayers();
    var locs = data.locations || [];
    for (var i = 0; i < locs.length; i++) {
      createDatacenterMarker(locs[i].lat, locs[i].lon, locs[i].city).addTo(datacenterLayer);
    }
    prospectLayer.bringToFront();

    // Update the header button count
    document.getElementById('btn-datacenters').textContent = locs.length + ' Datacenters';

    // Re-render the overlay list
    renderDatacenterList(data);

    btn.disabled = false;
    btn.textContent = originalText;

    showBanner('Sync complete — ' + locs.length + ' datacenter locations loaded.', 'success');
  } catch (err) {
    console.error('Sync failed:', err);
    showBanner('Sync failed: ' + (err.message || 'Network error or server timeout') + '.', 'error');
    btn.disabled = false;
    btn.textContent = originalText;
  }
});

function countUniqueCountries(locations) {
  var countries = {};
  for (var i = 0; i < locations.length; i++) {
    countries[locations[i].country] = true;
  }
  return Object.keys(countries).length;
}

function formatDate(isoString) {
  if (!isoString) return 'Unknown';
  try {
    var d = new Date(isoString);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) +
      ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return isoString;
  }
}

// ============================================================
// CSV template download
// ============================================================

document.getElementById('btn-download-template').addEventListener('click', function () {
  window.location.href = '/api/template';
});

// ============================================================
// CSV upload and geocoding
// ============================================================

const EXPECTED_HEADERS = ['city', 'state', 'country', 'lat', 'lon'];

document.getElementById('csv-upload').addEventListener('change', function (event) {
  const file = event.target.files[0];
  if (!file) return;

  closeBanner();

  Papa.parse(file, {
    header: true,
    skipEmptyLines: 'greedy',
    complete: function (results) {
      handleCsvParseResult(results);
    },
    error: function (err) {
      showBanner('Failed to parse CSV file: ' + err.message, 'error');
    },
  });

  // Reset file input so the same file can be re-uploaded
  event.target.value = '';
});

async function handleCsvParseResult(results) {
  // Validate headers
  if (!results.meta || !results.meta.fields) {
    showBanner('Invalid CSV format. Please use the provided template.', 'error');
    return;
  }

  const headers = results.meta.fields.map(function (h) {
    return h.trim().toLowerCase();
  });

  const hasAllHeaders = EXPECTED_HEADERS.every(function (h) {
    return headers.indexOf(h) !== -1;
  });

  if (!hasAllHeaders) {
    showBanner(
      'Invalid CSV format. Expected headers: ' + EXPECTED_HEADERS.join(', ') +
      '. Please use the provided template.',
      'error'
    );
    return;
  }

  // Filter out comment lines and empty rows
  var rows = [];
  for (var i = 0; i < results.data.length; i++) {
    var row = results.data[i];
    // Skip rows where the first field starts with # (comment)
    var firstValue = row[results.meta.fields[0]] || '';
    if (firstValue.trim().startsWith('#')) continue;

    // Check if row has any non-empty values
    var hasData = false;
    for (var j = 0; j < EXPECTED_HEADERS.length; j++) {
      var key = results.meta.fields[headers.indexOf(EXPECTED_HEADERS[j])];
      if (row[key] && row[key].trim()) {
        hasData = true;
        break;
      }
    }

    if (hasData) {
      rows.push({
        city: (row[results.meta.fields[headers.indexOf('city')]] || '').trim(),
        state: (row[results.meta.fields[headers.indexOf('state')]] || '').trim(),
        country: (row[results.meta.fields[headers.indexOf('country')]] || '').trim(),
        lat: parseCoord(row[results.meta.fields[headers.indexOf('lat')]]),
        lon: parseCoord(row[results.meta.fields[headers.indexOf('lon')]]),
        rowNumber: i + 2, // +2: 1-indexed + header row
      });
    }
  }

  if (rows.length === 0) {
    showBanner('No valid data rows found in the CSV file.', 'error');
    return;
  }

  // Send to geocoding API
  showProgress('Geocoding ' + rows.length + ' location(s)...');

  try {
    var response = await fetch('/api/geocode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows: rows }),
    });

    hideProgress();

    if (!response.ok) {
      var errData = await response.json().catch(function () { return {}; });
      var detail = errData.error || 'Server returned status ' + response.status;
      showBanner('Geocoding failed: ' + detail, 'error');
      return;
    }

    var data = await response.json();

    // Clear existing prospect markers
    prospectLayer.clearLayers();

    // Add successful markers
    if (data.results && data.results.length > 0) {
      for (var k = 0; k < data.results.length; k++) {
        var r = data.results[k];
        createProspectMarker(r.lat, r.lon, r.label).addTo(prospectLayer);
      }
    }

    // Show error banner if there were failures
    if (data.errors && data.errors.length > 0) {
      var errorMessages = data.errors.map(function (e) {
        return 'Row ' + e.rowNumber + ': ' + e.message;
      });

      var successCount = data.results ? data.results.length : 0;
      var bannerHtml =
        '<strong>' + successCount + ' location(s) mapped, ' +
        data.errors.length + ' failed:</strong><br>' +
        errorMessages.join('<br>');

      showBanner(bannerHtml, data.results && data.results.length > 0 ? 'warning' : 'error');
    } else {
      var count = data.results ? data.results.length : 0;
      showBanner(count + ' prospect location(s) mapped successfully.', 'success');
    }

    // Fit bounds to show all markers if we have prospect markers
    if (data.results && data.results.length > 0) {
      var bounds = prospectLayer.getBounds();
      if (bounds.isValid()) {
        // Extend with datacenter bounds too
        var dcBounds = datacenterLayer.getBounds();
        if (dcBounds.isValid()) {
          bounds.extend(dcBounds);
        }
        map.fitBounds(bounds, { padding: [30, 30] });
      }
    }
  } catch (err) {
    hideProgress();
    console.error('Geocoding request failed:', err);
    showBanner('Geocoding request failed: ' + (err.message || 'Network error or server timeout') + '. Please try again.', 'error');
  }
}

/**
 * Parse a coordinate value from CSV. Returns a number or null.
 */
function parseCoord(value) {
  if (value === undefined || value === null || value === '') return null;
  var trimmed = String(value).trim();
  if (trimmed === '') return null;
  var num = parseFloat(trimmed);
  return isNaN(num) ? null : num;
}

// ============================================================
// PNG download
// ============================================================

/**
 * Wait for all visible map tiles to finish loading.
 * Returns a promise that resolves when tiles are loaded or after a timeout.
 */
function waitForTiles(timeoutMs) {
  return new Promise(function (resolve) {
    var tileLayer = null;
    map.eachLayer(function (layer) {
      if (layer instanceof L.TileLayer) tileLayer = layer;
    });

    if (!tileLayer || !tileLayer.isLoading()) {
      // Tiles already loaded — small buffer for rendering
      setTimeout(resolve, 300);
      return;
    }

    var resolved = false;
    function done() {
      if (resolved) return;
      resolved = true;
      // Extra buffer after tiles load for canvas rendering
      setTimeout(resolve, 300);
    }

    tileLayer.once('load', done);
    setTimeout(done, timeoutMs || 3000);
  });
}

async function captureMap(fullWorld) {
  var originalCenter, originalZoom;

  if (fullWorld) {
    // Save current state
    originalCenter = map.getCenter();
    originalZoom = map.getZoom();

    // Set to full world view
    map.setView([20, 0], 2, { animate: false });
  }

  // Wait for tiles (and canvas renderer) to be ready
  await waitForTiles(3000);

  // Hide Leaflet controls (zoom +/-, attribution) before capture
  var zoomControl = document.querySelector('.leaflet-control-zoom');
  var attrControl = document.querySelector('.leaflet-control-attribution');
  if (zoomControl) zoomControl.style.display = 'none';
  if (attrControl) attrControl.style.display = 'none';

  try {
    var mapEl = document.getElementById('map');
    var canvas = await html2canvas(mapEl, {
      useCORS: true,
      allowTaint: true,
      logging: false,
      scale: 2, // Higher resolution
    });

    // Trigger download
    var link = document.createElement('a');
    link.download = fullWorld ? 'cloudflare-map-full.png' : 'cloudflare-map-viewport.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  } catch (err) {
    console.error('Map capture failed:', err);
    showBanner('Failed to capture map image. Please try again.', 'error');
  }

  // Restore Leaflet controls
  if (zoomControl) zoomControl.style.display = '';
  if (attrControl) attrControl.style.display = '';

  if (fullWorld && originalCenter && originalZoom !== undefined) {
    // Restore original view
    map.setView(originalCenter, originalZoom, { animate: false });
  }
}

// Check if html2canvas is available
if (typeof html2canvas === 'undefined') {
  // Hide download buttons if html2canvas failed to load
  document.getElementById('btn-download-full').style.display = 'none';
  document.getElementById('btn-download-viewport').style.display = 'none';
  console.warn('html2canvas not available — download buttons hidden');
} else {
  document.getElementById('btn-download-full').addEventListener('click', function () {
    captureMap(true);
  });

  document.getElementById('btn-download-viewport').addEventListener('click', function () {
    captureMap(false);
  });
}
