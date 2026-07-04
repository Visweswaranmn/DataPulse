import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import {
  uploadFile, fetchUploads, deleteUpload,
  clearUploadError, clearCurrentUpload,
} from '../store/slices/uploadSlice';
import type { ListUploadsParams } from '../api/upload.api';

export const useUpload = () => {
  const dispatch = useDispatch<AppDispatch>();
  const state    = useSelector((s: RootState) => s.uploads);

  return {
    ...state,
    uploadFile:   (file: File, onProgress?: (pct: number) => void) =>
                    dispatch(uploadFile({ file, onProgress })),
    fetchUploads: (params?: ListUploadsParams) => dispatch(fetchUploads(params)),
    deleteUpload: (id: string) => dispatch(deleteUpload(id)),
    clearError:   () => dispatch(clearUploadError()),
    clearCurrent: () => dispatch(clearCurrentUpload()),
  };
};
