import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  NO_DATA_COLOR,
  MACROZONA_INACTIVE_COLOR,
  PALETTES,
  normalizeCut,
  normalizeText,
  parseNumericValue,
  formatMetricValue,
  classifyValue,
  buildLegendItems,
  joinComunasWithIndicadores,
  joinComunasMacrozonas,
  computeRegionBounds,
  computeMacrozonaBounds,
  searchComunas,
  simplifyRing,
  simplifyGeometry,
} from './map-core.mjs';

test('normalizeCut pads 4-digit codes to 5-digit string and rejects invalid values', () => {
  assert.equal(normalizeCut('5404'), '05404');
  assert.equal(normalizeCut(5404), '05404');
  assert.equal(normalizeCut('10202'), '10202');
  assert.equal(normalizeCut(' 01101 '), '01101');
  assert.equal(normalizeCut(''), null);
  assert.equal(normalizeCut(null), null);
  assert.equal(normalizeCut('123456'), null);
});

test('parseNumericValue and classifyValue strictly distinguish 0 from Sin dato', () => {
  assert.equal(parseNumericValue('0'), 0);
  assert.equal(parseNumericValue(0), 0);
  assert.equal(parseNumericValue('-'), null);
  assert.equal(parseNumericValue(''), null);
  assert.equal(parseNumericValue(null), null);

  const breaks = [0, 1, 3, 7, 15, 100];
  const zeroCls = classifyValue(0, breaks, PALETTES.aguaAljibe);
  const noDataCls = classifyValue(null, breaks, PALETTES.aguaAljibe);

  assert.equal(zeroCls.isNoData, false);
  assert.equal(zeroCls.isZero, true);
  assert.equal(zeroCls.binIndex, 0);
  assert.equal(zeroCls.color, PALETTES.aguaAljibe[0]);

  assert.equal(noDataCls.isNoData, true);
  assert.equal(noDataCls.isZero, false);
  assert.equal(noDataCls.binIndex, -1);
  assert.equal(noDataCls.color, NO_DATA_COLOR);
  assert.notEqual(zeroCls.color, noDataCls.color);

  assert.equal(formatMetricValue(0, '%', 1), '0,0 %');
  assert.equal(formatMetricValue(null, '%', 1), 'Sin dato');

  // Verify pobrezaMulti palette also separates 0 from Sin dato
  assert.equal(PALETTES.pobrezaMulti.length, 5);
  const multiZero = classifyValue(0, [0, 10, 15, 20, 30, 100], PALETTES.pobrezaMulti);
  const multiNoData = classifyValue(null, [0, 10, 15, 20, 30, 100], PALETTES.pobrezaMulti);
  assert.equal(multiZero.isNoData, false);
  assert.equal(multiNoData.isNoData, true);
  assert.notEqual(multiZero.color, multiNoData.color);
});

test('buildLegendItems generates 5 sequential classes with labels and units', () => {
  const items = buildLegendItems([0, 50, 75, 85, 95, 100], PALETTES.aguaRed, '%', 0);
  assert.equal(items.length, 5);
  assert.equal(items[0].label, '0–<50');
  assert.equal(items[4].label, '95–100');
  assert.equal(items[0].unit, '%');
});

test('real /data/comunas.geojson and /data/indicadores.json join cleanly by 5-digit cut', () => {
  const geojson = JSON.parse(fs.readFileSync(new URL('../data/comunas.geojson', import.meta.url), 'utf8'));
  const indicadores = JSON.parse(fs.readFileSync(new URL('../data/indicadores.json', import.meta.url), 'utf8'));

  assert.equal(geojson.features.length, 345);
  assert.equal(Object.keys(indicadores.comunas).length, 346);

  // Every feature cut is a 5-digit string
  for (const f of geojson.features) {
    assert.match(f.properties.cut, /^\d{5}$/);
  }

  // Test aljibe join: Ollagüe (02202) has exact 0, Antártica (12202) has no geometry & Sin dato
  const joinedAljibe = joinComunasWithIndicadores(geojson, indicadores, {
    dataset: 'agua',
    key: 'pct_aljibe',
    breaks: [0, 1, 3, 7, 15, 100],
    palette: PALETTES.aguaAljibe,
  });

  assert.equal(joinedAljibe.stats.totalGeometries, 345);
  assert.equal(joinedAljibe.stats.withDataCount, 345);
  assert.equal(joinedAljibe.stats.zeroCount, 5);
  assert.equal(joinedAljibe.withoutGeometry.length, 1);
  assert.equal(joinedAljibe.withoutGeometry[0].cut, '12202');

  const ollague = joinedAljibe.byCut.get('02202');
  assert.equal(ollague.properties.__hasData, true);
  assert.equal(ollague.properties.__isZero, true);
  assert.equal(ollague.properties.__value, 0);
  assert.equal(ollague.properties.__color, PALETTES.aguaAljibe[0]);
  assert.notEqual(ollague.properties.__color, NO_DATA_COLOR);

  // Test CASEN pobreza join (23 comunas with data, 322 Sin dato)
  const joinedPobreza = joinComunasWithIndicadores(geojson, indicadores, {
    dataset: 'pobreza',
    key: 'ingreso_2022',
    breaks: [0, 4, 7, 10, 14, 100],
    palette: PALETTES.pobreza,
  });
  assert.equal(joinedPobreza.stats.withDataCount, 23);
  assert.equal(joinedPobreza.stats.noDataCount, 322);
  const ancudPob = joinedPobreza.byCut.get('10202');
  assert.equal(ancudPob.properties.__hasData, false);
  assert.equal(ancudPob.properties.__color, NO_DATA_COLOR);

  // Test region bounds: 16 regions, Valparaíso continental excludes Rapa Nui (-109 lon)
  const regions = computeRegionBounds(geojson.features);
  assert.equal(regions.length, 16);
  const valpo = regions.find((r) => r.region_cut === '05');
  assert.ok(valpo, 'Valparaíso region should exist');
  assert.ok(valpo.bbox[0] > -73, 'Valparaíso continental bbox should exclude Rapa Nui');
});

test('macrozona bounds and joinComunasMacrozonas highlight active macrozones cleanly', () => {
  const geojson = JSON.parse(fs.readFileSync(new URL('../data/comunas.geojson', import.meta.url), 'utf8'));
  const indicadores = JSON.parse(fs.readFileSync(new URL('../data/indicadores.json', import.meta.url), 'utf8'));

  const mBounds = computeMacrozonaBounds(geojson.features);
  assert.equal(mBounds.size, 4);
  for (const id of ['norte', 'centro', 'sur', 'austral']) {
    assert.ok(mBounds.has(id), `macrozona ${id} should exist`);
  }
  // Centro continental excludes Rapa Nui (-109 lon)
  assert.ok(mBounds.get('centro').bbox[0] > -73);

  const joined = joinComunasMacrozonas(geojson, indicadores, {
    activeZones: ['norte', 'centro'],
    highlightColor: '#1D5B79',
  });
  assert.equal(joined.stats.totalGeometries, 345);
  assert.equal(joined.stats.withDataCount, 44 + 153);
  assert.equal(joined.byCut.get('05404').properties.__color, '#1D5B79');
  assert.equal(joined.byCut.get('05404').properties.__isHighlighted, true);
  assert.equal(joined.byCut.get('10202').properties.__color, MACROZONA_INACTIVE_COLOR);
  assert.equal(joined.byCut.get('10202').properties.__isHighlighted, false);
});

test('searchComunas supports Spanish diacritic folding and CUT lookup', () => {
  const indicadores = JSON.parse(fs.readFileSync(new URL('../data/indicadores.json', import.meta.url), 'utf8'));
  assert.equal(normalizeText('Ñuñoa'), 'nunoa');

  const resNunoa = searchComunas(indicadores.comunas, 'nunoa');
  assert.equal(resNunoa[0].cut, '13120');

  const resCut = searchComunas(indicadores.comunas, '05404');
  assert.equal(resCut[0].comuna, 'Petorca');

  const resValpo = searchComunas(indicadores.comunas, 'valparaiso');
  assert.equal(resValpo[0].cut, '05101');
});

test('simplifyRing and simplifyGeometry preserve valid closed rings', () => {
  const ring = [
    [-71.0, -33.0],
    [-70.9999, -33.0],
    [-70.9, -33.0],
    [-70.9, -33.1],
    [-71.0, -33.1],
    [-71.0, -33.0],
  ];
  const simplified = simplifyRing(ring, 0.005, 4);
  assert.ok(simplified.length >= 4);
  assert.deepEqual(simplified[0], simplified[simplified.length - 1]);

  const geom = simplifyGeometry({ type: 'Polygon', coordinates: [ring] }, { tolerance: 0.005 });
  assert.equal(geom.type, 'Polygon');
  assert.ok(geom.coordinates[0].length >= 4);
});
