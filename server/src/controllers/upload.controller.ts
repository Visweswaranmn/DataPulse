import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse } from '../utils/apiResponse';
import * as uploadService from '../services/upload.service';

// POST /api/uploads
// Body: multipart/form-data, field: "file"
export const uploadFile = asyncHandler(async (req: Request, res: Response) => {
  const file = req.file!;               // guaranteed by requireFile middleware

  const { upload, preview } = await uploadService.uploadCsv({
    tenantId:     req.user!.tenantId,
    uploadedBy:   req.user!.userId,
    buffer:       file.buffer,
    originalName: file.originalname,
    mimeType:     file.mimetype,
    sizeBytes:    file.size,
  });

  successResponse(
    res,
    `File uploaded — ${upload.rowCount} rows, ${upload.columnCount} columns`,
    { upload, preview },
    201
  );
});

// GET /api/uploads
export const listUploads = asyncHandler(async (req: Request, res: Response) => {
  const page   = Number(req.query.page)  || 1;
  const limit  = Number(req.query.limit) || 20;
  const status = req.query.status as string | undefined;

  const result = await uploadService.listUploads(req.user!.tenantId, { page, limit, status });
  successResponse(res, 'Uploads fetched', result);
});

// GET /api/uploads/stats
export const getUploadStats = asyncHandler(async (req: Request, res: Response) => {
  const stats = await uploadService.getUploadStats(req.user!.tenantId);
  successResponse(res, 'Upload stats fetched', { stats });
});

// GET /api/uploads/:id
export const getUpload = asyncHandler(async (req: Request, res: Response) => {
  const upload = await uploadService.getUpload(req.params.id, req.user!.tenantId);
  successResponse(res, 'Upload fetched', { upload });
});

// DELETE /api/uploads/:id
export const deleteUpload = asyncHandler(async (req: Request, res: Response) => {
  // Service handles ownership; editors can only delete their own files
  const result = await uploadService.deleteUpload(
    req.params.id,
    req.user!.tenantId,
    req.user!.userId
  );
  successResponse(res, 'Upload deleted', { result });
});
