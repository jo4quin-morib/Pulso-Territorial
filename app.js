/* ==========================================================================
   Observatorio Socioecológico de Chile — Motor Editorial (JSON + CSV)
   Lee todo el contenido desde /data/contenido.json y /data/indicadores.csv
   ========================================================================== */

(function () {
  'use strict';

  const V = window.ObservatorioVisual;

  const state = {
    contenido: null,
    indicadores: [],
    selectedZone: 'centro',
    datosFilter: {
      q: '',
      problematica: '',
      dimension: '',
      anio: '',
    },
  };

  let activeMapInstance = null;
  let activeMapMountToken = 0;

  function destroyActiveMap() {
    activeMapMountToken += 1;
    if (activeMapInstance) {
      try {
        activeMapInstance.destroy();
      } catch (e) {
        // ignorar errores durante limpieza
      }
      activeMapInstance = null;
    }
  }

  function renderMapCardHost(opts) {
    return (
      '<div class="chile-map-card chile-map-card--maplibre">' +
      '<div id="' +
      esc(opts.id) +
      '" class="obs-editorial-map ' +
      esc(opts.heightClass || 'obs-editorial-map--home') +
      '" role="region" aria-label="' +
      esc(opts.ariaLabel || 'Mapa cartográfico interactivo de Chile en MapLibre GL JS') +
      '"></div>' +
      (opts.legend
        ? '<div class="map-legend"><span>' + esc(opts.legend) + '</span></div>'
        : '') +
      '</div>'
    );
  }

  function formatPctEs(val) {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    return n.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
  }

  function renderComunaDossier(el, cut, rec, macrozonaId) {
    if (!el || !rec) return;
    const macroList = (state.contenido && state.contenido.territorio && state.contenido.territorio.macrozonas) || [];
    const macroObj = macroList.find(function (z) {
      return z.id === (macrozonaId || rec.macrozona);
    });
    const macroName = macroObj ? macroObj.nombre : rec.region || 'Chile';
    const redStr = rec.agua ? formatPctEs(rec.agua.pct_red) : null;
    const ingStr = rec.pobreza ? formatPctEs(rec.pobreza.ingreso_2022) : null;

    el.innerHTML =
      '<div class="obs-comuna-dossier-head">' +
      '<strong>' +
      esc(rec.comuna) +
      '</strong>' +
      '<span class="obs-comuna-dossier-cut">CUT ' +
      esc(cut) +
      '</span>' +
      '</div>' +
      '<div class="obs-comuna-dossier-sub">' +
      esc(rec.region) +
      ' · ' +
      esc(macroName) +
      '</div>' +
      '<div class="obs-comuna-dossier-kpis">' +
      '<div class="obs-comuna-dossier-kpi"><span>Red pública (Censo 2024)</span><b class="' +
      (redStr ? '' : 'is-nodata') +
      '">' +
      esc(redStr || 'Sin dato') +
      '</b></div>' +
      '<div class="obs-comuna-dossier-kpi"><span>Pobreza ing. 2022 (CASEN)</span><b class="' +
      (ingStr ? '' : 'is-nodata') +
      '">' +
      esc(ingStr || 'Sin dato') +
      '</b></div>' +
      '</div>' +
      '<a class="obs-comuna-dossier-link" href="/agua.html?cut=' +
      encodeURIComponent(cut) +
      '">Abrir ficha comunal completa en Atlas del agua →</a>';
    el.hidden = false;
  }

  // Utilidades seguras -------------------------------------------------------

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function norm(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  // Analizador CSV estándar (RFC-4180)
  function parseCSV(text) {
    const clean = text.replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field.trim());
      rows.push(row);
    }

    if (rows.length < 2) return [];
    const headers = rows[0].map(function (h) {
      return norm(h);
    });

    const records = [];
    for (let r = 1; r < rows.length; r++) {
      const vals = rows[r];
      if (!vals || vals.every(function (v) { return v === ''; })) continue;
      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        obj[headers[c]] = vals[c] != null ? vals[c] : '';
      }
      records.push({
        problematica: obj.problematica || '',
        dimension: obj.dimension || '',
        indicador: obj.indicador || '',
        valor: obj.valor || '',
        valorNum: Number(String(obj.valor || '').replace(',', '.')),
        unidad: obj.unidad || '',
        anio: obj.anio || '',
        lugar: obj.lugar || '',
        fuente: obj.fuente || '',
      });
    }
    return records;
  }

  function toCSV(records) {
    const headers = [
      'problematica',
      'dimension',
      'indicador',
      'valor',
      'unidad',
      'anio',
      'lugar',
      'fuente',
    ];
    const escapeCell = function (val) {
      const s = String(val == null ? '' : val);
      if (/[",\n\r]/.test(s)) {
        return '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    };
    const lines = [headers.join(',')];
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      lines.push(
        headers
          .map(function (h) {
            return escapeCell(r[h]);
          })
          .join(',')
      );
    }
    return '\uFEFF' + lines.join('\n');
  }

  function formatNumber(raw) {
    const n = Number(String(raw).replace(',', '.'));
    if (Number.isNaN(n)) return esc(raw);
    return n.toLocaleString('es-CL');
  }

  function findProblematicaByTitle(title) {
    const target = norm(title);
    return (state.contenido.problematicas || []).find(function (p) {
      return norm(p.titulo) === target;
    });
  }

  function findProblematicaBySlug(slug) {
    return (state.contenido.problematicas || []).find(function (p) {
      return p.slug === slug;
    });
  }

  function indicadoresPorProblematica(titulo) {
    const target = norm(titulo);
    return state.indicadores.filter(function (row) {
      return norm(row.problematica) === target;
    });
  }

  function renderImage(src, alt, frameClass, iconName, fallbackTitle) {
    return (
      '<div class="img-frame ' +
      frameClass +
      '">' +
      '<img src="' +
      esc(src) +
      '" alt="' +
      esc(alt) +
      '" referrerpolicy="no-referrer" loading="lazy" data-fallback-icon="' +
      esc(iconName || 'water') +
      '" data-fallback-title="' +
      esc(fallbackTitle || alt) +
      '">' +
      '</div>'
    );
  }

  function attachImageFallbacks(root) {
    const imgs = root.querySelectorAll('img[data-fallback-icon]');
    imgs.forEach(function (img) {
      img.addEventListener('error', function () {
        const parent = img.parentElement;
        if (!parent) return;
        const iconName = img.getAttribute('data-fallback-icon') || 'water';
        const title = img.getAttribute('data-fallback-title') || 'Ilustración editorial';
        parent.innerHTML =
          '<div class="img-fallback">' +
          V.icon(iconName, 28) +
          '<span>' +
          esc(title) +
          '</span></div>';
      });
    });
  }

  function renderIssueCard(p) {
    return (
      '<a class="issue-card" href="/problematica/' +
      esc(p.slug) +
      '" data-link style="--issue-color:' +
      esc(p.color) +
      '">' +
      '<div class="issue-card-media">' +
      '<img src="' +
      esc(p.ilustracion) +
      '" alt="' +
      esc(p.altIlustracion) +
      '" referrerpolicy="no-referrer" loading="lazy" data-fallback-icon="' +
      esc(p.icono) +
      '" data-fallback-title="' +
      esc(p.titulo) +
      '">' +
      '</div>' +
      '<div class="issue-card-body">' +
      '<div class="issue-card-top">' +
      V.icon(p.icono, 16) +
      '<span>Problemática</span>' +
      '</div>' +
      '<h3>' +
      esc(p.titulo) +
      '</h3>' +
      '<p>' +
      esc(p.resumenCorto) +
      '</p>' +
      '<span class="issue-card-cta">Leer artículo ' +
      V.icon('arrowRight', 15) +
      '</span>' +
      '</div>' +
      '</a>'
    );
  }

  // ==========================================================================
  // Vistas
  // ==========================================================================

  // 1. PORTADA (INICIO)
  function renderInicio() {
    const c = state.contenido;
    const sitio = c.sitio;
    const macrozonas = c.territorio.macrozonas || [];
    const currentZone =
      macrozonas.find(function (z) {
        return z.id === state.selectedZone;
      }) || macrozonas[0];

    const zoneButtons = macrozonas
      .map(function (z) {
        return (
          '<button type="button" class="zone-btn" data-select-zone="' +
          esc(z.id) +
          '" aria-pressed="' +
          (z.id === currentZone.id ? 'true' : 'false') +
          '">' +
          esc(z.nombre) +
          '</button>'
        );
      })
      .join('');

    const zoneLinks = (currentZone.problematicasDestacadas || [])
      .map(function (slug) {
        const p = findProblematicaBySlug(slug);
        if (!p) return '';
        return (
          '<a href="/problematica/' +
          esc(p.slug) +
          '" data-link style="color:' +
          esc(p.color) +
          '">' +
          esc(p.titulo) +
          '</a>'
        );
      })
      .join('');

    return (
      '<div class="wrap">' +
      '<section class="hero-editorial">' +
      '<div class="hero-header">' +
      '<span class="kicker">' +
      esc(sitio.etiquetaPortada) +
      '</span>' +
      '<h1>' +
      esc(sitio.frasePortada) +
      '</h1>' +
      '<p class="lead">' +
      esc(sitio.bajadaPortada) +
      '</p>' +
      '</div>' +
      '<figure class="editorial-figure">' +
      renderImage(
        sitio.imagenPortada,
        sitio.altImagenPortada,
        'img-frame-wide',
        'forest',
        sitio.nombre
      ) +
      '<figcaption class="figure-caption">' +
      esc(sitio.pieImagenPortada) +
      '</figcaption>' +
      '</figure>' +
      '<p class="hero-demo-note">' +
      esc(sitio.avisoDemostracion) +
      '</p>' +
      '</section>' +
      '<section class="section-block" aria-labelledby="home-issues-title">' +
      '<div class="section-head">' +
      '<div>' +
      '<span class="kicker">Problemáticas en seguimiento</span>' +
      '<h2 id="home-issues-title">Cinco temas clave en Chile</h2>' +
      '<p>Cada problemática tiene un color propio y una página ordenada en siete pasos simples, desde qué pasa hasta las fuentes.</p>' +
      '</div>' +
      '<a class="text-link" href="/problematicas" data-link>Ver índice completo ' +
      V.icon('arrowRight', 16) +
      '</a>' +
      '</div>' +
      '<div class="issues-grid">' +
      c.problematicas.map(renderIssueCard).join('') +
      '</div>' +
      '</section>' +
      '<section class="section-block" aria-labelledby="home-map-title">' +
      '<div class="home-map-band">' +
      '<div class="home-map-copy">' +
      '<span class="kicker">Mapa del territorio</span>' +
      '<h2 id="home-map-title">El territorio en un vistazo</h2>' +
      '<p class="lead">' +
      esc(c.territorio.introduccion) +
      '</p>' +
      '<div class="home-map-zones" role="group" aria-label="Seleccionar macrozona de Chile">' +
      zoneButtons +
      '</div>' +
      '<div class="zone-preview" id="homeZonePreview">' +
      '<h3>' +
      esc(currentZone.nombre) +
      '</h3>' +
      '<p class="meta-line" style="margin-bottom:8px">' +
      esc(currentZone.regiones) +
      '</p>' +
      '<p>' +
      esc(currentZone.resumen) +
      '</p>' +
      '<div class="zone-links">' +
      zoneLinks +
      '</div>' +
      '</div>' +
      '<div id="homeComunaDossier" class="obs-comuna-dossier" aria-live="polite" hidden></div>' +
      '<div>' +
      '<a class="text-link" href="/territorio" data-link>Explorar página Territorio ' +
      V.icon('arrowRight', 16) +
      '</a>' +
      '</div>' +
      '</div>' +
      '<div>' +
      renderMapCardHost({
        id: 'home-chile-map',
        heightClass: 'obs-editorial-map--home',
        ariaLabel: 'Mapa interactivo de macrozonas y comunas de Chile en MapLibre GL JS',
        legend: 'Toca una macrozona para ver qué problemáticas destacan allí.',
      }) +
      '</div>' +
      '</div>' +
      '</section>' +
      '</div>'
    );
  }

  // 2. TERRITORIO
  function renderTerritorio() {
    const t = state.contenido.territorio;
    const macrozonas = t.macrozonas || [];
    const currentZone =
      macrozonas.find(function (z) {
        return z.id === state.selectedZone;
      }) || macrozonas[0];

    const cards = macrozonas
      .map(function (z) {
        const isSelected = z.id === currentZone.id;
        const links = (z.problematicasDestacadas || [])
          .map(function (slug) {
            const p = findProblematicaBySlug(slug);
            if (!p) return '';
            return (
              '<a href="/problematica/' +
              esc(p.slug) +
              '" data-link style="color:' +
              esc(p.color) +
              '">' +
              esc(p.titulo) +
              '</a>'
            );
          })
          .join('');

        return (
          '<article class="macrozone-item' +
          (isSelected ? ' is-selected' : '') +
          '" data-select-zone="' +
          esc(z.id) +
          '">' +
          '<h3>' +
          esc(z.nombre) +
          '</h3>' +
          '<div class="meta-line">' +
          esc(z.regiones) +
          '</div>' +
          '<p>' +
          esc(z.resumen) +
          '</p>' +
          '<p class="macrozone-eco"><strong>Ecosistemas representativos:</strong> ' +
          esc(z.ecosistemas) +
          '</p>' +
          '<div class="zone-links">' +
          links +
          '</div>' +
          '</article>'
        );
      })
      .join('');

    return (
      '<div class="wrap">' +
      '<section class="page-intro">' +
      '<span class="kicker">Territorio · Chile</span>' +
      '<h1>' +
      esc(t.titulo) +
      '</h1>' +
      '<p class="lead">' +
      esc(t.introduccion) +
      '</p>' +
      '<p class="lead" style="margin-top:12px">' +
      esc(t.descripcion) +
      '</p>' +
      '</section>' +
      '<section class="territory-grid" aria-label="Mapa y macrozonas de Chile">' +
      '<div>' +
      renderMapCardHost({
        id: 'territory-chile-map',
        heightClass: 'obs-editorial-map--territory',
        ariaLabel: 'Mapa cartográfico de las macrozonas y comunas de Chile en MapLibre GL JS',
        legend: t.notaMapa,
      }) +
      '<div id="territoryComunaDossier" class="obs-comuna-dossier" aria-live="polite" hidden></div>' +
      '</div>' +
      '<div class="macrozone-list">' +
      cards +
      '</div>' +
      '</section>' +
      '</div>'
    );
  }

  // 3. ÍNDICE DE PROBLEMÁTICAS
  function renderProblematicasIndex() {
    const c = state.contenido;
    return (
      '<div class="wrap">' +
      '<section class="page-intro">' +
      '<span class="kicker">Problemáticas · Chile</span>' +
      '<h1>Problemáticas socioecológicas</h1>' +
      '<p class="lead">Cada página sigue el mismo recorrido de siete pasos: qué pasa, dónde ocurre, por qué sucede, cifras de demostración, a quién afecta, qué se está haciendo y fuentes.</p>' +
      '</section>' +
      '<section style="padding-bottom:64px">' +
      '<div class="issues-grid">' +
      c.problematicas.map(renderIssueCard).join('') +
      '</div>' +
      '</section>' +
      '</div>'
    );
  }

  // 4. PÁGINA DE UNA PROBLEMÁTICA (7 SECCIONES EN ORDEN ESTRICTO)
  function renderProblematica(slug) {
    const list = state.contenido.problematicas || [];
    const idx = list.findIndex(function (item) {
      return item.slug === slug;
    });
    const p = idx >= 0 ? list[idx] : list[0];
    if (!p) return renderNotFound();

    const prev = idx > 0 ? list[idx - 1] : null;
    const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;

    // Máximo 3 indicadores desde el CSV
    const rows = indicadoresPorProblematica(p.titulo).slice(0, 3);
    const maxAbs = rows.reduce(function (m, r) {
      const v = Math.abs(r.valorNum);
      return !Number.isNaN(v) && v > m ? v : m;
    }, 1);

    const kpiHtml =
      rows.length > 0
        ? '<div class="kpi-grid">' +
          rows
            .map(function (r) {
              return (
                '<div class="kpi-card">' +
                '<div class="kpi-value">' +
                formatNumber(r.valor) +
                '<span class="kpi-unit">' +
                esc(r.unidad) +
                '</span></div>' +
                '<div class="kpi-label">' +
                esc(r.indicador) +
                '</div>' +
                '<div class="kpi-meta">' +
                esc(r.dimension) +
                ' · ' +
                esc(r.anio) +
                ' · ' +
                esc(r.lugar) +
                '</div>' +
                '</div>'
              );
            })
            .join('') +
          '</div>' +
          '<div class="simple-chart-card">' +
          '<div class="simple-chart-title">Comparación visual simple de indicadores (valores de DEMOSTRACIÓN, escala relativa a cada magnitud)</div>' +
          '<div class="bar-rows">' +
          rows
            .map(function (r) {
              const absVal = Number.isNaN(r.valorNum) ? 0 : Math.abs(r.valorNum);
              const pct = Math.max(8, Math.round((absVal / maxAbs) * 100));
              return (
                '<div class="bar-row">' +
                '<div class="bar-row-head"><span>' +
                esc(r.indicador) +
                '</span><span>' +
                formatNumber(r.valor) +
                ' ' +
                esc(r.unidad) +
                '</span></div>' +
                '<div class="bar-track" role="img" aria-label="' +
                esc(r.indicador + ': ' + r.valor + ' ' + r.unidad) +
                '"><div class="bar-fill" style="width:' +
                pct +
                '%"></div></div>' +
                '</div>'
              );
            })
            .join('') +
          '</div>' +
          '</div>'
        : '<p class="muted">No hay filas asociadas a esta problemática en el archivo CSV todavía.</p>';

    const comunidadesHtml = (p.aQuienAfecta.comunidades || [])
      .map(function (item) {
        return '<li>' + esc(item) + '</li>';
      })
      .join('');

    const ecosistemasHtml = (p.aQuienAfecta.ecosistemas || [])
      .map(function (item) {
        return '<li>' + esc(item) + '</li>';
      })
      .join('');

    const fuentesHtml = (p.fuentes || [])
      .map(function (f) {
        return '<li>' + esc(f) + '</li>';
      })
      .join('');

    return (
      '<article class="article-shell" style="--issue-color:' +
      esc(p.color) +
      ';--accent:' +
      esc(p.color) +
      '">' +
      '<div class="article-wrap">' +
      '<div class="article-breadcrumb">' +
      '<a href="/problematicas" data-link>' +
      V.icon('arrowLeft', 15) +
      ' Todas las problemáticas</a>' +
      '<span class="issue-color-mark">' +
      V.icon(p.icono, 16) +
      ' ' +
      esc(p.titulo) +
      '</span>' +
      '</div>' +
      '<header class="issue-header">' +
      '<h1>' +
      esc(p.titulo) +
      '</h1>' +
      '<div class="demo-strip"><strong>Nota de transparencia:</strong> las cifras y gráficos de este artículo están marcados como <strong>DEMOSTRACIÓN</strong> y se cargan directamente desde el archivo CSV editable.</div>' +
      '</header>' +
      /* 1. QUÉ PASA */
      '<section class="article-section" id="sec-que-pasa">' +
      '<span class="section-index">01</span>' +
      '<h2>Qué pasa</h2>' +
      '<p class="que-pasa-text">' +
      esc(p.quePasa) +
      '</p>' +
      '<figure class="editorial-figure">' +
      renderImage(p.ilustracion, p.altIlustracion, 'img-frame-card', p.icono, p.titulo) +
      '<figcaption class="figure-caption">' +
      esc(p.altIlustracion) +
      '.</figcaption>' +
      '</figure>' +
      '</section>' +
      /* 2. DÓNDE */
      '<section class="article-section" id="sec-donde">' +
      '<span class="section-index">02</span>' +
      '<h2>Dónde</h2>' +
      '<div class="donde-grid">' +
      renderMapCardHost({
        id: 'issue-map-' + p.slug,
        heightClass: 'obs-editorial-map--issue',
        ariaLabel: 'Mapa territorial de ' + p.titulo + ' en MapLibre GL JS',
        legend: 'Zona destacada: ' + p.donde.zona,
      }) +
      '<div class="donde-copy">' +
      '<h3>' +
      esc(p.donde.zona) +
      '</h3>' +
      '<p>' +
      esc(p.donde.descripcion) +
      '</p>' +
      '<div id="issueComunaDossier" class="obs-comuna-dossier" aria-live="polite" hidden></div>' +
      '<a class="text-link" style="margin-top:14px" href="/territorio" data-link>Ver mapa general del territorio ' +
      V.icon('arrowRight', 15) +
      '</a>' +
      '</div>' +
      '</div>' +
      '</section>' +
      /* 3. POR QUÉ */
      '<section class="article-section" id="sec-por-que">' +
      '<span class="section-index">03</span>' +
      '<h2>Por qué</h2>' +
      '<div class="cause-flow" role="list" aria-label="Esquema causa, problema y efecto">' +
      '<div class="cause-step" role="listitem">' +
      '<span class="cause-step-label">Causa</span>' +
      '<p>' +
      esc(p.porQue.causa) +
      '</p>' +
      '</div>' +
      '<div class="cause-arrow" aria-hidden="true">' +
      V.icon('arrowRight', 18) +
      '</div>' +
      '<div class="cause-step" role="listitem">' +
      '<span class="cause-step-label">Problema</span>' +
      '<p>' +
      esc(p.porQue.problema) +
      '</p>' +
      '</div>' +
      '<div class="cause-arrow" aria-hidden="true">' +
      V.icon('arrowRight', 18) +
      '</div>' +
      '<div class="cause-step" role="listitem">' +
      '<span class="cause-step-label">Efecto</span>' +
      '<p>' +
      esc(p.porQue.efecto) +
      '</p>' +
      '</div>' +
      '</div>' +
      '</section>' +
      /* 4. CIFRAS */
      '<section class="article-section" id="sec-cifras">' +
      '<span class="section-index">04</span>' +
      '<h2>Cifras (DEMOSTRACIÓN)</h2>' +
      '<p class="meta-line" style="margin-bottom:20px">' +
      esc(p.cifrasNota) +
      '</p>' +
      kpiHtml +
      '<a class="text-link" href="/datos?problematica=' +
      encodeURIComponent(p.titulo) +
      '" data-link>Ver estas cifras en la tabla de Datos ' +
      V.icon('arrowRight', 15) +
      '</a>' +
      '</section>' +
      /* 5. A QUIÉN AFECTA */
      '<section class="article-section" id="sec-a-quien-afecta">' +
      '<span class="section-index">05</span>' +
      '<h2>A quién afecta</h2>' +
      '<div class="affect-grid">' +
      '<div class="affect-col">' +
      '<h3>Comunidades</h3>' +
      '<ul class="clean-list">' +
      comunidadesHtml +
      '</ul>' +
      '</div>' +
      '<div class="affect-col">' +
      '<h3>Ecosistemas</h3>' +
      '<ul class="clean-list">' +
      ecosistemasHtml +
      '</ul>' +
      '</div>' +
      '</div>' +
      '</section>' +
      /* 6. QUÉ SE ESTÁ HACIENDO */
      '<section class="article-section" id="sec-que-se-hace">' +
      '<span class="section-index">06</span>' +
      '<h2>Qué se está haciendo</h2>' +
      '<dl class="actions-dl">' +
      '<div class="actions-row"><dt>Actores</dt><dd>' +
      esc(p.queSeEstaHaciendo.actores) +
      '</dd></div>' +
      '<div class="actions-row"><dt>Normas</dt><dd>' +
      esc(p.queSeEstaHaciendo.normas) +
      '</dd></div>' +
      '<div class="actions-row"><dt>Propuestas</dt><dd>' +
      esc(p.queSeEstaHaciendo.propuestas) +
      '</dd></div>' +
      '</dl>' +
      '</section>' +
      /* 7. FUENTES */
      '<section class="article-section" id="sec-fuentes">' +
      '<span class="section-index">07</span>' +
      '<h2>Fuentes</h2>' +
      '<ol class="sources-list">' +
      fuentesHtml +
      '</ol>' +
      '</section>' +
      '<nav class="article-pager" aria-label="Navegación entre problemáticas">' +
      (prev
        ? '<a class="pager-link" href="/problematica/' +
          esc(prev.slug) +
          '" data-link><small>← Problemática anterior</small><strong>' +
          esc(prev.titulo) +
          '</strong></a>'
        : '<span></span>') +
      (next
        ? '<a class="pager-link" href="/problematica/' +
          esc(next.slug) +
          '" data-link style="text-align:right"><small>Siguiente problemática →</small><strong>' +
          esc(next.titulo) +
          '</strong></a>'
        : '<span></span>') +
      '</nav>' +
      '</div>' +
      '</article>'
    );
  }

  // 5. DATOS (BUSCADOR, FILTROS Y DESCARGA CSV)
  function getFilteredIndicadores() {
    const f = state.datosFilter;
    const qNorm = norm(f.q);
    return state.indicadores.filter(function (row) {
      if (f.problematica && row.problematica !== f.problematica) return false;
      if (f.dimension && norm(row.dimension) !== norm(f.dimension)) return false;
      if (f.anio && String(row.anio) !== String(f.anio)) return false;
      if (qNorm) {
        const hay = norm(
          [
            row.problematica,
            row.dimension,
            row.indicador,
            row.lugar,
            row.fuente,
            row.unidad,
            row.anio,
          ].join(' ')
        );
        if (hay.indexOf(qNorm) === -1) return false;
      }
      return true;
    });
  }

  function renderDatosTableRows(rows) {
    if (!rows.length) {
      return (
        '<div class="empty-state">' +
        '<p>No hay registros que coincidan con tu búsqueda o filtros actuales.</p>' +
        '<button type="button" class="btn" id="resetFiltersEmpty">Limpiar filtros</button>' +
        '</div>'
      );
    }

    const bodyHtml = rows
      .map(function (r) {
        const p = findProblematicaByTitle(r.problematica);
        const issueCell = p
          ? '<a class="table-issue-link" href="/problematica/' +
            esc(p.slug) +
            '" data-link style="color:' +
            esc(p.color) +
            '">' +
            esc(r.problematica) +
            '</a>'
          : esc(r.problematica);

        return (
          '<tr>' +
          '<td>' +
          issueCell +
          '</td>' +
          '<td>' +
          esc(r.dimension) +
          '</td>' +
          '<td>' +
          esc(r.indicador) +
          '</td>' +
          '<td class="num">' +
          formatNumber(r.valor) +
          '</td>' +
          '<td>' +
          esc(r.unidad) +
          '</td>' +
          '<td class="num">' +
          esc(r.anio) +
          '</td>' +
          '<td>' +
          esc(r.lugar) +
          '</td>' +
          '<td>' +
          esc(r.fuente) +
          '</td>' +
          '</tr>'
        );
      })
      .join('');

    return (
      '<table class="data-table">' +
      '<thead><tr>' +
      '<th>Problemática</th>' +
      '<th>Dimensión</th>' +
      '<th>Indicador</th>' +
      '<th class="num">Valor</th>' +
      '<th>Unidad</th>' +
      '<th class="num">Año</th>' +
      '<th>Lugar</th>' +
      '<th>Fuente</th>' +
      '</tr></thead>' +
      '<tbody>' +
      bodyHtml +
      '</tbody>' +
      '</table>'
    );
  }

  function renderDatos() {
    const all = state.indicadores;
    const filtered = getFilteredIndicadores();

    const problematicas = Array.from(
      new Set(
        all.map(function (r) {
          return r.problematica;
        })
      )
    );
    const dimensiones = ['ecológica', 'social', 'económica', 'gobernanza'];
    const anios = Array.from(
      new Set(
        all.map(function (r) {
          return r.anio;
        })
      )
    ).sort(function (a, b) {
      return Number(b) - Number(a);
    });

    const optProblematicas = problematicas
      .map(function (name) {
        return (
          '<option value="' +
          esc(name) +
          '"' +
          (state.datosFilter.problematica === name ? ' selected' : '') +
          '>' +
          esc(name) +
          '</option>'
        );
      })
      .join('');

    const optDimensiones = dimensiones
      .map(function (dim) {
        return (
          '<option value="' +
          esc(dim) +
          '"' +
          (norm(state.datosFilter.dimension) === norm(dim) ? ' selected' : '') +
          '>' +
          esc(dim.charAt(0).toUpperCase() + dim.slice(1)) +
          '</option>'
        );
      })
      .join('');

    const optAnios = anios
      .map(function (yr) {
        return (
          '<option value="' +
          esc(yr) +
          '"' +
          (String(state.datosFilter.anio) === String(yr) ? ' selected' : '') +
          '>' +
          esc(yr) +
          '</option>'
        );
      })
      .join('');

    const hasFilters = Boolean(
      state.datosFilter.q ||
        state.datosFilter.problematica ||
        state.datosFilter.dimension ||
        state.datosFilter.anio
    );

    return (
      '<div class="wrap">' +
      '<section class="page-intro">' +
      '<span class="kicker">Datos ordenados · Archivo CSV editable</span>' +
      '<h1>Tabla de indicadores</h1>' +
      '<p class="lead">Todos los indicadores se leen directamente desde un archivo CSV separado con ocho columnas fijas. Los registros iniciales corresponden a valores de <strong>DEMOSTRACIÓN</strong> listos para reemplazar por tus datos reales.</p>' +
      '</section>' +
      '<section aria-label="Buscador y filtros de datos">' +
      '<div class="data-toolbar">' +
      '<div class="field">' +
      '<label for="filterQ">Buscar indicador, lugar o fuente</label>' +
      '<input id="filterQ" type="search" placeholder="Ej. humedal, caudal, 2024…" value="' +
      esc(state.datosFilter.q) +
      '">' +
      '</div>' +
      '<div class="field">' +
      '<label for="filterProblematica">Problemática</label>' +
      '<select id="filterProblematica"><option value="">Todas</option>' +
      optProblematicas +
      '</select>' +
      '</div>' +
      '<div class="field">' +
      '<label for="filterDimension">Dimensión</label>' +
      '<select id="filterDimension"><option value="">Todas</option>' +
      optDimensiones +
      '</select>' +
      '</div>' +
      '<div class="field">' +
      '<label for="filterAnio">Año</label>' +
      '<select id="filterAnio"><option value="">Todos</option>' +
      optAnios +
      '</select>' +
      '</div>' +
      '</div>' +
      '<div class="data-bar">' +
      '<div class="meta-line" id="dataCount">Mostrando ' +
      filtered.length +
      ' de ' +
      all.length +
      ' registros · Todos marcados como DEMOSTRACIÓN</div>' +
      '<div class="data-bar-actions">' +
      (hasFilters
        ? '<button type="button" class="btn" id="resetFiltersBtn">Limpiar filtros</button>'
        : '') +
      '<button type="button" class="btn" id="downloadFilteredBtn">' +
      V.icon('download', 16) +
      ' Descargar vista (CSV)</button>' +
      '<a class="btn btn-primary" href="/data/indicadores.csv" download="observatorio-indicadores-chile.csv">' +
      V.icon('download', 16) +
      ' Descargar CSV completo</a>' +
      '</div>' +
      '</div>' +
      '<div class="table-card" id="dataTableHost">' +
      renderDatosTableRows(filtered) +
      '</div>' +
      '</section>' +
      '</div>'
    );
  }

  // 6. ACERCA DE
  function renderAcerca() {
    const a = state.contenido.acercaDe;
    const stepsHtml = (a.guiaEdicion || [])
      .map(function (s) {
        return (
          '<div class="edit-step-card">' +
          '<h3>' +
          esc(s.titulo) +
          '</h3>' +
          '<p>' +
          esc(s.descripcion) +
          '</p>' +
          '</div>'
        );
      })
      .join('');

    const sourcesHtml = (a.fuentesGenerales || [])
      .map(function (src) {
        return '<li>' + esc(src) + '</li>';
      })
      .join('');

    return (
      '<div class="article-wrap about-body">' +
      '<section class="page-intro">' +
      '<span class="kicker">Acerca del observatorio</span>' +
      '<h1>' +
      esc(a.titulo) +
      '</h1>' +
      '<p class="lead">' +
      esc(a.introduccion) +
      '</p>' +
      '</section>' +
      '<section class="about-section">' +
      '<h2>Objetivo</h2>' +
      '<p>' +
      esc(a.objetivo) +
      '</p>' +
      '</section>' +
      '<section class="about-section">' +
      '<h2>Método editorial y orden de los datos</h2>' +
      '<p>' +
      esc(a.metodo) +
      '</p>' +
      '<div class="edit-steps">' +
      stepsHtml +
      '</div>' +
      '<div style="margin-top:20px;display:flex;gap:12px;flex-wrap:wrap">' +
      '<a class="btn" href="/data/contenido.json" download="contenido.json">' +
      V.icon('download', 16) +
      ' Descargar textos (JSON)</a>' +
      '<a class="btn" href="/data/indicadores.csv" download="indicadores.csv">' +
      V.icon('download', 16) +
      ' Descargar cifras (CSV)</a>' +
      '</div>' +
      '</section>' +
      '<section class="about-section">' +
      '<h2>Fuentes institucionales de referencia</h2>' +
      '<ol class="sources-list">' +
      sourcesHtml +
      '</ol>' +
      '</section>' +
      '</div>'
    );
  }

  function renderNotFound() {
    return (
      '<div class="state-panel">' +
      '<h2>Página no encontrada</h2>' +
      '<p style="margin:12px 0 20px;color:var(--ink-soft)">La dirección solicitada no existe en este observatorio.</p>' +
      '<a class="btn btn-primary" href="/" data-link>Volver al inicio</a>' +
      '</div>'
    );
  }

  // ==========================================================================
  // Enrutador y eventos
  // ==========================================================================

  function resolveRoute() {
    const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    const params = new URLSearchParams(window.location.search);

    if (pathname === '/' || pathname === '/index.html') {
      return { page: 'inicio', title: state.contenido.sitio.nombre };
    }
    if (pathname === '/territorio') {
      return { page: 'territorio', title: 'Territorio · ' + state.contenido.sitio.nombre };
    }
    if (pathname === '/problematicas') {
      return { page: 'problematicas', title: 'Problemáticas · ' + state.contenido.sitio.nombre };
    }
    if (pathname.indexOf('/problematica/') === 0) {
      const slug = decodeURIComponent(pathname.slice('/problematica/'.length));
      const p = findProblematicaBySlug(slug);
      return {
        page: 'problematica',
        slug: slug,
        title: (p ? p.titulo : 'Problemática') + ' · ' + state.contenido.sitio.nombre,
      };
    }
    if (pathname === '/datos') {
      const pre = params.get('problematica');
      if (pre) {
        state.datosFilter.problematica = pre;
      }
      return { page: 'datos', title: 'Datos · ' + state.contenido.sitio.nombre };
    }
    if (pathname === '/acerca') {
      return { page: 'acerca', title: 'Acerca de · ' + state.contenido.sitio.nombre };
    }
    return { page: '404', title: 'No encontrado · ' + state.contenido.sitio.nombre };
  }

  function updateNavHighlight(page) {
    const navKey = page === 'problematica' ? 'problematicas' : page;
    document.querySelectorAll('[data-nav]').forEach(function (link) {
      if (link.getAttribute('data-nav') === navKey) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function closeMobileDrawer() {
    const drawer = document.getElementById('mobileDrawer');
    const btn = document.getElementById('mobileMenuBtn');
    if (drawer) drawer.classList.remove('is-open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function bindViewEvents(route) {
    const app = document.getElementById('app');
    attachImageFallbacks(app);

    // Interacción del mapa de macrozonas (Inicio y Territorio)
    if (route.page === 'inicio' || route.page === 'territorio') {
      const macrozonas = (state.contenido.territorio && state.contenido.territorio.macrozonas) || [];
      const findZone = function (id) {
        return (
          macrozonas.find(function (z) {
            return z.id === id;
          }) || macrozonas[0]
        );
      };

      const updateZoneUIInPlace = function (zoneId, opts) {
        if (!zoneId) return;
        const z = findZone(zoneId);
        if (!z) return;
        state.selectedZone = z.id;

        if (route.page === 'inicio') {
          app.querySelectorAll('.zone-btn[data-select-zone]').forEach(function (btn) {
            btn.setAttribute('aria-pressed', btn.getAttribute('data-select-zone') === z.id ? 'true' : 'false');
          });
          const preview = document.getElementById('homeZonePreview');
          if (preview) {
            const linksHtml = (z.problematicasDestacadas || [])
              .map(function (slug) {
                const p = findProblematicaBySlug(slug);
                if (!p) return '';
                return (
                  '<a href="/problematica/' +
                  esc(p.slug) +
                  '" data-link style="color:' +
                  esc(p.color) +
                  '">' +
                  esc(p.titulo) +
                  '</a>'
                );
              })
              .join('');
            preview.innerHTML =
              '<h3>' +
              esc(z.nombre) +
              '</h3>' +
              '<p class="meta-line" style="margin-bottom:8px">' +
              esc(z.regiones) +
              '</p>' +
              '<p>' +
              esc(z.resumen) +
              '</p>' +
              '<div class="zone-links">' +
              linksHtml +
              '</div>';
          }
        } else if (route.page === 'territorio') {
          app.querySelectorAll('.macrozone-item[data-select-zone]').forEach(function (card) {
            card.classList.toggle('is-selected', card.getAttribute('data-select-zone') === z.id);
          });
        }

        if (activeMapInstance) {
          activeMapInstance.setMacrozonaState({
            selectedZone: z.id,
            activeZones: null,
            legendActiveLabel: z.nombre,
          });
          if (!opts || opts.fit !== false) {
            activeMapInstance.fitMacrozona(z.id, { animate: true });
          }
        }
      };

      app.querySelectorAll('[data-select-zone]').forEach(function (el) {
        el.addEventListener('click', function (ev) {
          if (ev.target && ev.target.closest('a')) return;
          updateZoneUIInPlace(el.getAttribute('data-select-zone'), { fit: true });
        });
      });

      const hostId = route.page === 'inicio' ? 'home-chile-map' : 'territory-chile-map';
      const dossierId = route.page === 'inicio' ? 'homeComunaDossier' : 'territoryComunaDossier';
      const mapHost = document.getElementById(hostId);
      if (mapHost) {
        const token = ++activeMapMountToken;
        const currentZone = findZone(state.selectedZone);
        import('/lib/observatorio-maplibre.mjs')
          .then(function (mod) {
            if (token !== activeMapMountToken || !document.body.contains(mapHost)) return null;
            return mod.createObservatorioMap(mapHost, {
              mode: 'macrozonas',
              compact: true,
              selectedZone: currentZone ? currentZone.id : 'centro',
              highlightColor: '#1D5B79',
              legendTitle: 'Macrozonas de Chile',
              legendSubtitle: '345 comunas · Censo 2024',
              legendActiveLabel: currentZone ? currentZone.nombre : 'Zona Central',
              legendInactiveLabel: 'Otras macrozonas',
              initialFit: 'chile',
              showSearch: true,
              showRegionZoom: true,
              showLayerControl: true,
              showLegend: true,
              showInsularJumps: false,
              attributionExtra: 'Límites: MINVU DPA · Datos: INE Censo 2024',
              onSelect: function (cut, rec, meta) {
                if (meta && meta.macrozona && meta.macrozona !== state.selectedZone) {
                  updateZoneUIInPlace(meta.macrozona, { fit: false });
                }
                renderComunaDossier(document.getElementById(dossierId), cut, rec, meta && meta.macrozona);
              },
            });
          })
          .then(function (instance) {
            if (!instance) return;
            if (token !== activeMapMountToken) {
              instance.destroy();
              return;
            }
            activeMapInstance = instance;
          })
          .catch(function () {
            // El componente muestra estado de error y botón de reintento internamente
          });
      }
    }

    // Mapa territorial en página de Problemática
    if (route.page === 'problematica') {
      const list = state.contenido.problematicas || [];
      const p = findProblematicaBySlug(route.slug) || list[0];
      const mapHost = p ? document.getElementById('issue-map-' + p.slug) : null;
      if (p && mapHost) {
        const token = ++activeMapMountToken;
        import('/lib/observatorio-maplibre.mjs')
          .then(function (mod) {
            if (token !== activeMapMountToken || !document.body.contains(mapHost)) return null;
            return mod.createObservatorioMap(mapHost, {
              mode: 'macrozonas',
              compact: true,
              activeZones: p.zonasMapa || ['centro'],
              highlightColor: p.color || '#1D5B79',
              legendTitle: p.titulo,
              legendSubtitle: 'Macrozonas destacadas · 345 comunas',
              legendActiveLabel: p.donde && p.donde.zona ? p.donde.zona : 'Zona destacada',
              legendInactiveLabel: 'Otras macrozonas',
              initialFit: 'macrozonas',
              showSearch: true,
              showRegionZoom: true,
              showLayerControl: true,
              showLegend: true,
              showInsularJumps: false,
              attributionExtra: 'Límites: MINVU DPA · Datos: INE Censo 2024',
              onSelect: function (cut, rec, meta) {
                renderComunaDossier(
                  document.getElementById('issueComunaDossier'),
                  cut,
                  rec,
                  meta && meta.macrozona
                );
              },
            });
          })
          .then(function (instance) {
            if (!instance) return;
            if (token !== activeMapMountToken) {
              instance.destroy();
              return;
            }
            activeMapInstance = instance;
          })
          .catch(function () {
            // El componente muestra estado de error internamente
          });
      }
    }

    // Interacción de la página Datos
    if (route.page === 'datos') {
      const qInput = document.getElementById('filterQ');
      const probSel = document.getElementById('filterProblematica');
      const dimSel = document.getElementById('filterDimension');
      const anioSel = document.getElementById('filterAnio');
      const dlFiltered = document.getElementById('downloadFilteredBtn');
      const resetBtn = document.getElementById('resetFiltersBtn');
      const resetEmpty = document.getElementById('resetFiltersEmpty');

      const refreshTableOnly = function () {
        const filtered = getFilteredIndicadores();
        const host = document.getElementById('dataTableHost');
        const counter = document.getElementById('dataCount');
        if (host) {
          host.innerHTML = renderDatosTableRows(filtered);
          const emptyReset = document.getElementById('resetFiltersEmpty');
          if (emptyReset) {
            emptyReset.addEventListener('click', clearFilters);
          }
        }
        if (counter) {
          counter.textContent =
            'Mostrando ' +
            filtered.length +
            ' de ' +
            state.indicadores.length +
            ' registros · Todos marcados como DEMOSTRACIÓN';
        }
      };

      const clearFilters = function () {
        state.datosFilter = { q: '', problematica: '', dimension: '', anio: '' };
        if (window.location.search) {
          window.history.replaceState({}, '', '/datos');
        }
        renderCurrentRoute(false);
      };

      if (qInput) {
        qInput.addEventListener('input', function () {
          state.datosFilter.q = qInput.value;
          refreshTableOnly();
        });
      }
      if (probSel) {
        probSel.addEventListener('change', function () {
          state.datosFilter.problematica = probSel.value;
          renderCurrentRoute(false);
        });
      }
      if (dimSel) {
        dimSel.addEventListener('change', function () {
          state.datosFilter.dimension = dimSel.value;
          renderCurrentRoute(false);
        });
      }
      if (anioSel) {
        anioSel.addEventListener('change', function () {
          state.datosFilter.anio = anioSel.value;
          renderCurrentRoute(false);
        });
      }
      if (resetBtn) {
        resetBtn.addEventListener('click', clearFilters);
      }
      if (resetEmpty) {
        resetEmpty.addEventListener('click', clearFilters);
      }
      if (dlFiltered) {
        dlFiltered.addEventListener('click', function () {
          const rows = getFilteredIndicadores();
          const blob = new Blob([toCSV(rows)], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'datos-filtrados-observatorio-chile.csv';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        });
      }
    }
  }

  function renderCurrentRoute(scrollToTop) {
    const app = document.getElementById('app');
    if (!app || !state.contenido) return;

    destroyActiveMap();

    const route = resolveRoute();
    document.title = route.title;
    updateNavHighlight(route.page);
    closeMobileDrawer();

    let html = '';
    if (route.page === 'inicio') html = renderInicio();
    else if (route.page === 'territorio') html = renderTerritorio();
    else if (route.page === 'problematicas') html = renderProblematicasIndex();
    else if (route.page === 'problematica') html = renderProblematica(route.slug);
    else if (route.page === 'datos') html = renderDatos();
    else if (route.page === 'acerca') html = renderAcerca();
    else html = renderNotFound();

    app.innerHTML = html;
    bindViewEvents(route);

    if (scrollToTop !== false) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  function navigate(href) {
    if (href === window.location.pathname + window.location.search) {
      closeMobileDrawer();
      return;
    }
    window.history.pushState({}, '', href);
    renderCurrentRoute(true);
  }

  // Delegación global de enlaces internos y menú móvil
  document.addEventListener('click', function (ev) {
    const link = ev.target && ev.target.closest('a[data-link]');
    if (!link) return;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || link.target === '_blank') return;
    const href = link.getAttribute('href');
    if (!href || href.indexOf('http') === 0 || href.indexOf('#') === 0) return;
    ev.preventDefault();
    navigate(href);
  });

  window.addEventListener('popstate', function () {
    renderCurrentRoute(true);
  });

  const mobileBtn = document.getElementById('mobileMenuBtn');
  const mobileDrawer = document.getElementById('mobileDrawer');
  if (mobileBtn && mobileDrawer) {
    mobileBtn.addEventListener('click', function () {
      const open = mobileDrawer.classList.toggle('is-open');
      mobileBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Carga inicial de datos externos (JSON + CSV)
  async function init() {
    const app = document.getElementById('app');
    try {
      const results = await Promise.all([
        fetch('/data/contenido.json', { cache: 'no-cache' }),
        fetch('/data/indicadores.csv', { cache: 'no-cache' }),
      ]);

      if (!results[0].ok || !results[1].ok) {
        throw new Error('No se pudieron cargar los archivos de contenido y cifras.');
      }

      const contenido = await results[0].json();
      const csvText = await results[1].text();

      state.contenido = contenido;
      state.indicadores = parseCSV(csvText);

      // Actualiza pie de página desde JSON
      const brandEl = document.getElementById('footerBrand');
      const copyEl = document.getElementById('footerCopy');
      if (brandEl && contenido.sitio && contenido.sitio.nombre) {
        brandEl.textContent = contenido.sitio.nombre;
      }
      if (copyEl && contenido.sitio && contenido.sitio.pieEditorial) {
        copyEl.textContent = contenido.sitio.pieEditorial;
      }

      renderCurrentRoute(false);
    } catch (err) {
      if (app) {
        app.innerHTML =
          '<div class="state-panel">' +
          '<h2>No se pudieron cargar los datos</h2>' +
          '<p style="margin:12px 0 20px;color:var(--ink-soft)">Verifica que los archivos <code>data/contenido.json</code> y <code>data/indicadores.csv</code> estén disponibles y bien formateados.</p>' +
          '<button type="button" class="btn btn-primary" onclick="window.location.reload()">Reintentar</button>' +
          '</div>';
      }
    }
  }

  init();
})();
