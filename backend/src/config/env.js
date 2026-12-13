import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

export const env = {
  port: Number(process.env.PORT) || 5000,
  jwtSecret: process.env.JWT_SECRET || 'dev-rock-rajesh-secret-change-in-prod',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  dbPath: process.env.DB_PATH === ':memory:'
    ? ':memory:'
    : path.resolve(rootDir, process.env.DB_PATH || './data/academy.db'),
  uploadDir: path.resolve(rootDir, process.env.UPLOAD_DIR || './uploads'),
};
