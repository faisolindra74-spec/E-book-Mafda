import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { ensureSeeded } from './src/db/seed.ts';
import { authRouter } from './src/server/routes/auth.ts';
import { adminRouter } from './src/server/routes/admin.ts';
import { ebooksRouter } from './src/server/routes/ebooks.ts';
import { learningRouter } from './src/server/routes/learning.ts';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Lazy idempotent database seed on first API call (no eager startup DB probe)
  app.use('/api', async (_req, res, next) => {
    try {
      await ensureSeeded();
      return next();
    } catch (err) {
      console.error('Database initialization error:', err);
      return res.status(503).json({
        error: 'Database sedang menyiapkan koneksi. Silakan muat ulang sesaat lagi.',
      });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'E-Book MA Mafatihul Huda Cipari Cilacap' });
  });

  app.use('/api', authRouter);
  app.use('/api', adminRouter);
  app.use('/api', ebooksRouter);
  app.use('/api', learningRouter);

  // Explicit JSON 404 handler for unknown API paths (never return HTML for /api/*)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`E-Book MA Mafatihul Huda server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
