import { Schema, model, Document, Types } from 'mongoose';

// ── Types ─────────────────────────────────────────────────────────

export type UploadStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface IUploadColumn {
  name:     string;
  dataType: 'string' | 'number' | 'date' | 'boolean' | 'unknown';
  sample:   string[];   // First few values for preview
}

export interface IUpload {
  tenantId:     Types.ObjectId;
  uploadedBy:   Types.ObjectId;
  originalName: string;         // Original filename from user's machine
  storedName:   string;         // UUID-based stored filename
  // NOTE: field names kept as s3Key/s3Url for schema stability after the
  // storage provider moved from AWS S3 to Cloudinary — they now hold the
  // Cloudinary public_id and secure_url respectively (or a local file path
  // in dev when USE_LOCAL_STORAGE=true).
  s3Key:        string;         // Cloudinary public_id / storage key
  s3Url:        string;         // Cloudinary secure_url / public URL
  mimeType:     string;
  fileSizeBytes: number;
  status:       UploadStatus;
  rowCount?:    number;
  columnCount?: number;
  columns?:     IUploadColumn[];
  errorMessage?: string;        // Set when status === 'failed'
  reportId?:    Types.ObjectId; // Populated after AI analysis
  createdAt:    Date;
  updatedAt:    Date;
}

export interface IUploadDocument extends IUpload, Document {
  _id: Types.ObjectId;
  fileSizeMB: number;           // virtual
}

// ── Schema ────────────────────────────────────────────────────────

const uploadColumnSchema = new Schema<IUploadColumn>(
  {
    name:     { type: String, required: true },
    dataType: { type: String, enum: ['string', 'number', 'date', 'boolean', 'unknown'], default: 'unknown' },
    sample:   { type: [String], default: [] },
  },
  { _id: false }
);

const uploadSchema = new Schema<IUploadDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    storedName: {
      type: String,
      required: true,
    },
    s3Key: {
      type: String,
      required: true,
    },
    s3Url: {
      type:    String,
      default: '',
    },
    mimeType: {
      type: String,
      required: true,
      enum: ['text/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    },
    fileSizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed'] satisfies UploadStatus[],
      default: 'pending',
    },
    rowCount:     { type: Number, default: null },
    columnCount:  { type: Number, default: null },
    columns:      { type: [uploadColumnSchema], default: [] },
    errorMessage: { type: String, default: null },
    reportId: {
      type: Schema.Types.ObjectId,
      ref: 'Report',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => { delete ret['__v']; return ret; },
    },
  }
);

// ── Indexes ───────────────────────────────────────────────────────

uploadSchema.index({ tenantId: 1, createdAt: -1 });
uploadSchema.index({ tenantId: 1, status: 1 });
uploadSchema.index({ uploadedBy: 1 });

// ── Virtuals ──────────────────────────────────────────────────────

uploadSchema.virtual('fileSizeMB').get(function () {
  return Math.round((this.fileSizeBytes / (1024 * 1024)) * 100) / 100;
});

const Upload = model<IUploadDocument>('Upload', uploadSchema);
export default Upload;
