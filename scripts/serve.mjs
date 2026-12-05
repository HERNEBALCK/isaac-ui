import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const assetPackFile = fileURLToPath(new URL('../../.local-testing/isaac-ui-preview-assets.zip', import.meta.url));
const assetPackUrl = '/isaac-ui-preview-assets.zip';
const port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.zip': 'application/zip',
  '.png': 'image/png', '.txt': 'text/plain; charset=utf-8',
};
const publicFiles = new Set([
  '/index.html', '/demo/demo.js', '/demo/demo.css', '/styles/isaac.css', '/js/isaac.js',
  '/README.md', '/SKILL.md', '/AI_USAGE.md', '/ATTRIBUTION.md', '/LICENSE',
  '/references/components.md', '/references/assets.md',
  '/assets/fonts/fusion-pixel-10px-monospaced-zh_hans.otf.woff2',
  '/assets/fonts/fusion-pixel-10px-monospaced-latin.otf.woff2',
  '/assets/fonts/FusionPixel-OFL.txt', '/assets/fonts/CREDITS.md',
  '/dist/isaac-ui-0.1.0-source.zip',
]);
const files = new Map();
let catalog;
try {
  if (!process.env.ISAAC_GAME_DIR) throw new Error('请在 Install 中设置 ISAAC_GAME_DIR。');
  const gameRoot = fs.realpathSync(process.env.ISAAC_GAME_DIR);
  const result = spawnSync(process.env.ISAAC_PYTHON || 'python', [
    path.join(root, 'scripts/index_assets.py'), gameRoot,
  ], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim());
  catalog = JSON.parse(result.stdout);
  if (fs.statSync(assetPackFile, { throwIfNoEntry: false })?.isFile()) catalog.assetPackUrl = assetPackUrl;
  for (const [relative, info] of Object.entries(catalog.files)) {
    files.set(String(info.id), { relative, gameRoot });
    info.url = '/game/' + info.id + '.png';
  }
} catch (error) {
  catalog = { error: error.message };
  console.error('Isaac UI:', error.message);
}
const body = JSON.stringify(catalog);

function serveFile(req, res, target, options = {}) {
  const { gameRoot, baseRoot = gameRoot || root } = options;
  fs.realpath(target, (error, real) => {
    if (error) return res.writeHead(404).end('Not found');
    const relative = path.relative(baseRoot, real);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      return res.writeHead(403).end('Forbidden');
    }
    fs.stat(real, (error, stat) => {
      if (error || !stat.isFile()) return res.writeHead(404).end('Not found');
      res.writeHead(200, {
        'Content-Type': options.type || types[path.extname(target)] || 'text/plain; charset=utf-8',
        'Content-Length': stat.size,
        'Cache-Control': gameRoot ? 'private, max-age=0, must-revalidate' : 'no-cache',
        ...(gameRoot ? { 'Last-Modified': stat.mtime.toUTCString() } : {}),
      });
      if (req.method === 'HEAD') return res.end();
      const source = fs.createReadStream(real);
      source.on('error', () => res.destroy());
      source.pipe(res);
    });
  });
}

http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { return res.writeHead(400).end(); }
  if (pathname === '/catalog.json') {
    res.writeHead(catalog.error ? 503 : 200, {
      'Content-Type': types['.json'], 'Cache-Control': 'no-store',
    });
    return res.end(req.method === 'HEAD' ? undefined : body);
  }
  if (pathname === assetPackUrl && catalog.assetPackUrl) {
    return serveFile(req, res, assetPackFile, { baseRoot: path.dirname(assetPackFile) });
  }
  const match = pathname.match(/^\/game\/(\d+)\.png$/);
  if (match && files.has(match[1])) {
    const { relative, gameRoot } = files.get(match[1]);
    return serveFile(req, res, path.join(gameRoot, relative), { gameRoot, type: types['.png'] });
  }
  if (pathname === '/') pathname = '/index.html';
  if (publicFiles.has(pathname)) return serveFile(req, res, path.join(root, '.' + pathname));
  res.writeHead(404).end('Not found');
}).listen(port, '127.0.0.1', () => console.log('Isaac UI: http://127.0.0.1:' + port));
