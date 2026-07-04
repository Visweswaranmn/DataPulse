import type { Request, Response } from 'express';
import asyncHandler from '../utils/asyncHandler';
import { successResponse } from '../utils/apiResponse';
import * as searchService from '../services/search.service';

// GET /api/search?q=...
// Cross-entity search — reports, uploads, team members, dataset entities
// (products/customers found in report chart data), and tenants (super-admin
// only). Settings/navigation results are resolved entirely client-side
// (they're a static list of app pages, not database records).
export const search = asyncHandler(async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const results = await searchService.globalSearch(req.user!.tenantId, !!req.user!.isSuperAdmin, q);
  successResponse(res, 'Search results', results);
});
