import { v2 as cloudinary } from 'cloudinary';
import fs   from 'fs';
import path from 'path';
import logger from '../utils/logger';

// ── Detect dev mode (no real Cloudinary creds configured) ─────────

export const isLocalStorage = (): boolean =>
  !process.env.CLOUDINARY_CLOUD_NAME ||
  process.env.CLOUDINARY_CLOUD_NAME === 'your_cloud_name' ||
  process.env.USE_LOCAL_STORAGE === 'true';

// ── Cloudinary client singleton ────────────────────────────────────

let configured = false;

const ensureConfigured = (): typeof cloudinary => {
  if (!configured) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key:    process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure:     true,
    });
    configured = true;
  }
  return cloudinary;
};

export const getCloudinary = ensureConfigured;

// ── Local storage helpers (dev fallback) ──────────────────────────

const LOCAL_DIR = path.join(process.cwd(), 'uploads');

const ensureLocalDir = (subdir: string): string => {
  const dir = path.join(LOCAL_DIR, subdir);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const localUrl = (key: string): string => {
  const port = process.env.PORT || 5000;
  return `http://localhost:${port}/uploads/${key}`;
};

// ── Unified upload interface (same shape used by upload.service.ts) ─

export interface UploadResult {
  key: string;   // Cloudinary public_id (or relative local path)
  url: string;   // Public/secure URL
}

/**
 * Uploads a CSV/XLS/XLSX buffer as a Cloudinary "raw" resource (non-image file).
 * `key` becomes the Cloudinary public_id, e.g. "uploads/{tenantId}/{uuid}.csv".
 */
export const uploadFile = async (
  buffer:    Buffer,
  key:       string,
  _mimeType: string  // unused — Cloudinary infers content type for raw uploads; kept for interface parity with the old S3 signature
): Promise<UploadResult> => {
  if (isLocalStorage()) {
    const parts = key.split('/');
    const dir   = ensureLocalDir(parts.slice(0, -1).join('/'));
    const file  = parts[parts.length - 1];
    fs.writeFileSync(path.join(dir, file), buffer);
    logger.info(`LOCAL upload: uploads/${key}`);
    return { key, url: localUrl(key) };
  }

  const cl = ensureConfigured();

  return new Promise<UploadResult>((resolve, reject) => {
    const stream = cl.uploader.upload_stream(
      {
        public_id:     key,
        resource_type: 'raw',   // CSV/XLS are not images — store as raw files
        overwrite:     true,
      },
      (err, result) => {
        if (err || !result) {
          reject(err ?? new Error('Cloudinary upload failed with no result'));
          return;
        }
        logger.info(`Cloudinary upload: ${result.secure_url}`);
        resolve({ key: result.public_id, url: result.secure_url });
      }
    );
    stream.end(buffer);
  });
};

export const deleteFile = async (key: string): Promise<void> => {
  if (isLocalStorage()) {
    const filePath = path.join(LOCAL_DIR, key);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return;
  }

  const cl = ensureConfigured();
  await cl.uploader.destroy(key, { resource_type: 'raw' });
};

/** Read a stored object back into memory — used by the analytics engine to re-parse CSVs */
export const downloadFile = async (key: string): Promise<Buffer> => {
  if (isLocalStorage()) {
    const filePath = path.join(LOCAL_DIR, key);
    if (!fs.existsSync(filePath)) {
      throw Object.assign(new Error('File not found in local storage'), { statusCode: 404 });
    }
    return fs.readFileSync(filePath);
  }

  const cl  = ensureConfigured();
  const url = cl.url(key, { resource_type: 'raw', secure: true });

  const res = await fetch(url);
  if (!res.ok) {
    throw Object.assign(new Error('File not found in Cloudinary'), { statusCode: 404 });
  }
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
};

/**
 * Cloudinary raw-resource URLs are stable/public by default (unlike S3 presigned
 * URLs), so this just returns the canonical delivery URL. Pass `signed: true` via
 * Cloudinary config if the bucket needs private/authenticated delivery later.
 */
export const getPresignedUrl = (key: string): string => {
  if (isLocalStorage()) return localUrl(key);

  const cl = ensureConfigured();
  return cl.url(key, { resource_type: 'raw', secure: true });
};
