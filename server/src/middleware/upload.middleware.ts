import multer, { type FileFilterCallback } from 'multer';
import type { Request }                    from 'express';
import { errorResponse }                   from '../utils/apiResponse';
import type { RequestHandler }             from 'express';

// ── Constants ─────────────────────────────────────────────────────

export const MAX_FILE_SIZE_MB  = 25;
export const MAX_FILE_SIZE_B   = MAX_FILE_SIZE_MB * 1024 * 1024;

export const ALLOWED_MIME_TYPES = new Set([
  'text/csv',
  'application/vnd.ms-excel',                                               // .xls
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',      // .xlsx
  'text/plain',                                                              // .txt (some CSVs arrive as this)
]);

export const ALLOWED_EXTENSIONS = new Set(['.csv', '.xls', '.xlsx', '.txt']);

// ── File filter ───────────────────────────────────────────────────

const fileFilter = (
  _req:      Request,
  file:      Express.Multer.File,
  callback:  FileFilterCallback
): void => {
  const ext = '.' + file.originalname.split('.').pop()?.toLowerCase();

  if (ALLOWED_MIME_TYPES.has(file.mimetype) || ALLOWED_EXTENSIONS.has(ext)) {
    callback(null, true);
  } else {
    callback(
      new Error(`Invalid file type. Allowed: CSV, XLS, XLSX`) as unknown as null,
      false
    );
  }
};

// ── Multer instance — memory storage so buffer goes straight to S3 ─

const multerUpload = multer({
  storage:    multer.memoryStorage(),
  limits:     { fileSize: MAX_FILE_SIZE_B },
  fileFilter,
});

// ── Exported middleware ───────────────────────────────────────────

/** Accepts a single file on the "file" field; wraps multer errors into apiResponse format */
export const uploadSingle: RequestHandler = (req, res, next) => {
  multerUpload.single('file')(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        errorResponse(res, `File too large — maximum is ${MAX_FILE_SIZE_MB} MB`, 413);
        return;
      }
      errorResponse(res, `Upload error: ${err.message}`, 400);
      return;
    }

    // fileFilter rejection
    errorResponse(res, err.message || 'Invalid file', 400);
  });
};

/** Validates that a file was actually attached after multer runs */
export const requireFile: RequestHandler = (req, res, next) => {
  if (!req.file) {
    errorResponse(res, 'No file attached — send a CSV as multipart/form-data with field name "file"', 400);
    return;
  }
  next();
};
