import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import { env } from './config/env.js';
import { createPool } from './db/pool.js';
import { createCloudinaryService } from './services/cloudinary.js';
import { createPhotoUpload } from './middleware/upload.js';
import { createHealthRouter, createPublicRouter } from './routes/public.js';
import { createAuthRouter } from './routes/auth.js';
import { createAdminRouter } from './routes/admin.js';
import { createMasterRouter } from './routes/master.js';
import { createPortalRouter } from './routes/portal.js';
import { createEnquiriesRouter } from './routes/enquiries.js';
import { createProgressCardRouter } from './routes/progressCard.js';

export function createApp(options = {}) {
  const pool = options.pool || createPool();
  const photoService = options.photoService || createCloudinaryService();
  const upload = createPhotoUpload();

  const app = express();
  app.set('trust proxy', 1);

  const normalizeOrigin = (val) => String(val || '').trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');
  const allowedOrigins = new Set([
    'https://rockrajeshacademy.vercel.app',
    'http://localhost:5173',
    ...String(options.corsOrigin || env.corsOrigin)
      .split(',')
      .map(normalizeOrigin)
      .filter(Boolean),
  ]);

  const corsOptions = {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      const cleanOrigin = normalizeOrigin(origin);
      const isVercelPreview = /^https:\/\/rockrajeshacademy(-[a-z0-9-]+)?\.vercel\.app$/i.test(cleanOrigin);
      const isLocalDev = !env.isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin);
      if (allowedOrigins.has('*') || allowedOrigins.has(cleanOrigin) || isVercelPreview || isLocalDev) {
        return cb(null, true);
      }
      return cb(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));
  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => {
    res.json({
      ok: true,
      service: 'rock-rajesh-academy-api',
      status: 'running',
      health: '/api/health',
      ping: '/api/ping',
    });
  });

  app.use('/api', createHealthRouter(pool));
  app.use('/api', createPublicRouter(pool));
  app.use('/api', createProgressCardRouter(pool));
  app.use('/api/auth', createAuthRouter(pool, upload, photoService));
  app.use('/api/admin', createAdminRouter(pool, upload, photoService));
  app.use('/api/master', createMasterRouter(pool, upload, photoService));
  app.use('/api/portal', createPortalRouter(pool, upload, photoService));
  app.use('/api/enquiries', createEnquiriesRouter(pool));

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ error: err.message });
    }
    if (err?.message) {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Internal server error' });
  });

  return { app, pool };
}
