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
  '/metadata.json',
]);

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

app.use(
  express.static(ROOT_DIR, {
    dotfiles: 'deny',
    index: 'index.html',
  })
);

app.listen(PORT, HOST, () => {
  console.log(`Pulso territorial listening on http://${HOST}:${PORT}`);
});
