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
  const allowedOrigins = String(options.corsOrigin || env.corsOrigin)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));
  app.use(cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return cb(null, true);
      }
      return cb(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
  }));
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createHealthRouter(pool));
  app.use('/api', createPublicRouter(pool));
  app.use('/api', createProgressCardRouter(pool));
  app.use('/api/auth', createAuthRouter(pool, upload, photoService));
  app.use('/api/admin', createAdminRouter(pool));
  app.use('/api/master', createMasterRouter(pool));
  app.use('/api/portal', createPortalRouter(pool));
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
