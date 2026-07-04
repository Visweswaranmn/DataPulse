export type UploadStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface UploadColumn {
  name:     string;
  dataType: 'string' | 'number' | 'date' | 'boolean' | 'unknown';
  sample:   string[];
}

export interface Upload {
  _id:          string;
  originalName: string;
  storedName:   string;
  s3Key:        string;
  s3Url:        string;
  mimeType:     string;
  fileSizeBytes: number;
  fileSizeMB:   number;
  status:       UploadStatus;
  rowCount?:    number;
  columnCount?: number;
  columns?:     UploadColumn[];
  errorMessage?: string;
  reportId?:    string;
  uploadedBy?:  { fullName: string; email: string } | string;
  createdAt:    string;
  updatedAt:    string;
}

export interface UploadPagination {
  page:  number;
  limit: number;
  total: number;
  pages: number;
}

export interface UploadState {
  uploads:        Upload[];
  currentUpload:  Upload | null;
  pagination:     UploadPagination | null;
  isUploading:    boolean;
  uploadProgress: number;       // 0-100 client-side progress
  isLoading:      boolean;
  error:          string | null;
}
