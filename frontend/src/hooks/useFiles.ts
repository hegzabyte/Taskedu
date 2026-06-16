import { useState, useCallback } from 'react';
import type { FileRecord, FileListQuery, FileCategory } from '../types';
import { API_BASE_URL } from '../constants';
import { get, put, del } from '../lib/api';
import { moveFile as moveFileApi } from '../api/folder.api';

const TOKEN_KEY = 'token';

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export interface UseFilesReturn {
  files: FileRecord[];
  isLoading: boolean;
  error: string | null;
  fetchFiles: (classId: string, query?: FileListQuery, folderId?: string | null) => Promise<void>;
  uploadFile: (classId: string, formData: FormData, onProgress?: (percent: number) => void, folderId?: string | null) => Promise<FileRecord>;
  deleteFile: (fileId: string) => Promise<void>;
  updateFileMetadata: (fileId: string, displayName?: string, category?: FileCategory) => Promise<void>;
  moveFile: (fileId: string, folderId: string | null) => Promise<void>;
}

export function useFiles(): UseFilesReturn {
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchFiles = useCallback(async (classId: string, query?: FileListQuery, folderId?: string | null): Promise<void> => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query?.search) params.set('search', query.search);
      if (query?.sortBy) params.set('sortBy', query.sortBy);
      if (query?.sortOrder) params.set('sortOrder', query.sortOrder);
      if (folderId !== undefined) {
        params.set('folderId', folderId === null ? '' : folderId);
      }

      const qs = params.toString();
      const path = `/classes/${classId}/files${qs ? `?${qs}` : ''}`;
      const data = await get<FileRecord[]>(path);
      setFiles(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Dosyalar yüklenirken hata oluştu';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const uploadFile = useCallback(
    (classId: string, formData: FormData, onProgress?: (percent: number) => void, folderId?: string | null): Promise<FileRecord> => {
      return new Promise<FileRecord>((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        if (onProgress) {
          xhr.upload.addEventListener('progress', (e) => {
            if (e.lengthComputable) {
              const percent = Math.round((e.loaded / e.total) * 100);
              onProgress(percent);
            }
          });
        }

        xhr.addEventListener('load', () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const fileRecord: FileRecord = JSON.parse(xhr.responseText) as FileRecord;
              setFiles((prev) => [...prev, fileRecord]);
              resolve(fileRecord);
            } catch {
              reject(new Error('Sunucu yanıtı işlenirken hata oluştu'));
            }
          } else {
            try {
              const errData = JSON.parse(xhr.responseText) as { error?: string };
              reject(new Error(errData.error ?? `HTTP ${xhr.status}`));
            } catch {
              reject(new Error(`HTTP ${xhr.status}`));
            }
          }
        });

        xhr.addEventListener('error', () => {
          reject(new Error('Ağ hatası oluştu'));
        });

        xhr.addEventListener('abort', () => {
          reject(new Error('Yükleme iptal edildi'));
        });

        // Build URL with optional folderId parameter
        let url = `${API_BASE_URL}/classes/${classId}/files`;
        if (folderId !== undefined && folderId !== null) {
          url += `?folderId=${encodeURIComponent(folderId)}`;
        }

        xhr.open('POST', url);

        const token = getToken();
        if (token) {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }
        // Do NOT set Content-Type — browser sets multipart boundary automatically

        xhr.send(formData);
      });
    },
    []
  );

  const deleteFile = useCallback(async (fileId: string): Promise<void> => {
    await del(`/files/${fileId}`);
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
  }, []);

  const updateFileMetadata = useCallback(
    async (fileId: string, displayName?: string, category?: FileCategory): Promise<void> => {
      const body: { displayName?: string; category?: FileCategory } = {};
      if (displayName !== undefined) body.displayName = displayName;
      if (category !== undefined) body.category = category;

      const updated = await put<FileRecord>(`/files/${fileId}`, body);
      setFiles((prev) => prev.map((f) => (f.id === fileId ? updated : f)));
    },
    []
  );

  const moveFile = useCallback(async (fileId: string, folderId: string | null): Promise<void> => {
    const updated = await moveFileApi(fileId, folderId);
    setFiles((prev) => prev.map((f) => (f.id === fileId ? updated : f)));
  }, []);

  return {
    files,
    isLoading,
    error,
    fetchFiles,
    uploadFile,
    deleteFile,
    updateFileMetadata,
    moveFile,
  };
}
