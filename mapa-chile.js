/* ==========================================================================
   Iconos sencillos consistentes y Mapa editorial SVG de Chile (4 macrozonas)
   ========================================================================== */

window.ObservatorioVisual = (function () {
  const ICONS = {
    water:
      '<path d="M12 3.5C12 3.5 6.5 10.2 6.5 14a5.5 5.5 0 0 0 11 0c0-3.8-5.5-10.5-5.5-10.5Z" /><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" />',
    wetland:
      '<path d="M3 17c2.2 0 2.8-1.4 4.5-1.4S9.8 17 12 17s2.8-1.4 4.5-1.4S18.8 17 21 17" /><path d="M8 15.5V7" /><path d="M8 10.5c-1.8-.3-3-1.4-3.3-3" /><path d="M12 15.5V5.5" /><path d="M12 9.5c1.8-.4 3-1.5 3.3-3.2" /><path d="M16 15.5V8.5" />',
    fire:
      '<path d="M12 3.5c2.2 2.8 5 5.3 5 9a5 5 0 1 1-10 0c0-2.1 1-3.8 2.2-5.1.2 1.3.9 2.2 1.8 2.6-.3-2.5.1-4.8 1-6.5Z" />',
    forest:
      '<path d="M12 3.5 6.5 12h11L12 3.5Z" /><path d="M12 9.5 5.5 17h13L12 9.5Z" /><path d="M12 17v3.5" />',
    coast:
      '<path d="M3 16c2 0 2.5-1.4 4.5-1.4S10 16 12 16s2.5-1.4 4.5-1.4S19 16 21 16" /><path d="M3 19.5c2 0 2.5-1.2 4.5-1.2s2.5 1.2 4.5 1.2 2.5-1.2 4.5-1.2 2.5 1.2 4.5 1.2" /><path d="M7 13V8.5h4V13" /><path d="M14 13V6.5h3V13" />',
    arrowRight: '<path d="M5 12h14" /><path d="m13 6 6 6-6 6" />',
    arrowLeft: '<path d="M19 12H5" /><path d="m11 6-6 6 6 6" />',
    download:
      '<path d="M12 4v11" /><path d="m7.5 10.5 4.5 4.5 4.5-4.5" /><path d="M4 19h16" />',
    menu: '<path d="M4 7h16" /><path d="M4 12h16" /><path d="M4 17h16" />',
    close: '<path d="m6 6 12 12" /><path d="M18 6 6 18" />',
  };

  function icon(name, size) {
    const px = size || 18;
    const body = ICONS[name] || ICONS.water;
    return (
      '<svg width="' +
      px +
      '" height="' +
      px +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      body +
      '</svg>'
    );
  }

  // Silueta editorial limpia de Chile dividida en 4 macrozonas
  const ZONES = [
    {
      id: 'norte',
      shortLabel: 'Norte Grande y Chico',
      yLabel: 74,
      path: 'M 102 18 L 122 20 L 128 52 L 122 92 L 112 132 L 94 132 L 92 94 L 94 52 Z',
      anchorX: 118,
      anchorY: 72,
    },
    {
      id: 'centro',
      shortLabel: 'Zona Central',
      yLabel: 174,
      path: 'M 94 134 L 112 134 L 116 172 L 106 210 L 84 210 L 86 170 Z',
      anchorX: 110,
      anchorY: 172,
    },
    {
      id: 'sur',
      shortLabel: 'Zona Sur',
      yLabel: 256,
      path: 'M 84 212 L 106 212 L 104 256 L 94 298 L 72 296 L 76 252 Z',
      anchorX: 100,
      anchorY: 254,
    },
    {
      id: 'austral',
      shortLabel: 'Zona Austral',
      yLabel: 356,
      path: 'M 72 300 L 94 300 L 100 342 L 114 388 L 100 412 L 74 396 L 64 352 Z',
      anchorX: 104,
      anchorY: 356,
    },
  ];

  function renderChileMap(options) {
    const opts = options || {};
    const activeZones = new Set(opts.activeZones || []);
    const selectedZone = opts.selectedZone || '';
    const highlightColor = opts.color || '#1D5B79';
    const interactive = Boolean(opts.interactive);
    const compact = Boolean(opts.compact);
    const mapId = opts.id || 'chile-map';

    const shapes = ZONES.map(function (z) {
      const isHighlighted = activeZones.has(z.id) || selectedZone === z.id;
      const fill = isHighlighted ? highlightColor : '#EAE6DD';
      const stroke = isHighlighted ? '#1C1917' : '#C7C0B3';
      const strokeWidth = selectedZone === z.id ? '1.8' : '1.1';
      const textFill = isHighlighted ? '#1C1917' : '#6B655E';
      const textWeight = isHighlighted ? '600' : '400';

      const roleAttrs = interactive
        ? ' role="button" tabindex="0" data-zone="' +
          z.id +
          '" aria-label="' +
          z.shortLabel +
          '" aria-pressed="' +
          (selectedZone === z.id ? 'true' : 'false') +
          '"'
        : '';

      return (
        '<g class="map-zone' +
        (interactive ? '' : ' is-static') +
        '"' +
        roleAttrs +
        '>' +
        '<path d="' +
        z.path +
        '" fill="' +
        fill +
        '" stroke="' +
        stroke +
        '" stroke-width="' +
        strokeWidth +
        '" stroke-linejoin="round" />' +
        '<line x1="' +
        (z.anchorX + 6) +
        '" y1="' +
        z.anchorY +
        '" x2="146" y2="' +
        z.yLabel +
        '" stroke="' +
        (isHighlighted ? highlightColor : '#D8D3C8') +
        '" stroke-width="1" stroke-dasharray="' +
        (isHighlighted ? '' : '2 3') +
        '" />' +
        '<circle cx="' +
        z.anchorX +
        '" cy="' +
        z.anchorY +
        '" r="3" fill="' +
        (isHighlighted ? '#FFFFFF' : '#B5AEA0') +
        '" stroke="' +
        (isHighlighted ? highlightColor : 'none') +
        '" stroke-width="1.5" />' +
        '<text x="152" y="' +
        (z.yLabel + 4) +
        '" fill="' +
        textFill +
        '" font-size="' +
        (compact ? '12' : '12.5') +
        '" font-weight="' +
        textWeight +
        '" font-family="Plus Jakarta Sans, sans-serif">' +
        z.shortLabel +
        '</text>' +
        '</g>'
      );
    }).join('');

    const legendText = opts.legend || (interactive
      ? 'Haz clic en una macrozona para ver su síntesis.'
      : 'Zona destacada en color según el alcance de la problemática.');

    return (
      '<div class="chile-map-card">' +
      '<svg id="' +
      mapId +
      '" class="chile-map-svg" viewBox="0 0 300 432" role="img" aria-label="Mapa esquemático de macrozonas de Chile">' +
      '<rect x="0" y="0" width="300" height="432" rx="6" fill="#FAFAF7" />' +
      '<text x="16" y="34" fill="#A0988B" font-size="10.5" font-family="IBM Plex Mono, monospace">Océano</text>' +
      '<text x="16" y="48" fill="#A0988B" font-size="10.5" font-family="IBM Plex Mono, monospace">Pacífico</text>' +
      '<text x="16" y="414" fill="#A0988B" font-size="10" font-family="IBM Plex Mono, monospace">Esquema territorial · Chile</text>' +
      shapes +
      '</svg>' +
      '<div class="map-legend"><span>' +
      legendText +
      '</span></div>' +
      '</div>'
    );
  }

  return {
    icon: icon,
    renderChileMap: renderChileMap,
  };
})();
