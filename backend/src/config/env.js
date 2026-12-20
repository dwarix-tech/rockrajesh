import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

const PLACEHOLDERS = new Set(['your_cloud_name', 'your_api_key', 'your_api_secret']);

function cleanVal(v) {
  const s = String(v || '').trim();
  return s && !PLACEHOLDERS.has(s) ? s : '';
}

export function resolveCloudinaryConfig(sourceEnv = process.env) {
  let cloudName = cleanVal(sourceEnv.CLOUDINARY_CLOUD_NAME);
  let apiKey = cleanVal(sourceEnv.CLOUDINARY_API_KEY);
  let apiSecret = cleanVal(sourceEnv.CLOUDINARY_API_SECRET);

  const rawUrl = String(sourceEnv.CLOUDINARY_URL || '').trim();
  if (rawUrl && /^cloudinary:\/\//i.test(rawUrl)) {
    try {
      const parsed = new URL(rawUrl);
      const urlCloud = cleanVal(decodeURIComponent(parsed.hostname || ''));
      const urlKey = cleanVal(decodeURIComponent(parsed.username || ''));
      const urlSecret = cleanVal(decodeURIComponent(parsed.password || ''));
      if (urlCloud && urlKey && urlSecret) {
        cloudName = cloudName || urlCloud;
        apiKey = apiKey || urlKey;
        apiSecret = apiSecret || urlSecret;
      }
    } catch {
      // Ignore malformed CLOUDINARY_URL; explicit vars or missing config error will handle it
    }
  }

  return { cloudName, apiKey, apiSecret };
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT) || 5000,
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || '',
  databaseSsl: process.env.DATABASE_SSL === 'true',
  jwtSecret: process.env.JWT_SECRET || 'dev-rock-rajesh-secret-change-in-prod',
  cookieName: process.env.COOKIE_NAME || 'rra_session',
  cloudinary: resolveCloudinaryConfig(),
  seedAdmin: {
    name: process.env.SEED_ADMIN_NAME || 'Rock Rajesh Dance Master',
    mobile: process.env.SEED_ADMIN_MOBILE || '',
    email: process.env.SEED_ADMIN_EMAIL || '',
    password: process.env.SEED_ADMIN_PASSWORD || '',
  },
};
