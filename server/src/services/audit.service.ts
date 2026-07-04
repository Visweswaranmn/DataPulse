import AuditLog, { type AuditAction, type AuditActorType } from '../models/AuditLog.model';
import logger from '../utils/logger';

export interface RecordAuditLogInput {
  tenantId:    string;
  actorId?:    string | null;
  actorType?:  AuditActorType;
  action:      AuditAction;
  targetType?: string;
  targetId?:   string;
  metadata?:   Record<string, unknown>;
}

/**
 * Fire-and-forget audit trail write. Never throws — a logging failure must
 * never roll back or block the action being audited, so errors are caught
 * and logged instead of propagated.
 */
export const recordAuditLog = async (input: RecordAuditLogInput): Promise<void> => {
  try {
    await AuditLog.create({
      tenantId:   input.tenantId,
      actorId:    input.actorId ?? null,
      actorType:  input.actorType ?? 'user',
      action:     input.action,
      targetType: input.targetType,
      targetId:   input.targetId,
      metadata:   input.metadata ?? {},
    });
  } catch (err) {
    logger.warn('Failed to write audit log', { action: input.action, tenantId: input.tenantId, err });
  }
};

export interface ListAuditLogsQuery {
  page?:     number;
  limit?:    number;
  action?:   string;
  actorId?:  string;
  fromDate?: string;
  toDate?:   string;
}

const buildFilter = (tenantId: string, query: ListAuditLogsQuery): Record<string, unknown> => {
  const filter: Record<string, unknown> = { tenantId };
  if (query.action)  filter.action  = query.action;
  if (query.actorId) filter.actorId = query.actorId;

  if (query.fromDate || query.toDate) {
    const range: Record<string, Date> = {};
    if (query.fromDate) {
      const from = new Date(query.fromDate);
      if (!Number.isNaN(from.getTime())) range.$gte = from;
    }
    if (query.toDate) {
      const to = new Date(query.toDate);
      if (!Number.isNaN(to.getTime())) { to.setHours(23, 59, 59, 999); range.$lte = to; }
    }
    if (Object.keys(range).length) filter.createdAt = range;
  }
  return filter;
};

export const listAuditLogs = async (tenantId: string, query: ListAuditLogsQuery = {}) => {
  const page  = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 50));
  const skip  = (page - 1) * limit;

  const filter = buildFilter(tenantId, query);

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actorId', 'fullName email')
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return { logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
};

/** Distinct actors who have generated audit entries — powers the "User" filter. */
export const listAuditActors = async (tenantId: string) => {
  const logs = await AuditLog.find({ tenantId, actorId: { $ne: null } })
    .distinct('actorId');
  const { default: User } = await import('../models/User.model');
  const users = await User.find({ _id: { $in: logs } }).select('fullName email').lean();
  return users.map((u) => ({ id: u._id.toString(), fullName: u.fullName, email: u.email }));
};

/** Full CSV of the matching audit trail (no pagination) — for compliance export. */
export const exportAuditLogsCsv = async (tenantId: string, query: ListAuditLogsQuery = {}): Promise<string> => {
  const filter = buildFilter(tenantId, query);
  const logs = await AuditLog.find(filter)
    .sort({ createdAt: -1 })
    .limit(10000)
    .populate('actorId', 'fullName email')
    .lean();

  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const header = ['Timestamp', 'Actor', 'Actor Email', 'Actor Type', 'Action', 'Target Type', 'Target ID', 'Details'];
  const rows = logs.map((l) => {
    const actor = l.actorId as unknown as { fullName?: string; email?: string } | null;
    return [
      new Date(l.createdAt).toISOString(),
      actor?.fullName ?? (l.actorType === 'system' ? 'System' : '—'),
      actor?.email ?? '',
      l.actorType,
      l.action,
      l.targetType ?? '',
      l.targetId ?? '',
      JSON.stringify(l.metadata ?? {}),
    ].map(esc).join(',');
  });

  return [header.join(','), ...rows].join('\n');
};
