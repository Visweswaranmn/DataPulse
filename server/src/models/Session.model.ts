import { Schema, model, Document, Types } from 'mongoose';

// ── Types ─────────────────────────────────────────────────────────

export interface ISession {
  tenantId:     Types.ObjectId;
  userId:       Types.ObjectId;
  userAgent:    string;          // raw UA string
  browser:      string;          // e.g. "Chrome 120"
  os:           string;          // e.g. "Windows 10"
  device:       string;          // "Desktop" | "Mobile" | "Tablet"
  ip:           string;
  location:     string;          // best-effort country, or "Unknown"
  lastActiveAt: Date;
  revokedAt?:   Date | null;
  createdAt:    Date;
  updatedAt:    Date;
}

export interface ISessionDocument extends ISession, Document {
  _id: Types.ObjectId;
}

// ── Schema ────────────────────────────────────────────────────────

const sessionSchema = new Schema<ISessionDocument>(
  {
    tenantId:     { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId:       { type: Schema.Types.ObjectId, ref: 'User',   required: true, index: true },
    userAgent:    { type: String, default: '' },
    browser:      { type: String, default: 'Unknown browser' },
    os:           { type: String, default: 'Unknown OS' },
    device:       { type: String, default: 'Desktop' },
    ip:           { type: String, default: '' },
    location:     { type: String, default: 'Unknown' },
    lastActiveAt: { type: Date,   default: Date.now },
    revokedAt:    { type: Date,   default: null },
  },
  { timestamps: true }
);

// Fast "my active sessions" lookups
sessionSchema.index({ userId: 1, revokedAt: 1, lastActiveAt: -1 });

// Auto-clean sessions untouched for 45 days (> refresh-token max of 30d), so
// the collection doesn't grow unbounded. Revoked sessions also age out here.
sessionSchema.index({ lastActiveAt: 1 }, { expireAfterSeconds: 45 * 24 * 60 * 60 });

const Session = model<ISessionDocument>('Session', sessionSchema);
export default Session;
