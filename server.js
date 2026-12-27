const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

const BLOCKED_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/bun.lock',
  '/metadata.json',
  '/firestore.rules',
  '/firebase-blueprint.json',
  '/firebase-applet-config.json',
  '/security_spec.md',
  '/eslint.config.mjs',
]);

// Evita exponer archivos de configuración o servidor
app.use((req, res, next) => {
  const normalized = path.posix.normalize(req.path);
  if (
    BLOCKED_PATHS.has(normalized) ||
    normalized === '/node_modules' ||
    normalized.startsWith('/node_modules/')
  ) {
    return res.status(404).send('Not found');
  }
  next();
});

// Sirve exclusivamente los artefactos públicos de MapLibre GL JS (sin exponer node_modules)
app.use(
  '/vendor/maplibre-gl',
  express.static(path.join(ROOT_DIR, 'node_modules', 'maplibre-gl', 'dist'), {
    maxAge: '7d',
    dotfiles: 'deny',
  })
);

// Sirve archivos estáticos (incluidos /data/comunas.geojson, /data/indicadores.json, /data/contenido.json e imágenes)
app.use(
  express.static(ROOT_DIR, {
    dotfiles: 'deny',
    index: 'index.html',
    setHeaders(res, filePath) {
      if (filePath.endsWith('.geojson') || filePath.endsWith('.json')) {
        res.setHeader('Cache-Control', 'public, max-age=300');
      }
    },
  })
);

// Rutas editoriales limpias (recarga directa y enlaces compartibles)
const EDITORIAL_ROUTES = [
  '/',
  '/territorio',
  '/problematicas',
  '/problematica/:slug',
  '/datos',
  '/acerca',
];

app.get(EDITORIAL_ROUTES, (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'index.html'));
});

app.use((_req, res) => {
  res.status(404).sendFile(path.join(ROOT_DIR, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Observatorio Socioecológico de Chile escuchando en http://${HOST}:${PORT}`);
});
