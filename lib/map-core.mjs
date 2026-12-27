/**
 * Núcleo cartográfico puro del Observatorio Socioecológico de Chile.
 * Compartido entre el navegador (componente MapLibre GL JS) y Node.js (pruebas y preparación de datos).
 */

export const NO_DATA_COLOR = '#d8d4cb';
export const NO_DATA_STROKE = '#9b9588';

/**
 * Paletas secuenciales aptas para daltonismo (ColorBrewer / perceptualmente ordenadas)
 * diseñadas para contrastar con el mapa base Positron y distinguirse claramente de "Sin dato".
 */
export const PALETTES = {
  // ColorBrewer YlGnBu (5 clases) - Agua en red pública
  aguaRed: ['#edf8b1', '#7fcdbb', '#41b6c4', '#2c7fb8', '#253494'],
  // ColorBrewer PuBu (5 clases) - Pozo o noria
  aguaPozo: ['#ece7f2', '#bdd7e7', '#6baed6', '#2b8cbe', '#045a8d'],
  // ColorBrewer YlOrBr (5 clases) - Camión aljibe (alta atención visual, apta daltónicos)
  aguaAljibe: ['#fff7bc', '#fec44f', '#fe9929', '#d95f0e', '#993404'],
  // ColorBrewer GnBu (5 clases) - Captación directa / lluvia
  aguaDirecta: ['#e0f3db', '#a8ddb5', '#4eb3d3', '#2b8cbe', '#08589e'],
  // ColorBrewer PuRd (5 clases) - Pobreza por ingresos (apta daltónicos)
  pobreza: ['#feebe2', '#fbb4b9', '#f768a1', '#c51b8a', '#7a0177'],
  // ColorBrewer BuPu (5 clases) - Pobreza multidimensional (apta daltónicos)
  pobrezaMulti: ['#edf8fb', '#b3cde3', '#8c96c6', '#8856a7', '#810f7c'],
  // Azul sobrio editorial para capas de cobertura / presencia
  territorio: ['#dcebf4', '#9ecae1', '#4292c6', '#2171b5', '#084594'],
};

export const MACROZONA_LABELS = {
  norte: 'Norte Grande y Chico',
  centro: 'Zona Central',
  sur: 'Zona Sur',
  austral: 'Zona Austral',
};

// Paleta categórica sobria apta para daltónicos (Okabe-Ito / ColorBrewer inspired) para macrozonas
export const MACROZONA_INACTIVE_COLOR = '#e2dfd7';
export const MACROZONA_SECONDARY_COLOR = '#cbd5e1';

/**
 * Normaliza un código único territorial (CUT) comunal a texto de exactamente 5 dígitos.
 * Retorna null si el valor es vacío o inválido.
 */
export function normalizeCut(raw) {
  if (raw === null || raw === undefined) return null;
  const digits = String(raw).trim().replace(/\D/g, '');
  if (!digits || digits.length > 5) return null;
  return digits.padStart(5, '0');
}

/**
 * Normaliza texto para búsqueda insensible a mayúsculas y diacríticos (español de Chile).
 */
export function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Convierte un valor numérico de fuente externa conservando 0 como número válido
 * y tratando "-", "", null, undefined o NaN estrictamente como null ("Sin dato").
 */
export function parseNumericValue(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const s = String(raw).trim();
  if (!s || s === '-' || s === '—' || s.toLowerCase() === 'sin dato' || s.toLowerCase() === 'na') {
    return null;
  }
  const normalized = s.replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

/**
 * Formatea un número en español de Chile preservando la distinción entre 0 y Sin dato.
 */
export function formatMetricValue(value, unit = '%', decimals = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'Sin dato';
  }
  const formatted = Number(value).toLocaleString('es-CL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return unit ? `${formatted} ${unit}` : formatted;
}

/**
 * Formatea enteros en español de Chile o guion cuando falta el dato.
 */
export function formatInteger(value) {
  if (value === null || value === undefined || value === '-' || Number.isNaN(Number(value))) {
    return 'Sin dato';
  }
  return Math.round(Number(value)).toLocaleString('es-CL');
}

/**
 * Clasifica un valor numérico dentro de los cortes (breaks) y retorna color e índice de clase.
 * - value === null / undefined / NaN -> clase -1 (Sin dato), color NO_DATA_COLOR.
 * - value === 0 -> clase 0 (primer color de la paleta, NUNCA Sin dato).
 */
export function classifyValue(value, breaks, palette) {
  if (value === null || value === undefined || typeof value !== 'number' || !Number.isFinite(value)) {
    return {
      binIndex: -1,
      color: NO_DATA_COLOR,
      isNoData: true,
      isZero: false,
    };
  }
  const maxBin = palette.length - 1;
  let binIndex = maxBin;
  // breaks tiene longitud palette.length + 1 (p. ej. [0, 50, 75, 85, 95, 100])
  for (let i = 0; i < palette.length; i++) {
    const upper = breaks[i + 1];
    const isLast = i === maxBin;
    if (isLast ? value <= upper || value > upper : value < upper) {
      binIndex = i;
      break;
    }
  }
  return {
    binIndex,
    color: palette[binIndex],
    isNoData: false,
    isZero: value === 0,
  };
}

/**
 * Genera las etiquetas legibles de la leyenda con unidades y tramos claros.
 */
export function buildLegendItems(breaks, palette, unit = '%', decimals = 0) {
  const fmtBound = (n) =>
    Number(n).toLocaleString('es-CL', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });

  return palette.map((color, i) => {
    const lo = breaks[i];
    const hi = breaks[i + 1];
    const isLast = i === palette.length - 1;
    let label;
    if (isLast && hi >= 100 && lo > 0 && lo < 80) {
      label = `≥ ${fmtBound(lo)}`;
    } else if (isLast) {
      label = `${fmtBound(lo)}–${fmtBound(hi)}`;
    } else {
      label = `${fmtBound(lo)}–<${fmtBound(hi)}`;
    }
    return {
      color,
      min: lo,
      max: hi,
      label,
      unit,
    };
  });
}

/**
 * Une un FeatureCollection de comunas con indicadores.json mediante código comunal `cut` (5 dígitos).
 * Devuelve un nuevo FeatureCollection listo para MapLibre GL JS (con propiedades __value, __color, __hasData, __isZero)
 * además de un mapa por CUT y estadísticas de cobertura.
 */
export function joinComunasWithIndicadores(geojson, indicadoresData, metricConfig) {
  const records = (indicadoresData && indicadoresData.comunas) || {};
  const metricKey = metricConfig.key;
  const dataset = metricConfig.dataset || 'agua';
  const breaks = metricConfig.breaks || [0, 20, 40, 60, 80, 100];
  const palette = metricConfig.palette || PALETTES.aguaRed;

  const byCut = new Map();
  let withDataCount = 0;
  let zeroCount = 0;
  let noDataCount = 0;

  const features = (geojson && Array.isArray(geojson.features) ? geojson.features : []).map((feature, idx) => {
    const rawCut =
      (feature.properties && (feature.properties.cut || feature.properties.CUT_COM)) || null;
    const cut = normalizeCut(rawCut);
    const rec = cut ? records[cut] || null : null;

    let rawVal = null;
    if (rec && rec[dataset] && Object.prototype.hasOwnProperty.call(rec[dataset], metricKey)) {
      rawVal = rec[dataset][metricKey];
    } else if (rec && Object.prototype.hasOwnProperty.call(rec, metricKey)) {
      rawVal = rec[metricKey];
    }

    const value = parseNumericValue(rawVal);
    const cls = classifyValue(value, breaks, palette);

    if (cls.isNoData) {
      noDataCount += 1;
    } else {
      withDataCount += 1;
      if (cls.isZero) zeroCount += 1;
    }

    const props = {
      ...(feature.properties || {}),
      cut: cut || '',
      comuna: (rec && rec.comuna) || (feature.properties && feature.properties.comuna) || '',
      region: (rec && rec.region) || (feature.properties && feature.properties.region) || '',
      region_cut:
        (rec && rec.region_cut) ||
        (feature.properties && feature.properties.region_cut) ||
        (cut ? cut.slice(0, 2) : ''),
      __value: value,
      __color: cls.color,
      __hasData: !cls.isNoData,
      __isZero: cls.isZero,
      __bin: cls.binIndex,
    };

    const enriched = {
      type: 'Feature',
      id: idx + 1,
      properties: props,
      geometry: feature.geometry,
    };

    if (cut) {
      byCut.set(cut, {
        featureId: idx + 1,
        cut,
        properties: props,
        record: rec,
        bbox: props.bbox || computeGeometryBounds(feature.geometry),
        center: props.center || computeBoundsCenter(props.bbox || computeGeometryBounds(feature.geometry)),
      });
    }

    return enriched;
  });

  // También detectamos comunas en indicadores.json que no poseen geometría (ej. Antártica 12202)
  const withoutGeometry = [];
  for (const [rawKey, rec] of Object.entries(records)) {
    const cut = normalizeCut(rawKey);
    if (cut && !byCut.has(cut)) {
      withoutGeometry.push({ cut, record: rec });
    }
  }

  return {
    featureCollection: {
      type: 'FeatureCollection',
      features,
    },
    byCut,
    withoutGeometry,
    stats: {
      totalGeometries: features.length,
      totalRecords: Object.keys(records).length,
      withDataCount,
      zeroCount,
      noDataCount,
    },
  };
}

/**
 * Calcula bounding box [minLng, minLat, maxLng, maxLat] para Polygon o MultiPolygon.
 */
export function computeGeometryBounds(geometry) {
  if (!geometry || !geometry.coordinates) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const visitRing = (ring) => {
    for (let i = 0; i < ring.length; i++) {
      const pt = ring[i];
      if (!pt || pt.length < 2) continue;
      if (pt[0] < minX) minX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] > maxY) maxY = pt[1];
    }
  };

  if (geometry.type === 'Polygon') {
    for (const ring of geometry.coordinates) visitRing(ring);
  } else if (geometry.type === 'MultiPolygon') {
    for (const poly of geometry.coordinates) {
      for (const ring of poly) visitRing(ring);
    }
  }

  if (!Number.isFinite(minX)) return null;
  return [
    Number(minX.toFixed(4)),
    Number(minY.toFixed(4)),
    Number(maxX.toFixed(4)),
    Number(maxY.toFixed(4)),
  ];
}

export function computeBoundsCenter(bbox) {
  if (!bbox || bbox.length !== 4) return null;
  return [
    Number(((bbox[0] + bbox[2]) * 0.5).toFixed(4)),
    Number(((bbox[1] + bbox[3]) * 0.5).toFixed(4)),
  ];
}

/**
 * Calcula los límites geográficos de cada región para el selector "Zoom a la región".
 * Excluye islas oceánicas remotas (Rapa Nui 05201 y Juan Fernández 05104) del encuadre continental
 * de Valparaíso para que el zoom regional no abra medio océano Pacífico.
 */
const OCEANIC_ISLAND_CUTS = new Set(['05201', '05104']);

export function computeRegionBounds(features) {
  const regions = new Map();

  for (const f of features || []) {
    const p = f.properties || {};
    const cut = normalizeCut(p.cut || p.CUT_COM);
    const regionCut = p.region_cut || (cut ? cut.slice(0, 2) : '');
    const regionName = p.region || '';
    if (!regionCut || !regionName) continue;
    if (cut && OCEANIC_ISLAND_CUTS.has(cut)) continue;

    const bbox = p.bbox || computeGeometryBounds(f.geometry);
    if (!bbox) continue;

    const existing = regions.get(regionCut);
    if (!existing) {
      regions.set(regionCut, {
        region_cut: regionCut,
        region: regionName,
        bbox: [...bbox],
        comunasCount: 1,
      });
    } else {
      existing.bbox[0] = Math.min(existing.bbox[0], bbox[0]);
      existing.bbox[1] = Math.min(existing.bbox[1], bbox[1]);
      existing.bbox[2] = Math.max(existing.bbox[2], bbox[2]);
      existing.bbox[3] = Math.max(existing.bbox[3], bbox[3]);
      existing.comunasCount += 1;
    }
  }

  // Orden geográfico norte -> sur oficial de Chile
  const NORTH_TO_SOUTH = [
    '15', '01', '02', '03', '04', '05', '13', '06', '07', '16', '08', '09', '14', '10', '11', '12',
  ];
  return Array.from(regions.values()).sort((a, b) => {
    const ia = NORTH_TO_SOUTH.indexOf(a.region_cut);
    const ib = NORTH_TO_SOUTH.indexOf(b.region_cut);
    if (ia !== -1 && ib !== -1) return ia - ib;
    return a.region.localeCompare(b.region, 'es');
  });
}

/**
 * Calcula los límites geográficos continentales de las 4 macrozonas de Chile
 * (norte, centro, sur, austral), excluyendo islas oceánicas remotas para evitar encuadres oceánicos.
 */
export function computeMacrozonaBounds(features) {
  const zones = new Map();

  for (const f of features || []) {
    const p = f.properties || {};
    const cut = normalizeCut(p.cut || p.CUT_COM);
    const zoneId = p.macrozona || '';
    if (!zoneId) continue;
    if (cut && OCEANIC_ISLAND_CUTS.has(cut)) continue;

    const bbox = p.bbox || computeGeometryBounds(f.geometry);
    if (!bbox) continue;

    const existing = zones.get(zoneId);
    if (!existing) {
      zones.set(zoneId, {
        id: zoneId,
        label: MACROZONA_LABELS[zoneId] || zoneId,
        bbox: [...bbox],
        comunasCount: 1,
      });
    } else {
      existing.bbox[0] = Math.min(existing.bbox[0], bbox[0]);
      existing.bbox[1] = Math.min(existing.bbox[1], bbox[1]);
      existing.bbox[2] = Math.max(existing.bbox[2], bbox[2]);
      existing.bbox[3] = Math.max(existing.bbox[3], bbox[3]);
      existing.comunasCount += 1;
    }
  }

  return zones;
}

/**
 * Une comunas.geojson con indicadores.json en modo territorial por macrozonas,
 * resaltando una macrozona seleccionada o un conjunto de macrozonas activas
 * y conservando el contexto comunal real (agua Censo 2024 y pobreza CASEN) por código CUT.
 */
export function joinComunasMacrozonas(geojson, indicadoresData, options = {}) {
  const records = (indicadoresData && indicadoresData.comunas) || {};
  const selectedZone = options.selectedZone || '';
  const activeSet = new Set(Array.isArray(options.activeZones) ? options.activeZones : []);
  if (selectedZone) activeSet.add(selectedZone);
  const highlightColor = options.highlightColor || '#1D5B79';
  const inactiveColor = options.inactiveColor || MACROZONA_INACTIVE_COLOR;

  const byCut = new Map();
  let highlightedCount = 0;

  const features = (geojson && Array.isArray(geojson.features) ? geojson.features : []).map((feature, idx) => {
    const rawCut =
      (feature.properties && (feature.properties.cut || feature.properties.CUT_COM)) || null;
    const cut = normalizeCut(rawCut);
    const rec = cut ? records[cut] || null : null;
    const macrozona =
      (rec && rec.macrozona) || (feature.properties && feature.properties.macrozona) || '';
    const isHighlighted = activeSet.has(macrozona);
    if (isHighlighted) highlightedCount += 1;

    const pctRed = rec && rec.agua ? parseNumericValue(rec.agua.pct_red) : null;

    const props = {
      ...(feature.properties || {}),
      cut: cut || '',
      comuna: (rec && rec.comuna) || (feature.properties && feature.properties.comuna) || '',
      region: (rec && rec.region) || (feature.properties && feature.properties.region) || '',
      region_cut:
        (rec && rec.region_cut) ||
        (feature.properties && feature.properties.region_cut) ||
        (cut ? cut.slice(0, 2) : ''),
      macrozona,
      macrozona_label: MACROZONA_LABELS[macrozona] || macrozona,
      __value: pctRed,
      __color: isHighlighted ? highlightColor : inactiveColor,
      __hasData: true,
      __isHighlighted: isHighlighted,
      __isZero: pctRed === 0,
      __bin: isHighlighted ? 1 : 0,
    };

    const enriched = {
      type: 'Feature',
      id: idx + 1,
      properties: props,
      geometry: feature.geometry,
    };

    if (cut) {
      byCut.set(cut, {
        featureId: idx + 1,
        cut,
        properties: props,
        record: rec,
        bbox: props.bbox || computeGeometryBounds(feature.geometry),
        center: props.center || computeBoundsCenter(props.bbox || computeGeometryBounds(feature.geometry)),
      });
    }

    return enriched;
  });

  return {
    featureCollection: {
      type: 'FeatureCollection',
      features,
    },
    byCut,
    withoutGeometry: [],
    stats: {
      totalGeometries: features.length,
      totalRecords: Object.keys(records).length,
      withDataCount: highlightedCount,
      zeroCount: 0,
      noDataCount: features.length - highlightedCount,
    },
  };
}

/**
 * Búsqueda rápida de comunas por nombre, región o código CUT (5 dígitos).
 */
export function searchComunas(recordsMap, query, limit = 10) {
  const q = normalizeText(query);
  const list = Array.isArray(recordsMap) ? recordsMap : Object.values(recordsMap || {});
  if (!q) return [];

  const scored = [];
  for (const r of list) {
    if (!r || !r.cut) continue;
    const nameNorm = normalizeText(r.comuna);
    const regionNorm = normalizeText(r.region);
    const cutNorm = String(r.cut);

    let score = 0;
    if (cutNorm === q) score = 100;
    else if (nameNorm === q) score = 95;
    else if (nameNorm.startsWith(q)) score = 80;
    else if (nameNorm.includes(q)) score = 60;
    else if (cutNorm.startsWith(q)) score = 50;
    else if (regionNorm.includes(q)) score = 30;

    if (score > 0) {
      scored.push({ record: r, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.record.comuna.localeCompare(b.record.comuna, 'es');
  });

  return scored.slice(0, limit).map((item) => item.record);
}

/**
 * Distancia perpendicular al cuadrado para simplificación Douglas-Peucker.
 */
function sqSegDist(p, a, b) {
  let x = a[0];
  let y = a[1];
  let dx = b[0] - x;
  let dy = b[1] - y;

  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b[0];
      y = b[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

/**
 * Simplificación Douglas-Peucker no recursiva para un anillo GeoJSON cerrado.
 * Siempre conserva al menos 4 puntos cerrados para mantener polígonos válidos.
 */
export function simplifyRing(ring, tolerance, precision = 4) {
  if (!Array.isArray(ring) || ring.length <= 4) {
    return roundRing(ring || [], precision);
  }

  const sqTol = tolerance * tolerance;
  const last = ring.length - 1;
  const keep = new Uint8Array(ring.length);
  keep[0] = 1;
  keep[last] = 1;

  // Para anillos cerrados donde ring[0] == ring[last], dividir primero en el punto más lejano
  let farthestIdx = 0;
  let maxDistFromStart = -1;
  for (let i = 1; i < last; i++) {
    const dx = ring[i][0] - ring[0][0];
    const dy = ring[i][1] - ring[0][1];
    const d = dx * dx + dy * dy;
    if (d > maxDistFromStart) {
      maxDistFromStart = d;
      farthestIdx = i;
    }
  }

  const stack = [];
  if (farthestIdx > 0) {
    keep[farthestIdx] = 1;
    stack.push([0, farthestIdx], [farthestIdx, last]);
  } else {
    stack.push([0, last]);
  }

  while (stack.length > 0) {
    const [firstIdx, lastIdx] = stack.pop();
    let maxSqDist = 0;
    let index = 0;

    for (let i = firstIdx + 1; i < lastIdx; i++) {
      const sqDist = sqSegDist(ring[i], ring[firstIdx], ring[lastIdx]);
      if (sqDist > maxSqDist) {
        index = i;
        maxSqDist = sqDist;
      }
    }

    if (maxSqDist > sqTol) {
      keep[index] = 1;
      stack.push([firstIdx, index], [index, lastIdx]);
    }
  }

  const out = [];
  for (let i = 0; i < ring.length; i++) {
    if (keep[i]) out.push(ring[i]);
  }

  // Asegurar validez topológica mínima (al menos 3 vértices distintos + cierre)
  if (out.length < 4) {
    return roundRing(
      [ring[0], ring[Math.floor(last / 3)], ring[Math.floor((2 * last) / 3)], ring[0]],
      precision
    );
  }

  const rounded = roundRing(out, precision);
  const firstPt = rounded[0];
  const lastPt = rounded[rounded.length - 1];
  if (firstPt[0] !== lastPt[0] || firstPt[1] !== lastPt[1]) {
    rounded.push([firstPt[0], firstPt[1]]);
  }
  return rounded;
}

function roundRing(ring, precision) {
  const factor = Math.pow(10, precision);
  const result = [];
  for (let i = 0; i < ring.length; i++) {
    const x = Math.round(ring[i][0] * factor) / factor;
    const y = Math.round(ring[i][1] * factor) / factor;
    if (result.length === 0 || result[result.length - 1][0] !== x || result[result.length - 1][1] !== y) {
      result.push([x, y]);
    }
  }
  if (result.length > 0) {
    const first = result[0];
    const last = result[result.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      result.push([first[0], first[1]]);
    }
  }
  return result;
}

/**
 * Área aproximada en grados^2 mediante fórmula del cordón (shoelace) para filtrar islotes microscópicos.
 */
export function ringAreaSqDeg(ring) {
  if (!ring || ring.length < 4) return 0;
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(area) * 0.5;
}

/**
 * Simplifica una geometría Polygon o MultiPolygon adaptativamente para buen rendimiento en celular:
 * - Comunas pequeñas (urbanas / islas) usan tolerancia fina para no deformar sus bordes.
 * - Comunas extensas (fiordos australes / desierto) usan tolerancia mayor y descartan islotes diminutos,
 *   preservando siempre el polígono principal más grande de cada comuna.
 */
export function simplifyGeometry(geometry, options = {}) {
  if (!geometry || !geometry.coordinates) return geometry;
  const precision = options.precision ?? 4;
  const baseTolerance = options.tolerance ?? 0.004;
  const minPartArea = options.minPartArea ?? 0.00018;

  const bbox = computeGeometryBounds(geometry);
  const span = bbox ? Math.max(bbox[2] - bbox[0], bbox[3] - bbox[1]) : 0.1;

  // Tolerancia adaptativa: fina para comunas urbanas/pequeñas, más agresiva en grandes fiordos
  let tol = baseTolerance;
  if (span < 0.08) tol = Math.min(baseTolerance, 0.0006);
  else if (span < 0.25) tol = Math.min(baseTolerance, 0.0016);
  else if (span > 1.2) tol = Math.max(baseTolerance, 0.0075);

  const simplifyPolygon = (polyCoords) => {
    const outer = simplifyRing(polyCoords[0], tol, precision);
    if (outer.length < 4) return null;
    const rings = [outer];
    for (let i = 1; i < polyCoords.length; i++) {
      if (ringAreaSqDeg(polyCoords[i]) >= minPartArea) {
        const hole = simplifyRing(polyCoords[i], tol, precision);
        if (hole.length >= 4) rings.push(hole);
      }
    }
    return rings;
  };

  if (geometry.type === 'Polygon') {
    const simplified = simplifyPolygon(geometry.coordinates);
    return {
      type: 'Polygon',
      coordinates: simplified || geometry.coordinates,
    };
  }

  if (geometry.type === 'MultiPolygon') {
    const ranked = geometry.coordinates.map((poly) => ({
      poly,
      area: ringAreaSqDeg(poly[0]),
    }));
    ranked.sort((a, b) => b.area - a.area);

    const kept = [];
    for (let i = 0; i < ranked.length; i++) {
      // Siempre conservar el polígono mayor de cada comuna; filtrar islotes microscópicos en fiordos
      if (i === 0 || ranked[i].area >= minPartArea) {
        const simp = simplifyPolygon(ranked[i].poly);
        if (simp) kept.push(simp);
      }
      // Limitar a máximo 18 islas por comuna para garantizar fluidez en celular
      if (kept.length >= 18) break;
    }

    if (kept.length === 1) {
      return { type: 'Polygon', coordinates: kept[0] };
    }
    return {
      type: 'MultiPolygon',
      coordinates: kept,
    };
  }

  return geometry;
}
