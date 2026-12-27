(function (global) {
  'use strict';

  const VS_BG = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FS_BG = `
    precision highp float;
    varying vec2 vUv;
    uniform vec2 uCenter;
    uniform vec2 uHalfSize;
    uniform vec3 uOceanBase;
    uniform vec3 uOceanDeep;
    uniform vec3 uGridColor;
    uniform vec3 uOrigin; // [ORIGIN_X, ORIGIN_Y, UNIT]

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 ndc = vUv * 2.0 - 1.0;
      vec2 world = vec2(uCenter.x + ndc.x * uHalfSize.x, uCenter.y - ndc.y * uHalfSize.y);
      vec2 merc = world * uOrigin.z + uOrigin.xy;

      // Subtle depth gradient across the cartographic sheet
      float radial = length(ndc * vec2(0.85, 0.72));
      vec3 col = mix(uOceanBase, uOceanDeep, clamp(radial * 0.48, 0.0, 1.0));

      // Mercator longitude / latitude graticule lines
      float R = 6378137.0;
      float deg = 57.295779513;
      float lon = (merc.x / R) * deg;
      float e = exp(-merc.y / R);
      float lat = (2.0 * atan(e) - 1.57079632679) * deg;

      // Adaptive grid spacing based on zoom span
      float spanDeg = (uHalfSize.x * 2.0 * uOrigin.z / R) * deg;
      float stepDeg = spanDeg > 16.0 ? 5.0 : (spanDeg > 6.0 ? 2.0 : (spanDeg > 2.0 ? 1.0 : (spanDeg > 0.6 ? 0.25 : 0.1)));

      float gx = abs(fract(lon / stepDeg + 0.5) - 0.5) * stepDeg;
      float gy = abs(fract(lat / stepDeg + 0.5) - 0.5) * stepDeg;
      float pxDeg = max(spanDeg / 900.0, 0.0001);
      float lineX = 1.0 - smoothstep(pxDeg * 0.7, pxDeg * 1.9, gx);
      float lineY = 1.0 - smoothstep(pxDeg * 0.7, pxDeg * 1.9, gy);
      float grid = max(lineX, lineY) * 0.26;
      col = mix(col, uGridColor, grid);

      // Subtle archival paper grain
      float grain = (hash(gl_FragCoord.xy) - 0.5) * 0.022;
      col += vec3(grain);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const VS_POLY = `
    attribute vec3 aVert; // x, y, comunaIndex
    uniform vec2 uCenter;
    uniform vec2 uHalfSize;
    uniform vec2 uOffsetNdc;
    varying float vIdx;
    void main() {
      vec2 ndc = vec2(
        (aVert.x - uCenter.x) / uHalfSize.x,
        -(aVert.y - uCenter.y) / uHalfSize.y
      ) + uOffsetNdc;
      vIdx = aVert.z;
      gl_Position = vec4(ndc, 0.0, 1.0);
    }
  `;

  const FS_POLY = `
    precision highp float;
    uniform sampler2D uPalette;
    uniform float uHoverIdx;
    uniform float uSelectedIdx;
    uniform float uPickMode;
    varying float vIdx;

    void main() {
      float idx = floor(vIdx + 0.5);
      if (uPickMode > 0.5) {
        float code = idx + 1.0;
        float r = mod(code, 256.0) / 255.0;
        float g = floor(code / 256.0) / 255.0;
        gl_FragColor = vec4(r, g, 0.0, 1.0);
        return;
      }

      vec4 base = texture2D(uPalette, vec2((idx + 0.5) / 512.0, 0.5));
      vec3 col = base.rgb;

      if (abs(idx - uSelectedIdx) < 0.25) {
        col = mix(col, vec3(0.133, 0.827, 0.933), 0.34);
      } else if (abs(idx - uHoverIdx) < 0.25) {
        col = mix(col, vec3(0.84, 0.97, 1.0), 0.36);
      }

      gl_FragColor = vec4(col, base.a);
    }
  `;

  const FS_LINE = `
    precision highp float;
    uniform vec4 uColor;
    void main() {
      gl_FragColor = uColor;
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Error compilando shader WebGL: ' + log);
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error('Error enlazando programa WebGL: ' + log);
    }
    return p;
  }

  function parseHexColor(hex) {
    const clean = String(hex || '#9aa89f').replace('#', '');
    const full =
      clean.length === 3
        ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
        : clean;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return [154, 168, 159, 255];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }

  let sharedMeshPromise = null;

  async function loadMesh(onProgress) {
    if (sharedMeshPromise) {
      if (onProgress) onProgress(100, 'Cartografía WebGL en memoria.');
      return sharedMeshPromise;
    }

    sharedMeshPromise = (async () => {
      const report = (pct, msg) => {
        if (typeof onProgress === 'function') onProgress(pct, msg);
      };

      report(8, 'Consultando estado de la cartografía MINVU de alta resolución…');

      // Poll status while server downloads & triangulates high-res MINVU boundaries
      let ready = false;
      for (let attempt = 0; attempt < 90; attempt++) {
        const stRes = await fetch('/api/dpa-status', { cache: 'no-store' });
        if (!stRes.ok) throw new Error('Estado cartográfico no disponible');
        const st = await stRes.json();
        if (st.state === 'ready') {
          report(78, 'Recibiendo malla binaria de 345 comunas…');
          ready = true;
          break;
        }
        if (st.state === 'error') {
          throw new Error(st.error || st.message || 'Error al cargar límites MINVU');
        }
        const scaled = Math.min(72, Math.max(10, Math.round((st.progress || 15) * 0.72)));
        report(scaled, st.message || 'Preparando polígonos comunales de alta resolución…');
        await new Promise((r) => setTimeout(r, 700));
      }

      if (!ready) {
        report(75, 'Descargando malla cartográfica de alta resolución…');
      }

      const binRes = await fetch('/api/dpa-webgl');
      if (!binRes.ok) {
        throw new Error('No se pudo descargar la malla cartográfica WebGL');
      }

      report(86, 'Desempaquetando vértices y triángulos en memoria GPU…');
      const buf = await binRes.arrayBuffer();
      const view = new DataView(buf);
      const magic = view.getUint32(0, true);
      if (magic !== 0x31415044) throw new Error('Formato de malla inválido');
      const headerLen = view.getUint32(4, true);

      const headerStr = new TextDecoder('utf-8')
        .decode(new Uint8Array(buf, 8, headerLen))
        .replace(/\0+$/, '');
      const header = JSON.parse(headerStr);

      let offset = 8 + headerLen;
      const vertBytes = header.totalVerts * 3 * 4;
      const triBytes = header.totalTriIndices * 4;
      const ringBytes = header.totalRings * 4;

      const vertices = new Float32Array(buf, offset, header.totalVerts * 3);
      offset += vertBytes;
      const triIndices = new Uint32Array(buf, offset, header.totalTriIndices);
      offset += triBytes;
      const ringLens = new Uint32Array(buf, offset, header.totalRings);

      report(94, 'Construyendo trazado vectorial de costas y deslindes…');

      // Build line segment indices from ring lengths (2 indices per edge)
      const lineIndices = new Uint32Array(header.totalVerts * 2);
      const comunaLineMeta = new Array(header.comunas.length);
      let lineCursor = 0;

      for (let c = 0; c < header.comunas.length; c++) {
        const meta = header.comunas[c];
        const lineStart = lineCursor;
        let vCursor = meta.vo;
        for (let r = 0; r < meta.rc; r++) {
          const rLen = ringLens[meta.ro + r];
          for (let i = 0; i < rLen; i++) {
            const a = vCursor + i;
            const b = vCursor + ((i + 1) % rLen);
            lineIndices[lineCursor++] = a;
            lineIndices[lineCursor++] = b;
          }
          vCursor += rLen;
        }
        comunaLineMeta[c] = {
          lineOffset: lineStart,
          lineCount: lineCursor - lineStart,
        };
      }

      const byCut = new Map();
      const byIndex = new Array(header.comunas.length);
      for (let i = 0; i < header.comunas.length; i++) {
        const m = header.comunas[i];
        const rec = {
          index: i,
          id: m.id,
          bbox: m.b,
          vo: m.vo,
          vc: m.vc,
          to: m.to,
          tc: m.tc,
          lo: comunaLineMeta[i].lineOffset,
          lc: comunaLineMeta[i].lineCount,
        };
        byCut.set(m.id, rec);
        byIndex[i] = rec;
      }

      report(100, 'Motor OpenGL / WebGL listo.');

      return {
        header,
        origin: header.origin,
        vertices,
        triIndices,
        lineIndices,
        comunas: byIndex,
        byCut,
        stats: {
          comunas: byIndex.length,
          vertices: header.totalVerts,
          triangles: Math.round(header.totalTriIndices / 3),
        },
      };
    })().catch((err) => {
      sharedMeshPromise = null;
      throw err;
    });

    return sharedMeshPromise;
  }

  function create(canvas, mesh, options = {}) {
    const gl =
      canvas.getContext('webgl2', {
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      }) ||
      canvas.getContext('webgl', {
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });

    if (!gl) {
      throw new Error('Tu navegador no dispone de aceleración OpenGL / WebGL.');
    }

    const isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined' &&
      gl instanceof WebGL2RenderingContext;
    if (!isWebGL2) {
      const ext = gl.getExtension('OES_element_index_uint');
      if (!ext) {
        throw new Error('Extensión WebGL OES_element_index_uint no disponible.');
      }
    }

    const theme = options.theme || 'atlas';
    const oceanBase =
      theme === 'desk' ? [0.078, 0.141, 0.220] : [0.855, 0.906, 0.929];
    const oceanDeep =
      theme === 'desk' ? [0.055, 0.102, 0.165] : [0.788, 0.855, 0.890];
    const gridColor =
      theme === 'desk' ? [0.482, 0.839, 0.886] : [0.082, 0.435, 0.510];
    const borderColor =
      theme === 'desk'
        ? [0.07, 0.13, 0.21, 0.72]
        : [0.086, 0.149, 0.231, 0.36];
    const hoverBorderColor =
      theme === 'desk'
        ? [0.965, 0.847, 0.463, 0.96]
        : [0.082, 0.435, 0.510, 0.95];
    const selectedBorderColor =
      theme === 'desk'
        ? [0.965, 0.847, 0.463, 1.0]
        : [0.086, 0.149, 0.231, 1.0];

    const progBg = createProgram(gl, VS_BG, FS_BG);
    const progPoly = createProgram(gl, VS_POLY, FS_POLY);
    const progLine = createProgram(gl, VS_POLY, FS_LINE);

    // Full-screen quad for background
    const bgBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    // Upload high-res vertices, triangles, and border lines directly to GPU
    const vertBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);

    const triBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.triIndices, gl.STATIC_DRAW);

    const lineBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.lineIndices, gl.STATIC_DRAW);

    // 512x1 RGBA palette texture (1 texel per comuna)
    const paletteData = new Uint8Array(512 * 4);
    for (let i = 0; i < 512; i++) {
      paletteData[i * 4] = 152;
      paletteData[i * 4 + 1] = 178;
      paletteData[i * 4 + 2] = 166;
      paletteData[i * 4 + 3] = 255;
    }
    const paletteTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, paletteTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      512,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      paletteData
    );

    // 1x1 Offscreen FBO for GPU pixel-exact picking
    const pickTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, pickTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    const pickFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, pickFbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      pickTex,
      0
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // Uniform & attribute locations
    const bgLoc = {
      aPos: gl.getAttribLocation(progBg, 'aPos'),
      uCenter: gl.getUniformLocation(progBg, 'uCenter'),
      uHalfSize: gl.getUniformLocation(progBg, 'uHalfSize'),
      uOceanBase: gl.getUniformLocation(progBg, 'uOceanBase'),
      uOceanDeep: gl.getUniformLocation(progBg, 'uOceanDeep'),
      uGridColor: gl.getUniformLocation(progBg, 'uGridColor'),
      uOrigin: gl.getUniformLocation(progBg, 'uOrigin'),
    };
    const polyLoc = {
      aVert: gl.getAttribLocation(progPoly, 'aVert'),
      uCenter: gl.getUniformLocation(progPoly, 'uCenter'),
      uHalfSize: gl.getUniformLocation(progPoly, 'uHalfSize'),
      uOffsetNdc: gl.getUniformLocation(progPoly, 'uOffsetNdc'),
      uPalette: gl.getUniformLocation(progPoly, 'uPalette'),
      uHoverIdx: gl.getUniformLocation(progPoly, 'uHoverIdx'),
      uSelectedIdx: gl.getUniformLocation(progPoly, 'uSelectedIdx'),
      uPickMode: gl.getUniformLocation(progPoly, 'uPickMode'),
    };
    const lineLoc = {
      aVert: gl.getAttribLocation(progLine, 'aVert'),
      uCenter: gl.getUniformLocation(progLine, 'uCenter'),
      uHalfSize: gl.getUniformLocation(progLine, 'uHalfSize'),
      uOffsetNdc: gl.getUniformLocation(progLine, 'uOffsetNdc'),
      uColor: gl.getUniformLocation(progLine, 'uColor'),
    };

    // Camera state in normalized Mercator space
    let cx = 0.0;
    let cy = 0.55;
    let halfH = 2.85;
    let selectedIdx = -1;
    let hoverIdx = -1;
    let cssW = 1;
    let cssH = 1;
    let dpr = 1;
    let rafId = null;
    let anim = null;
    let destroyed = false;

    const reduceMotion =
      global.matchMedia &&
      global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function getHalfSize() {
      const aspect = Math.max(0.25, cssW / Math.max(1, cssH));
      return [halfH * aspect, halfH];
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      cssW = Math.max(1, Math.round(rect.width));
      cssH = Math.max(1, Math.round(rect.height));
      dpr = Math.min(global.devicePixelRatio || 1, 2.5);
      const pw = Math.max(1, Math.round(cssW * dpr));
      const ph = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      scheduleRender();
    }

    function screenToWorld(px, py) {
      const [hw, hh] = getHalfSize();
      const nx = (px / cssW) * 2 - 1;
      const ny = (py / cssH) * 2 - 1;
      return [cx + nx * hw, cy + ny * hh];
    }

    function worldToScreen(wx, wy) {
      const [hw, hh] = getHalfSize();
      return [
        ((wx - cx) / hw + 1) * 0.5 * cssW,
        ((wy - cy) / hh + 1) * 0.5 * cssH,
      ];
    }

    function worldToLonLat(wx, wy) {
      const mx = wx * mesh.origin[2] + mesh.origin[0];
      const my = wy * mesh.origin[2] + mesh.origin[1];
      const R = 6378137;
      const lon = (mx / R) * (180 / Math.PI);
      const lat = Math.atan(Math.sinh(-my / R)) * (180 / Math.PI);
      return [lon, lat];
    }

    const pickPixel = new Uint8Array(4);
    function pickAt(px, py) {
      if (destroyed || cssW <= 1 || cssH <= 1) return -1;
      const [wx, wy] = screenToWorld(px, py);
      const [hw, hh] = getHalfSize();
      const pixelHalfW = hw / cssW;
      const pixelHalfH = hh / cssH;

      gl.bindFramebuffer(gl.FRAMEBUFFER, pickFbo);
      gl.viewport(0, 0, 1, 1);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(progPoly);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertBuf);
      gl.enableVertexAttribArray(polyLoc.aVert);
      gl.vertexAttribPointer(polyLoc.aVert, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf);

      gl.uniform2f(polyLoc.uCenter, wx, wy);
      gl.uniform2f(polyLoc.uHalfSize, pixelHalfW, pixelHalfH);
      gl.uniform2f(polyLoc.uOffsetNdc, 0, 0);
      gl.uniform1f(polyLoc.uHoverIdx, -1);
      gl.uniform1f(polyLoc.uSelectedIdx, -1);
      gl.uniform1f(polyLoc.uPickMode, 1.0);

      gl.drawElements(gl.TRIANGLES, mesh.triIndices.length, gl.UNSIGNED_INT, 0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pickPixel);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      const code = pickPixel[0] + pickPixel[1] * 256;
      if (code === 0 || code - 1 >= mesh.comunas.length) return -1;
      return code - 1;
    }

    function drawThickComunaOutline(rec, color, thicknessPx) {
      const dx = (thicknessPx / Math.max(1, cssW)) * 2;
      const dy = (thicknessPx / Math.max(1, cssH)) * 2;
      const offsets = [
        [0, 0],
        [dx, 0],
        [-dx, 0],
        [0, dy],
        [0, -dy],
        [dx * 0.7, dy * 0.7],
        [-dx * 0.7, -dy * 0.7],
        [dx * 0.7, -dy * 0.7],
        [-dx * 0.7, dy * 0.7],
      ];
      gl.uniform4f(lineLoc.uColor, color[0], color[1], color[2], color[3]);
      for (let i = 0; i < offsets.length; i++) {
        gl.uniform2f(lineLoc.uOffsetNdc, offsets[i][0], offsets[i][1]);
        gl.drawElements(gl.LINES, rec.lc, gl.UNSIGNED_INT, rec.lo * 4);
      }
      gl.uniform2f(lineLoc.uOffsetNdc, 0, 0);
    }

    function renderFrame(now) {
      rafId = null;
      if (destroyed) return;

      if (anim) {
        const t = Math.min(1, (now - anim.start) / anim.duration);
        const ease = 1 - Math.pow(1 - t, 3);
        cx = anim.fromCx + (anim.toCx - anim.fromCx) * ease;
        cy = anim.fromCy + (anim.toCy - anim.fromCy) * ease;
        halfH = anim.fromH + (anim.toH - anim.fromH) * ease;
        if (t < 1) {
          scheduleRender();
        } else {
          anim = null;
        }
      }

      const [hw, hh] = getHalfSize();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);

      // 1. Cartographic ocean + Mercator graticule backdrop
      gl.disable(gl.BLEND);
      gl.useProgram(progBg);
      gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf);
      gl.enableVertexAttribArray(bgLoc.aPos);
      gl.vertexAttribPointer(bgLoc.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(bgLoc.uCenter, cx, cy);
      gl.uniform2f(bgLoc.uHalfSize, hw, hh);
      gl.uniform3f(bgLoc.uOceanBase, oceanBase[0], oceanBase[1], oceanBase[2]);
      gl.uniform3f(bgLoc.uOceanDeep, oceanDeep[0], oceanDeep[1], oceanDeep[2]);
      gl.uniform3f(bgLoc.uGridColor, gridColor[0], gridColor[1], gridColor[2]);
      gl.uniform3f(
        bgLoc.uOrigin,
        mesh.origin[0],
        mesh.origin[1],
        mesh.origin[2]
      );
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // 2. All 345 comunas filled in 1 GPU draw call
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(progPoly);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertBuf);
      gl.enableVertexAttribArray(polyLoc.aVert);
      gl.vertexAttribPointer(polyLoc.aVert, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triBuf);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, paletteTex);
      gl.uniform1i(polyLoc.uPalette, 0);
      gl.uniform2f(polyLoc.uCenter, cx, cy);
      gl.uniform2f(polyLoc.uHalfSize, hw, hh);
      gl.uniform2f(polyLoc.uOffsetNdc, 0, 0);
      gl.uniform1f(polyLoc.uHoverIdx, hoverIdx);
      gl.uniform1f(polyLoc.uSelectedIdx, selectedIdx);
      gl.uniform1f(polyLoc.uPickMode, 0.0);

      gl.drawElements(gl.TRIANGLES, mesh.triIndices.length, gl.UNSIGNED_INT, 0);

      // 3. Coastlines & comuna borders
      gl.useProgram(progLine);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertBuf);
      gl.enableVertexAttribArray(lineLoc.aVert);
      gl.vertexAttribPointer(lineLoc.aVert, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineBuf);
      gl.uniform2f(lineLoc.uCenter, cx, cy);
      gl.uniform2f(lineLoc.uHalfSize, hw, hh);
      gl.uniform2f(lineLoc.uOffsetNdc, 0, 0);

      const borderAlpha = Math.min(0.75, Math.max(0.24, 0.55 - halfH * 0.08));
      gl.uniform4f(
        lineLoc.uColor,
        borderColor[0],
        borderColor[1],
        borderColor[2],
        borderAlpha
      );
      gl.drawElements(gl.LINES, mesh.lineIndices.length, gl.UNSIGNED_INT, 0);

      // 4. Crisp hover highlight outline
      if (hoverIdx >= 0 && hoverIdx !== selectedIdx) {
        drawThickComunaOutline(mesh.comunas[hoverIdx], hoverBorderColor, 1.3);
      }

      // 5. Crisp selected comuna outline
      if (selectedIdx >= 0) {
        drawThickComunaOutline(
          mesh.comunas[selectedIdx],
          selectedBorderColor,
          1.9
        );
      }

      if (typeof options.onViewChange === 'function') {
        options.onViewChange();
      }
    }

    function scheduleRender() {
      if (rafId === null && !destroyed) {
        rafId = requestAnimationFrame(renderFrame);
      }
    }

    function flyTo(targetCx, targetCy, targetHalfH, animate = true) {
      const clampedH = Math.max(0.004, Math.min(5.2, targetHalfH));
      if (!animate || reduceMotion) {
        anim = null;
        cx = targetCx;
        cy = targetCy;
        halfH = clampedH;
        scheduleRender();
        return;
      }
      anim = {
        start: performance.now(),
        duration: 360,
        fromCx: cx,
        fromCy: cy,
        fromH: halfH,
        toCx: targetCx,
        toCy: targetCy,
        toH: clampedH,
      };
      scheduleRender();
    }

    function fitBbox(bbox, paddingFactor = 1.45, animate = true) {
      const [minX, minY, maxX, maxY] = bbox;
      const bw = Math.max(0.012, maxX - minX);
      const bh = Math.max(0.012, maxY - minY);
      const aspect = Math.max(0.25, cssW / Math.max(1, cssH));
      const neededH = Math.max(bh * 0.5, (bw * 0.5) / aspect) * paddingFactor;
      flyTo((minX + maxX) * 0.5, (minY + maxY) * 0.5, neededH, animate);
    }

    function fitContinentalChile(animate = true) {
      // Continental Chile extent from Arica to Cabo de Hornos
      fitBbox([-0.68, -2.18, 0.62, 3.48], 1.08, animate);
    }

    function focusComuna(cut, animate = true) {
      const rec = mesh.byCut.get(cut);
      if (!rec) return false;
      fitBbox(rec.bbox, 1.75, animate);
      return true;
    }

    function setSelected(cut) {
      const rec = mesh.byCut.get(cut);
      selectedIdx = rec ? rec.index : -1;
      scheduleRender();
    }

    function setColors(colorByCut) {
      for (let i = 0; i < mesh.comunas.length; i++) {
        const cut = mesh.comunas[i].id;
        const rgba = parseHexColor(colorByCut[cut]);
        paletteData[i * 4] = rgba[0];
        paletteData[i * 4 + 1] = rgba[1];
        paletteData[i * 4 + 2] = rgba[2];
        paletteData[i * 4 + 3] = rgba[3];
      }
      gl.bindTexture(gl.TEXTURE_2D, paletteTex);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        512,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        paletteData
      );
      scheduleRender();
    }

    function zoomBy(factor, anchorPx, anchorPy) {
      anim = null;
      const nextH = Math.max(0.004, Math.min(5.2, halfH * factor));
      if (anchorPx != null && anchorPy != null) {
        const [wx, wy] = screenToWorld(anchorPx, anchorPy);
        const ratio = nextH / halfH;
        cx = wx - (wx - cx) * ratio;
        cy = wy - (wy - cy) * ratio;
      }
      halfH = nextH;
      scheduleRender();
    }

    // Pointer interaction (pan, wheel zoom, pinch zoom, hover, click)
    let pointers = new Map();
    let dragStart = null;
    let moved = false;
    let lastPinchDist = null;
    let hoverRaf = null;
    let pendingHover = null;

    function localXY(e) {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    }

    function handleHoverCheck() {
      hoverRaf = null;
      if (!pendingHover || destroyed) return;
      const [px, py, clientX, clientY] = pendingHover;
      pendingHover = null;
      const idx = pickAt(px, py);
      if (idx !== hoverIdx) {
        hoverIdx = idx;
        canvas.style.cursor = idx >= 0 ? 'pointer' : 'grab';
        scheduleRender();
      }
      if (typeof options.onHover === 'function') {
        const [wx, wy] = screenToWorld(px, py);
        const [lon, lat] = worldToLonLat(wx, wy);
        options.onHover(
          idx >= 0 ? mesh.comunas[idx].id : null,
          px,
          py,
          lon,
          lat,
          clientX,
          clientY
        );
      }
    }

    const onPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      canvas.setPointerCapture(e.pointerId);
      const [px, py] = localXY(e);
      pointers.set(e.pointerId, [px, py]);
      if (pointers.size === 1) {
        anim = null;
        moved = false;
        dragStart = { px, py, cx, cy };
        canvas.style.cursor = 'grabbing';
      } else if (pointers.size === 2) {
        const pts = [...pointers.values()];
        lastPinchDist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      }
    };

    const onPointerMove = (e) => {
      const [px, py] = localXY(e);
      if (pointers.has(e.pointerId)) {
        pointers.set(e.pointerId, [px, py]);
        if (pointers.size === 2) {
          const pts = [...pointers.values()];
          const dist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
          if (lastPinchDist && dist > 10) {
            const midX = (pts[0][0] + pts[1][0]) * 0.5;
            const midY = (pts[0][1] + pts[1][1]) * 0.5;
            zoomBy(lastPinchDist / dist, midX, midY);
          }
          lastPinchDist = dist;
          moved = true;
          return;
        }
        if (dragStart) {
          const dx = px - dragStart.px;
          const dy = py - dragStart.py;
          if (Math.hypot(dx, dy) > 4) moved = true;
          const [hw, hh] = getHalfSize();
          cx = dragStart.cx - (dx / cssW) * 2 * hw;
          cy = dragStart.cy - (dy / cssH) * 2 * hh;
          scheduleRender();
          return;
        }
      }
      pendingHover = [px, py, e.clientX, e.clientY];
      if (!hoverRaf) hoverRaf = requestAnimationFrame(handleHoverCheck);
    };

    const onPointerUp = (e) => {
      const wasSingle = pointers.size === 1 && !moved;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinchDist = null;
      if (pointers.size === 0) {
        dragStart = null;
        canvas.style.cursor = hoverIdx >= 0 ? 'pointer' : 'grab';
      }
      if (wasSingle) {
        const [px, py] = localXY(e);
        const idx = pickAt(px, py);
        if (idx >= 0 && typeof options.onSelect === 'function') {
          options.onSelect(mesh.comunas[idx].id);
        }
      }
    };

    const onPointerLeave = () => {
      if (hoverIdx !== -1) {
        hoverIdx = -1;
        scheduleRender();
      }
      if (typeof options.onHover === 'function') {
        options.onHover(null, 0, 0, null, null, 0, 0);
      }
    };

    const onWheel = (e) => {
      e.preventDefault();
      const [px, py] = localXY(e);
      const factor = e.deltaY > 0 ? 1.22 : 1 / 1.22;
      zoomBy(factor, px, py);
    };

    const onDblClick = (e) => {
      const [px, py] = localXY(e);
      zoomBy(0.55, px, py);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resize())
        : null;
    if (ro) ro.observe(canvas);
    else global.addEventListener('resize', resize);

    resize();
    fitContinentalChile(false);

    return {
      isWebGL2,
      resize,
      setColors,
      setSelected,
      focusComuna,
      fitContinentalChile,
      zoomBy,
      getComunaCenterScreen(cut) {
        const rec = mesh.byCut.get(cut);
        if (!rec) return null;
        const [minX, minY, maxX, maxY] = rec.bbox;
        return worldToScreen((minX + maxX) * 0.5, (minY + maxY) * 0.5);
      },
      lonLatToScreen(lon, lat) {
        const a = Math.PI / 180;
        const mx = 6378137 * a * lon;
        const clampedLat = Math.max(-85, Math.min(85, lat));
        const my = -6378137 * Math.asinh(Math.tan(a * clampedLat));
        const origin = mesh.origin || [-7903683.8463, 4163881.1441, 1000];
        const wx = (mx - origin[0]) / origin[2];
        const wy = (my - origin[1]) / origin[2];
        return worldToScreen(wx, wy);
      },
      destroy() {
        destroyed = true;
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (hoverRaf !== null) cancelAnimationFrame(hoverRaf);
        if (ro) ro.disconnect();
        else global.removeEventListener('resize', resize);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('dblclick', onDblClick);
      },
    };
  }

  global.ObservatorioMap = { loadMesh, create };
})(window);
