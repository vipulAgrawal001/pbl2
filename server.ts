import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import dotenv from 'dotenv';
import { WebSocketServer } from 'ws';
import { getDb } from './src/server/db.ts';
import { seedDatabase } from './src/server/seed.ts';
import { apiRouter } from './src/server/routes.ts';
import { attachDispatchWebSocket } from './src/server/realtime.ts';

dotenv.config();

async function startServer() {
  // Initialize SQLite relational schema and idempotent sample hospital data
  getDb();
  seedDatabase();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers (iframe-safe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'smartcare-ai' });
  });

  app.use('/api', apiRouter);

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/dispatch' });
  attachDispatchWebSocket(wss);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SmartCare AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SmartCare AI server:', err);
  process.exit(1);
});
