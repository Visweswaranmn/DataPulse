import type { Response } from 'express';

interface ApiResponseOptions<T> {
  res: Response;
  statusCode?: number;
  success: boolean;
  message: string;
  data?: T;
  meta?: Record<string, unknown>;
}

export const apiResponse = <T>({
  res,
  statusCode = 200,
  success,
  message,
  data,
  meta,
}: ApiResponseOptions<T>): Response => {
  return res.status(statusCode).json({
    success,
    message,
    ...(data !== undefined && { data }),
    ...(meta && { meta }),
    timestamp: new Date().toISOString(),
  });
};

export const successResponse = <T>(
  res: Response,
  message: string,
  data?: T,
  statusCode = 200
) => apiResponse({ res, statusCode, success: true, message, data });

export const errorResponse = (
  res: Response,
  message: string,
  statusCode = 400,
  data?: unknown
) => apiResponse({ res, statusCode, success: false, message, data });
