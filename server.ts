import 'dotenv/config';
import express, { type Express } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { attachMultiplayerWebSocket, multiplayerHub } from './server/multiplayer.js';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const ROOT_DIR = process.cwd();

export function createApiApp(): Express {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      engine: 'CRAZYFOOTBALL Multiplayer & Arcade Football Engine',
    });
  });

  app.get('/api/multiplayer/status', (_req, res) => {
    res.json({
      online: true,
      ...multiplayerHub.getStats(),
    });
  });

  app.get('/api/multiplayer/leaderboard', (req, res) => {
    const callsign = typeof req.query.callsign === 'string' ? req.query.callsign : undefined;
    res.json(multiplayerHub.getLeaderboard(callsign));
  });

  app.post('/api/multiplayer/redeem-code', (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!code.trim()) {
      res.status(400).json({ ok: false, error: 'Reward code is required.' });
      return;
    }
    const result = multiplayerHub.redeemMonthlyCode(code);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/multiplayer/rooms', (_req, res) => {
    res.json({ rooms: multiplayerHub.getPublicRooms() });
  });

  return app;
}

async function startServer() {
  const app = createApiApp();

  app.use((req, res, next) => {
    if (req.path === '/sw.js' || req.path === '/' || req.path === '/index.html') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  // Explicitly serve self-unregistering service worker to purge any client caches on iOS
  app.get('/sw.js', (_req, res) => {
    res
      .status(200)
      .set({
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'Pragma': 'no-cache',
      })
      .send(`// Self-unregistering service worker
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});
self.addEventListener('fetch', (e) => e.respondWith(fetch(e.request)));
`);
  });

  if (!IS_PROD && fs.existsSync(path.join(ROOT_DIR, 'index.html'))) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      appType: 'custom',
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.environments.client.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        let safeCode = result.code
          .replace(
            /const createWebSocketModuleRunnerTransport\s*=\s*\([^)]*\)\s*=>\s*\{[\s\S]*?\n\};/m,
            'const createWebSocketModuleRunnerTransport = () => ({ connect: async () => {}, disconnect: async () => {}, send: () => {} });'
          )
          .replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
            '/* Vite HMR WebSocket disabled */'
          )
          .replaceAll('location.reload()', '/* reload prevented */')
          .replaceAll('pageReload()', '/* reload prevented */')
          .replace('const enableOverlay = true;', 'const enableOverlay = false;');
        res
          .status(200)
          .set({
            'Content-Type': 'application/javascript',
            'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
          })
          .end(safeCode);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const htmlPath = path.join(ROOT_DIR, 'index.html');
        let html = fs.readFileSync(htmlPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({
          'Content-Type': 'text/html',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        }).end(html);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      },
    }));
    app.use((_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  attachMultiplayerWebSocket(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CRAZYFOOTBALL server listening on http://0.0.0.0:${PORT}`);
  });
}

const entryArg = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (entryArg.endsWith('server.ts') || entryArg.endsWith('server.js')) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
