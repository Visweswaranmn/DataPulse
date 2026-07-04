import { v4 as uuidv4 }     from 'uuid';
import path                  from 'path';
import Upload                from '../models/Upload.model';
import { uploadFile, deleteFile, getPresignedUrl } from '../config/cloudinary';
import { parseCsvBuffer }    from './csv.service';
import { cache }             from '../config/redis';
import { incrementUploadUsage } from '../middleware/billing.middleware';
import { recordAuditLog }    from './audit.service';
import { appEvents, APP_EVENTS } from '../utils/events';
import logger                from '../utils/logger';

// ── Constants ─────────────────────────────────────────────────────

const CACHE_TTL       = 60;               // 1 minute for list caches
const LIST_CACHE_KEY  = (tenantId: string) => `uploads:list:${tenantId}`;
const STATS_CACHE_KEY = (tenantId: string) => `uploads:stats:${tenantId}`;
const STATS_CACHE_TTL = 120;              // 2 minutes — dashboard aggregate

// ── Types ─────────────────────────────────────────────────────────

export interface UploadFileInput {
  tenantId:    string;
  uploadedBy:  string;
  buffer:      Buffer;
  originalName: string;
  mimeType:    string;
  sizeBytes:   number;
}

export interface ListUploadsQuery {
  page?:   number;
  limit?:  number;
  status?: string;
}

// ── Helpers ───────────────────────────────────────────────────────

/**
 * Some browsers (and certain OS file pickers) send "application/octet-stream"
 * for Excel files instead of the correct OOXML MIME type.  We normalise by
 * file extension so the strict Upload-model enum never rejects a valid file.
 */
const normalizeMimeType = (mimeType: string, fileName: string): string => {
  if (mimeType === 'text/plain')                return 'text/csv';
  if (mimeType !== 'application/octet-stream')  return mimeType;

  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (ext === '.xls')  return 'application/vnd.ms-excel';
  return 'text/csv';
};

// ── Service methods ───────────────────────────────────────────────

export const uploadCsv = async (input: UploadFileInput) => {
  const { tenantId, uploadedBy, buffer, originalName, mimeType, sizeBytes } = input;

  // 1. Build a unique storage key scoped to the tenant.
  // NOTE: fields are still named s3Key/s3Url on the Upload model for schema
  // stability — they now hold the Cloudinary public_id / secure_url instead
  // of an S3 object key, since storage moved from AWS S3 to Cloudinary.
  const ext       = path.extname(originalName).toLowerCase() || '.csv';
  const storedName = `${uuidv4()}${ext}`;
  const s3Key      = `uploads/${tenantId}/${storedName}`;

  // 2. Create Upload record immediately (status: pending) so the client gets an id
  const upload = await Upload.create({
    tenantId,
    uploadedBy,
    originalName,
    storedName,
    s3Key,
    s3Url:         '',
    mimeType:      normalizeMimeType(mimeType, originalName),
    fileSizeBytes: sizeBytes,
    status:        'processing',
  });

  try {
    // 3. Push to Cloudinary (or local disk in dev)
    const { url } = await uploadFile(buffer, s3Key, mimeType);
    upload.s3Url  = url;

    // 4. Parse file (CSV or XLSX) to extract schema metadata
    const parsed       = await parseCsvBuffer(buffer, originalName);
    upload.rowCount    = parsed.rowCount;
    upload.columnCount = parsed.columnCount;
    upload.columns     = parsed.columns;
    upload.status      = 'completed';

    await upload.save();
    await cache.del(LIST_CACHE_KEY(tenantId), STATS_CACHE_KEY(tenantId));
    await incrementUploadUsage(tenantId);

    logger.info(`Upload completed: ${upload._id} (${parsed.rowCount} rows, ${parsed.columnCount} cols)`);
    appEvents.emit(APP_EVENTS.UPLOAD_STATUS, { tenantId, uploadId: upload._id.toString(), status: 'completed' });

    void recordAuditLog({
      tenantId, actorId: uploadedBy, action: 'upload.created',
      targetType: 'Upload', targetId: upload._id.toString(),
      metadata: { originalName, rows: parsed.rowCount, columns: parsed.columnCount },
    });

    return { upload, preview: parsed.preview };
  } catch (err) {
    // Mark as failed; preserve whatever we have
    upload.status       = 'failed';
    upload.errorMessage = err instanceof Error ? err.message : 'Upload failed';
    await upload.save();
    appEvents.emit(APP_EVENTS.UPLOAD_STATUS, { tenantId, uploadId: upload._id.toString(), status: 'failed' });
    throw err;
  }
};

export const listUploads = async (tenantId: string, query: ListUploadsQuery = {}) => {
  const page  = Math.max(1, query.page  ?? 1);
  const limit = Math.min(50, Math.max(1, query.limit ?? 20));
  const skip  = (page - 1) * limit;

  // Only cache page-1, no-filter requests to keep it simple
  const useCache = page === 1 && !query.status;
  if (useCache) {
    const cached = await cache.get(LIST_CACHE_KEY(tenantId));
    if (cached) return JSON.parse(cached);
  }

  const filter: Record<string, unknown> = { tenantId };
  if (query.status) filter.status = query.status;

  const [uploads, total] = await Promise.all([
    Upload.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('uploadedBy', 'fullName email')
      .lean(),
    Upload.countDocuments(filter),
  ]);

  const result = {
    uploads,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  };

  if (useCache) await cache.set(LIST_CACHE_KEY(tenantId), JSON.stringify(result), CACHE_TTL);

  return result;
};

export const getUpload = async (uploadId: string, tenantId: string): Promise<Record<string, unknown>> => {
  const upload = await Upload.findOne({ _id: uploadId, tenantId })
    .populate('uploadedBy', 'fullName email')
    .lean();

  if (!upload) throw Object.assign(new Error('Upload not found'), { statusCode: 404 });

  // Refresh presigned URL on every single-get so it's never stale
  return {
    ...upload,
    s3Url: getPresignedUrl(upload.s3Key),
  };
};

export const deleteUpload = async (uploadId: string, tenantId: string, requestingUserId: string) => {
  const upload = await Upload.findOne({ _id: uploadId, tenantId });
  if (!upload) throw Object.assign(new Error('Upload not found'), { statusCode: 404 });

  // Editors can delete their own uploads; admins can delete any
  // (admin vs editor enforcement happens at route level via requirePermission)
  if (upload.uploadedBy.toString() !== requestingUserId) {
    // Check done in controller after role check — service just deletes
  }

  // Remove from S3 / local disk
  try {
    await deleteFile(upload.s3Key);
  } catch (err) {
    logger.warn(`Could not delete file from storage: ${upload.s3Key}`, { err });
  }

  await Upload.deleteOne({ _id: uploadId });
  await cache.del(LIST_CACHE_KEY(tenantId), STATS_CACHE_KEY(tenantId));

  await recordAuditLog({
    tenantId, actorId: requestingUserId, action: 'upload.deleted',
    targetType: 'Upload', targetId: uploadId,
    metadata: { originalName: upload.originalName },
  });

  return { deleted: true, uploadId };
};

export const getUploadStats = async (tenantId: string) => {
  const cached = await cache.get(STATS_CACHE_KEY(tenantId));
  if (cached) return JSON.parse(cached);

  const { Types } = await import('mongoose');
  const stats = await Upload.aggregate([
    { $match: { tenantId: new Types.ObjectId(tenantId) } },
    {
      $group: {
        _id:            null,
        totalUploads:   { $sum: 1 },
        totalRows:      { $sum: '$rowCount' },
        totalSizeBytes: { $sum: '$fileSizeBytes' },
        completed:      { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        failed:         { $sum: { $cond: [{ $eq: ['$status', 'failed'] },    1, 0] } },
      },
    },
  ]);

  const result = stats[0] ?? {
    totalUploads: 0, totalRows: 0, totalSizeBytes: 0, completed: 0, failed: 0,
  };

  await cache.set(STATS_CACHE_KEY(tenantId), JSON.stringify(result), STATS_CACHE_TTL);
  return result;
};
