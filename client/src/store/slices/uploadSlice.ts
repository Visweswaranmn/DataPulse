import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { uploadApi, type ListUploadsParams } from '../../api/upload.api';
import type { UploadState } from '../../types/upload.types';

const initialState: UploadState = {
  uploads:        [],
  currentUpload:  null,
  pagination:     null,
  isUploading:    false,
  uploadProgress: 0,
  isLoading:      false,
  error:          null,
};

const extractError = (err: unknown, fallback: string): string => {
  const e = err as { response?: { data?: { message?: string } } };
  return e.response?.data?.message ?? fallback;
};

export const uploadFile = createAsyncThunk(
  'uploads/uploadFile',
  async (
    { file, onProgress }: { file: File; onProgress?: (pct: number) => void },
    { dispatch, rejectWithValue }
  ) => {
    try {
      dispatch(setProgress(0));
      const res = await uploadApi.uploadFile(file, (pct) => {
        dispatch(setProgress(pct));
        onProgress?.(pct);
      });
      dispatch(setProgress(100));
      return res.data.data;
    } catch (err) {
      return rejectWithValue(extractError(err, 'Upload failed'));
    }
  }
);

export const fetchUploads = createAsyncThunk(
  'uploads/fetchUploads',
  async (params: ListUploadsParams | undefined, { rejectWithValue }) => {
    try {
      const res = await uploadApi.listUploads(params ?? {});
      return res.data.data;
    } catch (err) {
      return rejectWithValue(extractError(err, 'Failed to load uploads'));
    }
  }
);

export const deleteUpload = createAsyncThunk(
  'uploads/deleteUpload',
  async (id: string, { rejectWithValue }) => {
    try {
      await uploadApi.deleteUpload(id);
      return id;
    } catch (err) {
      return rejectWithValue(extractError(err, 'Failed to delete upload'));
    }
  }
);

const uploadSlice = createSlice({
  name: 'uploads',
  initialState,
  reducers: {
    setProgress(state, action: PayloadAction<number>) {
      state.uploadProgress = action.payload;
    },
    clearUploadError(state) {
      state.error = null;
    },
    clearCurrentUpload(state) {
      state.currentUpload  = null;
      state.uploadProgress = 0;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(uploadFile.pending,   (s) => { s.isUploading = true; s.error = null; })
      .addCase(uploadFile.fulfilled, (s, a) => {
        s.isUploading   = false;
        s.currentUpload = a.payload.upload;
        s.uploads       = [a.payload.upload, ...s.uploads];
      })
      .addCase(uploadFile.rejected,  (s, a) => { s.isUploading = false; s.error = a.payload as string; s.uploadProgress = 0; })

      .addCase(fetchUploads.pending,   (s) => { s.isLoading = true; s.error = null; })
      .addCase(fetchUploads.fulfilled, (s, a) => {
        s.isLoading  = false;
        s.uploads    = a.payload.uploads;
        s.pagination = a.payload.pagination;
      })
      .addCase(fetchUploads.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

      .addCase(deleteUpload.fulfilled, (s, a) => {
        s.uploads = s.uploads.filter(u => u._id !== a.payload);
      });
  },
});

export const { setProgress, clearUploadError, clearCurrentUpload } = uploadSlice.actions;
export default uploadSlice.reducer;
