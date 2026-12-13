import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';

const ALLOWED_MIME = new Map([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

export function createPhotoUpload(uploadDir) {
  fs.mkdirSync(uploadDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME.get(file.mimetype) || '.jpg';
      cb(null, `student-${crypto.randomUUID()}${ext}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: 3 * 1024 * 1024 }, // 3 MB max
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME.has(file.mimetype)) {
        return cb(new Error('Only JPG, PNG or WebP images are allowed'));
      }
      return cb(null, true);
    },
  });
}

export function removeUploadedFile(uploadDir, photoUrl) {
  if (!photoUrl || !photoUrl.startsWith('/uploads/')) return;
  const target = path.join(uploadDir, path.basename(photoUrl));
  fs.unlink(target, () => {});
}
