import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import { env } from './config/env.js';
import { openDatabase } from './db/client.js';
import { seedDatabase } from './db/seed.js';
import { createPhotoUpload } from './middleware/upload.js';
import { createHealthRouter, createPublicRouter } from './routes/public.js';
import { createAdmissionsRouter } from './routes/admissions.js';
import { createEnquiriesRouter } from './routes/enquiries.js';
import { createAuthRouter } from './routes/auth.js';
import { createDashboardRouter } from './routes/dashboard.js';

export function createApp(options = {}) {
  const dbPath = options.dbPath || env.dbPath;
  const uploadDir = options.uploadDir || env.uploadDir;

  const db = openDatabase(dbPath);
  seedDatabase(db);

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
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/uploads', express.static(uploadDir));

  const upload = createPhotoUpload(uploadDir);

  app.use('/api', createHealthRouter(db));
  app.use('/api', createPublicRouter(db));
  app.use('/api/admissions', createAdmissionsRouter(db, upload, uploadDir));
  app.use('/api/enquiries', createEnquiriesRouter(db));
  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/dashboard', createDashboardRouter(db));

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

  return { app, db };
}
