/**
 * Componente cartográfico reutilizable en MapLibre GL JS
 * Observatorio Socioecológico de Chile
 *
 * - Mapa base sobrio: OpenFreeMap estilo Positron (sin clave API, atribución visible)
 * - Relieve con sombreado y vista 3D opcional: AWS Terrain Tiles (codificación terrarium)
 * - Carga desde /data/comunas.geojson y /data/indicadores.json unidos por código `cut` (5 dígitos)
 * - Paletas secuenciales aptas para daltonismo, distinción visual clara entre 0 y "Sin dato"
 * - Buscador de comunas, control de capas, zoom a la región, escala y leyenda con unidades
 */

import * as maplibregl from '/vendor/maplibre-gl/maplibre-gl.mjs';
import {
  NO_DATA_COLOR,
  NO_DATA_STROKE,
  PALETTES,
  MACROZONA_LABELS,
  MACROZONA_INACTIVE_COLOR,
  normalizeCut,
  formatMetricValue,
  buildLegendItems,
  joinComunasWithIndicadores,
  joinComunasMacrozonas,
  computeRegionBounds,
  computeMacrozonaBounds,
  searchComunas,
} from '/lib/map-core.mjs';

// Configurar worker local servido desde Express (/vendor/maplibre-gl)
if (typeof maplibregl.setWorkerUrl === 'function') {
  maplibregl.setWorkerUrl('/vendor/maplibre-gl/maplibre-gl-worker.mjs');
}

export const OPENFREEMAP_POSITRON_STYLE = 'https://tiles.openfreemap.org/styles/positron';
export const AWS_TERRAIN_TILES_URL =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

export const CHILE_CONTINENTAL_BOUNDS = [
  [-75.8, -56.0],
  [-66.4, -17.5],
];

let sharedDataPromise = null;

/**
 * Carga y cachea /data/comunas.geojson y /data/indicadores.json en paralelo.
 */
export async function loadObservatorioData(options = {}) {
  const geojsonUrl = options.geojsonUrl || '/data/comunas.geojson';
  const indicadoresUrl = options.indicadoresUrl || '/data/indicadores.json';

  if (sharedDataPromise && !options.forceReload) {
    return sharedDataPromise;
  }

  sharedDataPromise = Promise.all([
    fetch(geojsonUrl).then((r) => {
      if (!r.ok) throw new Error(`No se pudo cargar ${geojsonUrl} (${r.status})`);
      return r.json();
    }),
    fetch(indicadoresUrl).then((r) => {
      if (!r.ok) throw new Error(`No se pudo cargar ${indicadoresUrl} (${r.status})`);
      return r.json();
    }),
  ])
    .then(([geojson, indicadores]) => ({ geojson, indicadores }))
    .catch((err) => {
      sharedDataPromise = null;
      throw err;
    });

  return sharedDataPromise;
}

/**
 * Crea un patrón diagonal limpio para "Sin dato" en un canvas 12x12,
 * visualmente inconfundible respecto al valor cero en cualquier paleta.
 */
function createNoDataHatchImage() {
  const size = 12;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = NO_DATA_COLOR;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(90, 84, 74, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2, size + 2);
  ctx.lineTo(size + 2, -2);
  ctx.moveTo(-2, 2);
  ctx.lineTo(2, -2);
  ctx.moveTo(size - 2, size + 2);
  ctx.lineTo(size + 2, size - 2);
  ctx.stroke();

  const imgData = ctx.getImageData(0, 0, size, size);
  return { width: size, height: size, data: new Uint8Array(imgData.data.buffer) };
}

/**
 * Encuentra la primera capa de etiquetas en OpenFreeMap Positron para insertar
 * la coropleta debajo de los nombres de ciudades, mares y caminos (etiquetas legibles).
 */
function findFirstLabelLayerId(map) {
  const style = map.getStyle();
  if (!style || !Array.isArray(style.layers)) return undefined;
  const preferred = style.layers.find(
    (l) =>
      l.type === 'symbol' &&
      (l.id.includes('label') || l.id.includes('place') || l.id.includes('water_name'))
  );
  if (preferred) return preferred.id;
  const anySymbol = style.layers.find((l) => l.type === 'symbol');
  return anySymbol ? anySymbol.id : undefined;
}

/**
 * Escapa texto para inserción segura en HTML.
 */
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Crea una instancia reutilizable del mapa cartográfico del observatorio en MapLibre GL JS.
 *
 * @param {HTMLElement} container Contenedor donde montar el mapa.
 * @param {Object} options Configuración:
 *   - dataset: clave de conjunto en indicadores.json (ej. 'agua', 'pobreza')
 *   - metric: { key, label, unit, description, breaks, palette, decimals }
 *   - initialCut: código CUT de 5 dígitos a seleccionar inicialmente (opcional)
 *   - initialFit: 'comuna' | 'chile' (default 'comuna')
 *   - showSearch: boolean (default true)
 *   - showRegionZoom: boolean (default true)
 *   - showLayerControl: boolean (default true)
 *   - showLegend: boolean (default true)
 *   - showInsularJumps: boolean (default true)
 *   - attributionExtra: texto de atribución específica de la capa de datos
 *   - onSelect: (cut, record, meta) => void
 *   - onReady: ({ stats, regions, indicadores }) => void
 */
export async function createObservatorioMap(container, options = {}) {
  if (!container) {
    throw new Error('Se requiere un contenedor DOM para inicializar el mapa MapLibre.');
  }

  const opts = {
    mode: 'choropleth', // 'choropleth' | 'macrozonas'
    compact: false,
    dataset: 'agua',
    metric: {
      key: 'pct_red',
      label: 'Red pública',
      unit: '%',
      description: '% de viviendas con P6 informado',
      breaks: [0, 50, 75, 85, 95, 100],
      palette: PALETTES.aguaRed,
      decimals: 1,
    },
    selectedZone: null,
    activeZones: null,
    highlightColor: '#1D5B79',
    legendTitle: 'Macrozonas de Chile',
    legendSubtitle: '345 comunas · Censo 2024',
    legendActiveLabel: 'Macrozona destacada',
    legendInactiveLabel: 'Otras macrozonas',
    initialCut: null,
    initialFit: 'comuna',
    showSearch: true,
    showRegionZoom: true,
    showLayerControl: true,
    showLegend: true,
    showInsularJumps: true,
    attributionExtra: 'Límites: MINVU DPA · Datos: INE Censo 2024',
    ...options,
  };

  // Estado interno del componente
  let currentDataset = opts.dataset;
  let currentMetric = { ...opts.metric };
  let macroState = {
    selectedZone: opts.selectedZone || null,
    activeZones: Array.isArray(opts.activeZones) ? [...opts.activeZones] : null,
    highlightColor: opts.highlightColor || '#1D5B79',
    legendTitle: opts.legendTitle || 'Macrozonas de Chile',
    legendSubtitle: opts.legendSubtitle || '345 comunas · Censo 2024',
    legendActiveLabel: opts.legendActiveLabel || 'Macrozona destacada',
    legendInactiveLabel: opts.legendInactiveLabel || 'Otras macrozonas',
  };
  let selectedCut = normalizeCut(opts.initialCut);
  let hoveredFeatureId = null;
  let joined = null;
  let regionsList = [];
  let macrozonaBounds = {};
  let rawGeojson = null;
  let rawIndicadores = null;
  let map = null;
  let destroyed = false;
  let resizeObserver = null;

  const layerState = {
    choropleth: true,
    borders: true,
    hillshade: true,
    terrain3d: false,
    comunaLabels: true,
  };

  // Construir estructura DOM limpia del componente
  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'obs-ml-root' + (opts.compact ? ' is-compact' : '');
  root.dataset.testid = 'obs-maplibre-root';
  root.dataset.mode = opts.mode;
  root.innerHTML = `
    <div class="obs-ml-canvas" data-testid="obs-maplibre-canvas"></div>

    <div class="obs-ml-topbar">
      ${
        opts.showSearch
          ? `
        <div class="obs-ml-search-wrap">
          <div class="obs-ml-search-box">
            <span class="obs-ml-search-icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="11" cy="11" r="7"></circle>
                <path d="m20 20-3.5-3.5"></path>
              </svg>
            </span>
            <input
              type="search"
              class="obs-ml-search-input"
              placeholder="Buscar comuna o CUT…"
              aria-label="Buscar comuna en el mapa"
              autocomplete="off"
              role="combobox"
              aria-expanded="false"
              aria-autocomplete="list"
            />
            <button type="button" class="obs-ml-search-clear" aria-label="Limpiar búsqueda" hidden>×</button>
          </div>
          <ul class="obs-ml-search-results" role="listbox" aria-label="Resultados de comunas" hidden></ul>
        </div>`
          : ''
      }

      ${
        opts.showRegionZoom
          ? `
        <select class="obs-ml-region-select" aria-label="Zoom a la región">
          <option value="">Zoom a región…</option>
        </select>`
          : ''
      }

      ${
        opts.showInsularJumps
          ? `
        <div class="obs-ml-jumps" aria-label="Vistas territoriales rápidas">
          <button type="button" class="obs-ml-jump-btn" data-jump="chile">Chile continental</button>
          <button type="button" class="obs-ml-jump-btn" data-jump="rapa">Rapa Nui</button>
          <button type="button" class="obs-ml-jump-btn" data-jump="jf">Juan Fernández</button>
        </div>`
          : ''
      }
    </div>

    <div class="obs-ml-rail" aria-label="Controles del mapa">
      <div class="obs-ml-ctrl-group">
        ${
          opts.showLayerControl
            ? `
          <button type="button" class="obs-ml-icon-btn" data-action="toggle-3d" aria-pressed="false" aria-label="Activar vista 3D con relieve" title="Vista 3D (AWS Terrain)">3D</button>
          <button type="button" class="obs-ml-icon-btn" data-action="toggle-layers" aria-expanded="false" aria-label="Control de capas" title="Control de capas">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
              <polyline points="2 12 12 17 22 12"></polyline>
              <polyline points="2 17 12 22 22 17"></polyline>
            </svg>
          </button>`
            : ''
        }
        <button type="button" class="obs-ml-icon-btn" data-action="zoom-in" aria-label="Acercar" title="Acercar">+</button>
        <button type="button" class="obs-ml-icon-btn" data-action="zoom-out" aria-label="Alejar" title="Alejar">−</button>
        <button type="button" class="obs-ml-icon-btn" data-action="focus-selected" aria-label="Centrar comuna seleccionada" title="Centrar comuna seleccionada">◎</button>
        <button type="button" class="obs-ml-icon-btn" data-action="reset-chile" aria-label="Vista completa de Chile continental" title="Vista nacional">⌂</button>
      </div>

      ${
        opts.showLayerControl
          ? `
        <div class="obs-ml-layers-panel" role="dialog" aria-label="Control de capas cartográficas" hidden>
          <div class="obs-ml-layers-head">
            <strong>Capas del mapa</strong>
            <button type="button" class="obs-ml-layers-close" aria-label="Cerrar control de capas">×</button>
          </div>
          <div class="obs-ml-layer-list">
            <label class="obs-ml-layer-row">
              <input type="checkbox" data-layer="choropleth" checked />
              <span>${opts.mode === 'macrozonas' ? 'Macrozonas destacadas' : 'Indicador comunal'}</span>
            </label>
            <label class="obs-ml-layer-row">
              <input type="checkbox" data-layer="borders" checked />
              <span>Bordes comunales</span>
            </label>
            <label class="obs-ml-layer-row">
              <input type="checkbox" data-layer="hillshade" checked />
              <span>Relieve sombreado</span>
            </label>
            <label class="obs-ml-layer-row">
              <input type="checkbox" data-layer="terrain3d" />
              <span>Vista 3D (terreno)</span>
            </label>
            <label class="obs-ml-layer-row">
              <input type="checkbox" data-layer="comunaLabels" checked />
              <span>Etiquetas comunales</span>
            </label>
          </div>
          <p class="obs-ml-layer-note">Base: OpenFreeMap Positron · Relieve: AWS Terrain Tiles (terrarium)</p>
        </div>`
          : ''
      }
    </div>

    ${
      opts.showLegend
        ? `
      <div class="obs-ml-legend" aria-label="Leyenda del mapa">
        <div class="obs-ml-legend-head">
          <div>
            <div class="obs-ml-legend-title"></div>
            <div class="obs-ml-legend-unit"></div>
          </div>
          <button type="button" class="obs-ml-legend-toggle" aria-expanded="true">Ocultar</button>
        </div>
        <div class="obs-ml-legend-body">
          <div class="obs-ml-legend-scale-row">
            <div class="obs-ml-legend-bins"></div>
            <div class="obs-ml-legend-nodata" title="Comuna sin registro disponible">
              <span class="obs-ml-legend-nodata-swatch" aria-hidden="true"></span>
              <span class="obs-ml-legend-label">Sin dato</span>
            </div>
          </div>
          <div class="obs-ml-legend-meta">
            <span>0 % = valor cero · Trama = Sin dato</span>
            <span class="obs-ml-legend-cov"></span>
          </div>
        </div>
      </div>`
        : ''
    }

    <div class="obs-ml-tooltip" hidden></div>

    <div class="obs-ml-status" role="status" aria-live="polite">
      <div class="obs-ml-status-card">
        <h3>Cargando cartografía comunal</h3>
        <p class="obs-ml-status-msg">Preparando comunas simplificadas y mapa base OpenFreeMap Positron…</p>
        <button type="button" class="btn btn-rust obs-ml-retry" hidden>Reintentar</button>
      </div>
    </div>
  `;
  container.appendChild(root);

  const canvasHost = root.querySelector('.obs-ml-canvas');
  const statusBox = root.querySelector('.obs-ml-status');
  const statusMsg = root.querySelector('.obs-ml-status-msg');
  const retryBtn = root.querySelector('.obs-ml-retry');
  const tooltipEl = root.querySelector('.obs-ml-tooltip');
  const regionSelect = root.querySelector('.obs-ml-region-select');
  const searchInput = root.querySelector('.obs-ml-search-input');
  const searchClear = root.querySelector('.obs-ml-search-clear');
  const searchResults = root.querySelector('.obs-ml-search-results');
  const layersPanel = root.querySelector('.obs-ml-layers-panel');
  const layersToggleBtn = root.querySelector('[data-action="toggle-layers"]');
  const terrain3dBtn = root.querySelector('[data-action="toggle-3d"]');
  const legendEl = root.querySelector('.obs-ml-legend');
  const legendToggleBtn = root.querySelector('.obs-ml-legend-toggle');

  const isCompactViewport = () => root.clientWidth > 0 && root.clientWidth < 660;
  let userToggledLegend = false;

  function syncLegendCollapseState(collapsed) {
    if (!legendEl) return;
    legendEl.classList.toggle('is-collapsed', collapsed);
    root.classList.toggle('has-open-legend', !collapsed);
    if (legendToggleBtn) {
      legendToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      legendToggleBtn.textContent = collapsed ? 'Leyenda' : 'Ocultar';
    }
  }

  function syncNarrowClass() {
    const narrow = isCompactViewport();
    root.classList.toggle('is-narrow', narrow);
    if (legendEl && !userToggledLegend) {
      syncLegendCollapseState(narrow);
    }
  }

  syncNarrowClass();
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      syncNarrowClass();
      if (map) map.resize();
    });
    resizeObserver.observe(root);
  }

  function computeJoinedData() {
    if (!rawGeojson || !rawIndicadores) return null;
    if (opts.mode === 'macrozonas') {
      return joinComunasMacrozonas(rawGeojson, rawIndicadores, {
        selectedZone: macroState.selectedZone,
        activeZones: macroState.activeZones,
        highlightColor: macroState.highlightColor,
      });
    }
    return joinComunasWithIndicadores(rawGeojson, rawIndicadores, {
      dataset: currentDataset,
      key: currentMetric.key,
      breaks: currentMetric.breaks,
      palette: currentMetric.palette,
    });
  }

  function renderLegend() {
    if (!legendEl || !joined) return;
    const titleEl = legendEl.querySelector('.obs-ml-legend-title');
    const unitEl = legendEl.querySelector('.obs-ml-legend-unit');
    const scaleRowEl = legendEl.querySelector('.obs-ml-legend-scale-row');
    const metaEl = legendEl.querySelector('.obs-ml-legend-meta');

    if (opts.mode === 'macrozonas') {
      const activeText =
        macroState.legendActiveLabel ||
        (macroState.selectedZone && MACROZONA_LABELS[macroState.selectedZone]) ||
        'Macrozonas destacadas';
      titleEl.textContent = macroState.legendTitle || 'Macrozonas de Chile';
      unitEl.textContent = macroState.legendSubtitle || '345 comunas · Censo 2024';

      scaleRowEl.innerHTML = `
        <div class="obs-ml-legend-cat-list">
          <span class="obs-ml-legend-cat-item">
            <span class="obs-ml-legend-cat-swatch" style="background:${escapeHtml(macroState.highlightColor)}"></span>
            <span>${escapeHtml(activeText)}</span>
          </span>
          <span class="obs-ml-legend-cat-item">
            <span class="obs-ml-legend-cat-swatch" style="background:${MACROZONA_INACTIVE_COLOR}"></span>
            <span>${escapeHtml(macroState.legendInactiveLabel || 'Otras macrozonas')}</span>
          </span>
        </div>
      `;
      metaEl.innerHTML = `
        <span>Clic en comuna: ficha censal</span>
        <span class="obs-ml-legend-cov">${joined.stats.highlightedCount} destacadas · ${joined.stats.totalGeometries} comunas</span>
      `;
      return;
    }

    const items = buildLegendItems(
      currentMetric.breaks,
      currentMetric.palette,
      currentMetric.unit || '%',
      currentMetric.legendDecimals ?? 0
    );

    titleEl.textContent = currentMetric.label;
    unitEl.textContent = currentMetric.description
      ? `${currentMetric.unit || '%'} · ${currentMetric.description}`
      : `Unidad: ${currentMetric.unit || '%'}`;

    scaleRowEl.innerHTML = `
      <div class="obs-ml-legend-bins">
        ${items
          .map(
            (item) => `
          <div class="obs-ml-legend-bin">
            <span class="obs-ml-legend-swatch" style="background:${item.color}"></span>
            <span class="obs-ml-legend-label">${escapeHtml(item.label)}</span>
          </div>`
          )
          .join('')}
      </div>
      <div class="obs-ml-legend-nodata" title="Comuna sin registro disponible">
        <span class="obs-ml-legend-nodata-swatch" aria-hidden="true"></span>
        <span class="obs-ml-legend-label">Sin dato</span>
      </div>
    `;

    const covText =
      joined.stats.noDataCount > 0
        ? `${joined.stats.withDataCount} con dato · ${joined.stats.noDataCount} Sin dato`
        : `${joined.stats.totalGeometries} comunas en mapa`;

    metaEl.innerHTML = `
      <span>0 ${escapeHtml(currentMetric.unit || '%')} = valor cero · Trama = Sin dato</span>
      <span class="obs-ml-legend-cov">${escapeHtml(covText)}</span>
    `;
  }

  function populateRegions() {
    if (!regionSelect || !rawGeojson) return;
    regionsList = computeRegionBounds(rawGeojson.features);
    regionSelect.innerHTML =
      '<option value="">Zoom a región…</option>' +
      regionsList
        .map(
          (reg) =>
            `<option value="${escapeHtml(reg.region_cut)}">${escapeHtml(reg.region)}</option>`
        )
        .join('');
  }

  function applyLayerVisibility() {
    if (!map || !map.isStyleLoaded()) return;

    const setVis = (id, visible) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
      }
    };

    setVis('comunas-fill', layerState.choropleth);
    setVis('comunas-nodata-hatch', layerState.choropleth);
    setVis('comunas-borders', layerState.borders);
    setVis('relieve-hillshade', layerState.hillshade);
    setVis('comunas-labels', layerState.comunaLabels);

    // Sincronizar checkboxes del panel y botón rápido 3D
    root.querySelectorAll('[data-layer]').forEach((input) => {
      const key = input.dataset.layer;
      if (key in layerState) input.checked = Boolean(layerState[key]);
    });
    if (terrain3dBtn) {
      terrain3dBtn.setAttribute('aria-pressed', layerState.terrain3d ? 'true' : 'false');
    }
  }

  function setTerrain3D(enabled, { animate = true } = {}) {
    layerState.terrain3d = Boolean(enabled);
    if (!map || !map.isStyleLoaded()) return;

    if (layerState.terrain3d) {
      if (map.getSource('aws-terrain-3d')) {
        map.setTerrain({ source: 'aws-terrain-3d', exaggeration: 1.45 });
      }
      if (animate) {
        map.easeTo({ pitch: 52, bearing: -14, duration: 650 });
      } else {
        map.setPitch(52);
        map.setBearing(-14);
      }
    } else {
      map.setTerrain(null);
      if (animate) {
        map.easeTo({ pitch: 0, bearing: 0, duration: 500 });
      } else {
        map.setPitch(0);
        map.setBearing(0);
      }
    }
    applyLayerVisibility();
  }

  function updateSelectedFilter() {
    if (!map || !map.isStyleLoaded()) return;
    const filter = selectedCut ? ['==', ['get', 'cut'], selectedCut] : ['==', ['get', 'cut'], ''];
    if (map.getLayer('comunas-selected-halo')) {
      map.setFilter('comunas-selected-halo', filter);
    }
    if (map.getLayer('comunas-selected-outline')) {
      map.setFilter('comunas-selected-outline', filter);
    }
  }

  function buildComunaCentroidCollection(fc) {
    return {
      type: 'FeatureCollection',
      features: fc.features
        .filter((f) => Array.isArray(f.properties.center))
        .map((f) => ({
          type: 'Feature',
          properties: {
            cut: f.properties.cut,
            comuna: f.properties.comuna,
          },
          geometry: {
            type: 'Point',
            coordinates: f.properties.center,
          },
        })),
    };
  }

  function fitComuna(cut, { animate = true } = {}) {
    if (!map || !joined) return false;
    const norm = normalizeCut(cut);
    const entry = norm ? joined.byCut.get(norm) : null;
    if (!entry || !entry.bbox) return false;

    const [minX, minY, maxX, maxY] = entry.bbox;
    const pad = isCompactViewport()
      ? { top: 96, right: 56, bottom: 96, left: 24 }
      : { top: 82, right: 82, bottom: 118, left: 60 };

    map.fitBounds(
      [
        [minX, minY],
        [maxX, maxY],
      ],
      {
        padding: pad,
        maxZoom: 11.2,
        duration: animate ? 650 : 0,
      }
    );
    return true;
  }

  function fitContinentalChile({ animate = true } = {}) {
    if (!map) return;
    if (regionSelect) regionSelect.value = '';
    const pad = isCompactViewport()
      ? { top: 92, right: 54, bottom: 86, left: 22 }
      : { top: 68, right: 72, bottom: 112, left: 48 };
    map.fitBounds(CHILE_CONTINENTAL_BOUNDS, {
      padding: pad,
      duration: animate ? 700 : 0,
    });
  }

  function fitRegion(regionCut, { animate = true } = {}) {
    if (!map || !regionCut) return false;
    const target = regionsList.find((r) => r.region_cut === regionCut);
    if (!target || !target.bbox) return false;
    const [minX, minY, maxX, maxY] = target.bbox;
    const pad = isCompactViewport()
      ? { top: 96, right: 56, bottom: 96, left: 24 }
      : { top: 76, right: 78, bottom: 118, left: 54 };
    map.fitBounds(
      [
        [minX, minY],
        [maxX, maxY],
      ],
      {
        padding: pad,
        maxZoom: 9.8,
        duration: animate ? 700 : 0,
      }
    );
    return true;
  }

  function fitMacrozona(zoneId, { animate = true } = {}) {
    if (!map || !zoneId) return false;
    const bounds = macrozonaBounds[zoneId];
    if (!bounds || !bounds.bbox) return false;
    const [minX, minY, maxX, maxY] = bounds.bbox;
    const pad = isCompactViewport()
      ? { top: 84, right: 50, bottom: 92, left: 22 }
      : { top: 68, right: 72, bottom: 108, left: 48 };
    map.fitBounds(
      [
        [minX, minY],
        [maxX, maxY],
      ],
      {
        padding: pad,
        maxZoom: 7.4,
        duration: animate ? 700 : 0,
      }
    );
    return true;
  }

  function fitMacrozonas(zoneIds, { animate = true } = {}) {
    if (!map || !Array.isArray(zoneIds) || zoneIds.length === 0) return false;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const id of zoneIds) {
      const b = macrozonaBounds[id];
      if (!b || !b.bbox) continue;
      if (b.bbox[0] < minX) minX = b.bbox[0];
      if (b.bbox[1] < minY) minY = b.bbox[1];
      if (b.bbox[2] > maxX) maxX = b.bbox[2];
      if (b.bbox[3] > maxY) maxY = b.bbox[3];
    }
    if (!Number.isFinite(minX)) return false;
    const pad = isCompactViewport()
      ? { top: 84, right: 50, bottom: 92, left: 22 }
      : { top: 68, right: 72, bottom: 108, left: 48 };
    map.fitBounds(
      [
        [minX, minY],
        [maxX, maxY],
      ],
      {
        padding: pad,
        maxZoom: 7.2,
        duration: animate ? 700 : 0,
      }
    );
    return true;
  }

  function selectComuna(cut, { focus = false, animate = true, silent = false, fromSearch = false } = {}) {
    const norm = normalizeCut(cut);
    selectedCut = norm;
    updateSelectedFilter();

    if (!fromSearch && searchInput && searchInput.value.trim()) {
      const rec = norm && rawIndicadores ? rawIndicadores.comunas[norm] : null;
      if (!rec || rec.comuna !== searchInput.value.trim()) {
        searchInput.value = '';
        if (searchClear) searchClear.hidden = true;
      }
    }

    if (focus && norm) {
      fitComuna(norm, { animate });
    }

    if (!silent && typeof opts.onSelect === 'function' && norm && rawIndicadores) {
      const rec = rawIndicadores.comunas[norm] || null;
      const entry = joined ? joined.byCut.get(norm) : null;
      const macrozona =
        (entry && entry.feature && entry.feature.properties && entry.feature.properties.macrozona) ||
        (rec && rec.macrozona) ||
        null;
      opts.onSelect(norm, rec, { hasGeometry: Boolean(entry), macrozona });
    }
  }

  function refreshGeojsonSource() {
    if (!rawGeojson || !rawIndicadores) return;
    joined = computeJoinedData();
    if (map && map.getSource('comunas')) {
      map.getSource('comunas').setData(joined.featureCollection);
    }
    renderLegend();
  }

  function setMetric(nextMetric) {
    currentMetric = { ...currentMetric, ...nextMetric };
    refreshGeojsonSource();
  }

  function setDataset(dataset, nextMetric) {
    if (dataset) currentDataset = dataset;
    if (nextMetric) currentMetric = { ...currentMetric, ...nextMetric };
    refreshGeojsonSource();
  }

  function setMacrozonaState(nextState = {}) {
    macroState = { ...macroState, ...nextState };
    refreshGeojsonSource();
  }

  // Interacción del buscador de comunas
  function hideSearchResults() {
    if (!searchResults || !searchInput) return;
    searchResults.hidden = true;
    searchInput.setAttribute('aria-expanded', 'false');
  }

  function renderSearchMatches(query) {
    if (!searchResults || !searchInput || !rawIndicadores) return;
    const trimmed = String(query || '').trim();
    if (searchClear) searchClear.hidden = trimmed.length === 0;

    if (!trimmed) {
      hideSearchResults();
      return;
    }

    const matches = searchComunas(rawIndicadores.comunas, trimmed, 8);
    if (matches.length === 0) {
      searchResults.innerHTML = `<li class="obs-ml-search-empty">Sin coincidencias para "${escapeHtml(trimmed)}"</li>`;
    } else {
      searchResults.innerHTML = matches
        .map(
          (r) => `
          <li>
            <button type="button" class="obs-ml-search-item" role="option" data-cut="${escapeHtml(r.cut)}">
              <span><strong>${escapeHtml(r.comuna)}</strong> · ${escapeHtml(r.region)}</span>
              <small>CUT ${escapeHtml(r.cut)}</small>
            </button>
          </li>`
        )
        .join('');
    }
    searchResults.hidden = false;
    searchInput.setAttribute('aria-expanded', 'true');
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => renderSearchMatches(searchInput.value));
    searchInput.addEventListener('focus', () => {
      if (searchInput.value.trim()) renderSearchMatches(searchInput.value);
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        hideSearchResults();
        searchInput.blur();
      } else if (e.key === 'Enter' && searchResults && !searchResults.hidden) {
        const firstBtn = searchResults.querySelector('.obs-ml-search-item');
        if (firstBtn) {
          e.preventDefault();
          firstBtn.click();
        }
      }
    });
  }

  if (searchClear) {
    searchClear.addEventListener('click', () => {
      searchInput.value = '';
      searchClear.hidden = true;
      hideSearchResults();
      searchInput.focus();
    });
  }

  if (searchResults) {
    searchResults.addEventListener('click', (e) => {
      const btn = e.target.closest('.obs-ml-search-item');
      if (!btn) return;
      const cut = btn.dataset.cut;
      if (cut && rawIndicadores && rawIndicadores.comunas[cut]) {
        searchInput.value = rawIndicadores.comunas[cut].comuna;
        if (searchClear) searchClear.hidden = false;
        hideSearchResults();
        selectComuna(cut, { focus: true, animate: true, fromSearch: true });
      }
    });
  }

  const onDocClick = (e) => {
    if (searchResults && !searchResults.hidden && !e.target.closest('.obs-ml-search-wrap')) {
      hideSearchResults();
    }
    if (
      layersPanel &&
      !layersPanel.hidden &&
      !e.target.closest('.obs-ml-layers-panel') &&
      !e.target.closest('[data-action="toggle-layers"]')
    ) {
      layersPanel.hidden = true;
      if (layersToggleBtn) layersToggleBtn.setAttribute('aria-expanded', 'false');
    }
  };
  document.addEventListener('click', onDocClick);

  // Selector de zoom a la región
  if (regionSelect) {
    regionSelect.addEventListener('change', () => {
      const regCut = regionSelect.value;
      if (!regCut) {
        fitContinentalChile({ animate: true });
      } else {
        fitRegion(regCut, { animate: true });
      }
    });
  }

  // Saltos territoriales rápidos
  root.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.jump;
      if (target === 'chile') {
        fitContinentalChile({ animate: true });
      } else if (target === 'rapa') {
        selectComuna('05201', { focus: true, animate: true });
      } else if (target === 'jf') {
        selectComuna('05104', { focus: true, animate: true });
      }
    });
  });

  // Controles de cámara y panel de capas
  root.querySelector('[data-action="zoom-in"]')?.addEventListener('click', () => {
    if (map) map.zoomIn({ duration: 280 });
  });
  root.querySelector('[data-action="zoom-out"]')?.addEventListener('click', () => {
    if (map) map.zoomOut({ duration: 280 });
  });
  root.querySelector('[data-action="focus-selected"]')?.addEventListener('click', () => {
    if (selectedCut) fitComuna(selectedCut, { animate: true });
  });
  root.querySelector('[data-action="reset-chile"]')?.addEventListener('click', () => {
    fitContinentalChile({ animate: true });
  });

  if (terrain3dBtn) {
    terrain3dBtn.addEventListener('click', () => {
      setTerrain3D(!layerState.terrain3d, { animate: true });
    });
  }

  if (layersToggleBtn && layersPanel) {
    layersToggleBtn.addEventListener('click', () => {
      const willOpen = layersPanel.hidden;
      layersPanel.hidden = !willOpen;
      layersToggleBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
    layersPanel.querySelector('.obs-ml-layers-close')?.addEventListener('click', () => {
      layersPanel.hidden = true;
      layersToggleBtn.setAttribute('aria-expanded', 'false');
    });
    layersPanel.querySelectorAll('[data-layer]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const key = cb.dataset.layer;
        if (key === 'terrain3d') {
          setTerrain3D(cb.checked, { animate: true });
        } else {
          layerState[key] = cb.checked;
          applyLayerVisibility();
        }
      });
    });
  }

  if (legendToggleBtn && legendEl) {
    legendToggleBtn.addEventListener('click', () => {
      userToggledLegend = true;
      syncLegendCollapseState(!legendEl.classList.contains('is-collapsed'));
    });
  }

  // Inicialización principal de datos + MapLibre GL JS
  async function boot() {
    statusBox.hidden = false;
    retryBtn.hidden = true;
    statusMsg.textContent = 'Cargando /data/comunas.geojson y /data/indicadores.json…';

    try {
      const loaded = await loadObservatorioData({
        geojsonUrl: opts.geojsonUrl,
        indicadoresUrl: opts.indicadoresUrl,
      });
      if (destroyed) return;

      rawGeojson = loaded.geojson;
      rawIndicadores = loaded.indicadores;
      macrozonaBounds = computeMacrozonaBounds(rawGeojson.features);

      joined = computeJoinedData();

      populateRegions();
      renderLegend();

      statusMsg.textContent = 'Inicializando OpenFreeMap Positron y relieve AWS Terrain…';

      map = new maplibregl.Map({
        container: canvasHost,
        style: OPENFREEMAP_POSITRON_STYLE,
        center: [-71.5, -35.6],
        zoom: 4.2,
        minZoom: 2.8,
        maxZoom: 15,
        maxPitch: 65,
        attributionControl: false,
        cooperativeGestures: false,
      });

      // Escala métrica y atribución visible (sin ocultar créditos de OpenFreeMap ni AWS)
      map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-right');
      map.addControl(
        new maplibregl.AttributionControl({
          compact: false,
          customAttribution: [
            opts.attributionExtra,
            'Relieve: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">AWS Terrain Tiles</a>',
          ],
        }),
        'bottom-right'
      );

      await new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          reject(new Error('Tiempo de espera agotado al cargar el mapa base OpenFreeMap.'));
        }, 25000);

        map.once('load', () => {
          clearTimeout(timeoutId);
          resolve();
        });
        map.once('error', (ev) => {
          // Errores transitorios de algún tile individual no deben abortar si el estilo ya cargó
          if (!map.isStyleLoaded() && ev && ev.error) {
            clearTimeout(timeoutId);
            reject(ev.error);
          }
        });
      });

      if (destroyed) {
        map.remove();
        return;
      }

      // Registrar patrón diagonal "Sin dato"
      if (!map.hasImage('obs-nodata-hatch')) {
        map.addImage('obs-nodata-hatch', createNoDataHatchImage());
      }

      // Fuentes AWS Terrain Tiles (codificación terrarium): una para hillshade y otra para terreno 3D
      map.addSource('aws-terrain-hillshade', {
        type: 'raster-dem',
        tiles: [AWS_TERRAIN_TILES_URL],
        tileSize: 256,
        maxzoom: 14,
        encoding: 'terrarium',
      });
      map.addSource('aws-terrain-3d', {
        type: 'raster-dem',
        tiles: [AWS_TERRAIN_TILES_URL],
        tileSize: 256,
        maxzoom: 14,
        encoding: 'terrarium',
      });

      // Fuentes vectoriales comunales unidas por código CUT
      map.addSource('comunas', {
        type: 'geojson',
        data: joined.featureCollection,
        promoteId: 'cut',
      });
      map.addSource('comunas-centroids', {
        type: 'geojson',
        data: buildComunaCentroidCollection(joined.featureCollection),
      });

      const beforeLabelId = findFirstLabelLayerId(map);

      // 1. Coropleta comunal o capa de macrozonas (solo comunas con dato numérico válido, incluido 0)
      const fillOpacityExpr =
        opts.mode === 'macrozonas'
          ? [
              'case',
              ['boolean', ['feature-state', 'hover'], false],
              0.88,
              ['==', ['get', '__activeZone'], true],
              0.72,
              0.36,
            ]
          : ['case', ['boolean', ['feature-state', 'hover'], false], 0.92, 0.78];

      map.addLayer(
        {
          id: 'comunas-fill',
          type: 'fill',
          source: 'comunas',
          filter: ['==', ['get', '__hasData'], true],
          paint: {
            'fill-color': ['get', '__color'],
            'fill-opacity': fillOpacityExpr,
          },
        },
        beforeLabelId
      );

      // 2. Comunas "Sin dato" con trama diagonal neutra (inconfundible respecto al valor cero)
      map.addLayer(
        {
          id: 'comunas-nodata-hatch',
          type: 'fill',
          source: 'comunas',
          filter: ['==', ['get', '__hasData'], false],
          paint: {
            'fill-pattern': 'obs-nodata-hatch',
            'fill-opacity': 0.85,
          },
        },
        beforeLabelId
      );

      // 3. Relieve sombreado (hillshade) sutil sobre el territorio para leer cordillera y valles
      map.addLayer(
        {
          id: 'relieve-hillshade',
          type: 'hillshade',
          source: 'aws-terrain-hillshade',
          paint: {
            'hillshade-exaggeration': 0.36,
            'hillshade-illumination-direction': 315,
            'hillshade-shadow-color': '#2b3a4a',
            'hillshade-highlight-color': '#ffffff',
            'hillshade-accent-color': '#64748b',
          },
        },
        beforeLabelId
      );

      // 4. Bordes comunales finos y profesionales escalados por zoom
      map.addLayer(
        {
          id: 'comunas-borders',
          type: 'line',
          source: 'comunas',
          paint: {
            'line-color': [
              'case',
              ['==', ['get', '__hasData'], false],
              NO_DATA_STROKE,
              '#334155',
            ],
            'line-width': [
              'interpolate',
              ['linear'],
              ['zoom'],
              4,
              0.45,
              8,
              0.85,
              12,
              1.25,
            ],
            'line-opacity': [
              'interpolate',
              ['linear'],
              ['zoom'],
              4,
              0.38,
              8,
              0.55,
              12,
              0.7,
            ],
          },
        },
        beforeLabelId
      );

      // 5. Realce al pasar el puntero (hover)
      map.addLayer(
        {
          id: 'comunas-hover-outline',
          type: 'line',
          source: 'comunas',
          paint: {
            'line-color': '#156f82',
            'line-width': [
              'case',
              ['boolean', ['feature-state', 'hover'], false],
              2.0,
              0,
            ],
            'line-opacity': 0.95,
          },
        },
        beforeLabelId
      );

      // 6. Contorno nítido de comuna seleccionada (halo claro + trazo tinta oscura)
      map.addLayer(
        {
          id: 'comunas-selected-halo',
          type: 'line',
          source: 'comunas',
          filter: ['==', ['get', 'cut'], selectedCut || ''],
          paint: {
            'line-color': '#fffdf9',
            'line-width': 4.2,
            'line-opacity': 0.92,
          },
        },
        beforeLabelId
      );

      map.addLayer(
        {
          id: 'comunas-selected-outline',
          type: 'line',
          source: 'comunas',
          filter: ['==', ['get', 'cut'], selectedCut || ''],
          paint: {
            'line-color': '#0f172a',
            'line-width': 2.2,
            'line-opacity': 1,
          },
        },
        beforeLabelId
      );

      // 7. Etiquetas comunales legibles al acercar (por encima de bordes)
      map.addLayer({
        id: 'comunas-labels',
        type: 'symbol',
        source: 'comunas-centroids',
        minzoom: 7.4,
        layout: {
          'text-field': ['get', 'comuna'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 7.5, 10.5, 11, 13],
          'text-max-width': 9,
          'text-allow-overlap': false,
          'text-padding': 4,
        },
        paint: {
          'text-color': '#16263b',
          'text-halo-color': 'rgba(255, 253, 249, 0.92)',
          'text-halo-width': 1.6,
          'text-halo-blur': 0.4,
        },
      });

      // Interacción hover y click sobre ambas capas comunales (con dato y sin dato)
      const interactiveLayers = ['comunas-fill', 'comunas-nodata-hatch'];

      const clearHover = () => {
        if (hoveredFeatureId !== null && map) {
          map.setFeatureState({ source: 'comunas', id: hoveredFeatureId }, { hover: false });
          hoveredFeatureId = null;
        }
        map.getCanvas().style.cursor = '';
        tooltipEl.hidden = true;
      };

      const handleMove = (e) => {
        if (!e.features || !e.features.length) {
          clearHover();
          return;
        }
        const f = e.features[0];
        const cut = f.properties.cut;

        if (hoveredFeatureId !== null && hoveredFeatureId !== cut) {
          map.setFeatureState({ source: 'comunas', id: hoveredFeatureId }, { hover: false });
        }
        hoveredFeatureId = cut;
        map.setFeatureState({ source: 'comunas', id: cut }, { hover: true });
        map.getCanvas().style.cursor = 'pointer';

        if (opts.mode === 'macrozonas') {
          const zLabel =
            f.properties.macrozona_label ||
            MACROZONA_LABELS[f.properties.macrozona] ||
            'Chile';
          const redVal = f.properties.__pct_red;
          const hasRed = redVal !== null && redVal !== undefined && redVal !== '' && Number.isFinite(Number(redVal));
          const redText = hasRed
            ? formatMetricValue(Number(redVal), '%', 1) + (Number(redVal) === 0 ? ' (valor cero)' : '')
            : 'Sin dato';
          tooltipEl.innerHTML = `
            <strong>${escapeHtml(f.properties.comuna)}</strong>
            <span class="obs-ml-tooltip-region">${escapeHtml(f.properties.region)} · CUT ${escapeHtml(cut)}</span>
            <span class="obs-ml-tooltip-region">${escapeHtml(zLabel)}</span>
            <span class="obs-ml-tooltip-val${hasRed ? '' : ' is-nodata'}">Red pública: ${escapeHtml(redText)}</span>
          `;
        } else {
          const hasData = f.properties.__hasData === true || f.properties.__hasData === 'true';
          const valNum = hasData ? Number(f.properties.__value) : null;
          const valText = hasData
            ? formatMetricValue(valNum, currentMetric.unit || '%', currentMetric.decimals ?? 1) +
              (valNum === 0 ? ' (valor cero)' : '')
            : 'Sin dato';

          tooltipEl.innerHTML = `
            <strong>${escapeHtml(f.properties.comuna)}</strong>
            <span class="obs-ml-tooltip-region">${escapeHtml(f.properties.region)} · CUT ${escapeHtml(cut)}</span>
            <span class="obs-ml-tooltip-val${hasData ? '' : ' is-nodata'}">${escapeHtml(currentMetric.label)}: ${escapeHtml(valText)}</span>
          `;
        }

        const pt = e.point;
        const flipX = pt.x > root.clientWidth - 250;
        tooltipEl.style.left = `${flipX ? pt.x - 14 : pt.x + 14}px`;
        tooltipEl.style.top = `${Math.max(46, Math.min(root.clientHeight - 54, pt.y))}px`;
        tooltipEl.style.transform = flipX ? 'translate(-100%, -50%)' : 'translate(0, -50%)';
        tooltipEl.hidden = false;
      };

      const handleClick = (e) => {
        if (!e.features || !e.features.length) return;
        const cut = e.features[0].properties.cut;
        if (cut) {
          selectComuna(cut, { focus: false, animate: true });
        }
      };

      for (const layerId of interactiveLayers) {
        map.on('mousemove', layerId, handleMove);
        map.on('mouseleave', layerId, clearHover);
        map.on('click', layerId, handleClick);
      }

      applyLayerVisibility();
      updateSelectedFilter();

      // Encuadre inicial
      if (opts.initialFit === 'comuna' && selectedCut && joined.byCut.has(selectedCut)) {
        fitComuna(selectedCut, { animate: false });
      } else if (opts.initialFit === 'macrozona' && macroState.selectedZone) {
        fitMacrozona(macroState.selectedZone, { animate: false });
      } else if (
        opts.initialFit === 'macrozonas' &&
        Array.isArray(macroState.activeZones) &&
        macroState.activeZones.length > 0
      ) {
        fitMacrozonas(macroState.activeZones, { animate: false });
      } else {
        fitContinentalChile({ animate: false });
      }

      statusBox.hidden = true;

      if (typeof opts.onReady === 'function') {
        opts.onReady({
          stats: joined.stats,
          regions: regionsList,
          macrozonas: macrozonaBounds,
          indicadores: rawIndicadores,
          map,
        });
      }
    } catch (err) {
      statusMsg.textContent = `No se pudo cargar el mapa (${err && err.message ? err.message : 'error de conexión'}).`;
      retryBtn.hidden = false;
    }
  }

  retryBtn.addEventListener('click', () => boot());
  await boot();

  return {
    getMap: () => map,
    getIndicadores: () => rawIndicadores,
    getRegions: () => regionsList,
    getStats: () => (joined ? joined.stats : null),
    setMetric,
    setDataset,
    setMacrozonaState,
    selectComuna,
    fitComuna,
    fitRegion,
    fitMacrozona,
    fitMacrozonas,
    fitContinentalChile,
    setTerrain3D,
    setLayerVisible(key, visible) {
      if (key === 'terrain3d') {
        setTerrain3D(visible);
      } else if (key in layerState) {
        layerState[key] = Boolean(visible);
        applyLayerVisibility();
      }
    },
    destroy() {
      destroyed = true;
      document.removeEventListener('click', onDocClick);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (map) {
        map.remove();
        map = null;
      }
      container.innerHTML = '';
    },
  };
}
