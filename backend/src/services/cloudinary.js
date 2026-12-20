import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';

export function createCloudinaryService(config = env.cloudinary) {
  const configured = Boolean(config?.cloudName && config?.apiKey && config?.apiSecret);
  if (configured) {
    cloudinary.config({
      cloud_name: config.cloudName,
      api_key: config.apiKey,
      api_secret: config.apiSecret,
      secure: true,
    });
  }

  function folderFor(role, branchName) {
    const safeBranch = String(branchName || 'general').trim().replace(/\s+/g, '-');
    const roleFolder = role === 'master' ? 'masters' : 'students';
    return `rock-rajesh-academy/${roleFolder}/${safeBranch}`;
  }

  async function uploadPhoto(buffer, { role, branchName }) {
    if (!buffer) return { photoUrl: null, photoPublicId: null };
    if (!configured) {
      throw new Error('Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.');
    }

    const folder = folderFor(role, branchName);
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'image',
          transformation: [{ width: 900, height: 900, crop: 'limit', quality: 'auto' }],
        },
        (err, res) => {
          if (err) return reject(err);
          return resolve(res);
        }
      );
      stream.end(buffer);
    });

    return {
      photoUrl: result.secure_url,
      photoPublicId: result.public_id,
    };
  }

  async function deletePhoto(publicId) {
    if (!publicId || !configured) return;
    await cloudinary.uploader.destroy(publicId).catch(() => {});
  }

  return { uploadPhoto, deletePhoto, folderFor, configured };
}
