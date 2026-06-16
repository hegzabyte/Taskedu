import type { FileRecord } from '../types';
import {
  API_BASE_URL,
  CODE_EXTENSIONS,
  VIDEO_EXTENSIONS,
} from '../constants';

const IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.bmp',
  '.webp',
]);

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.m4a']);

const OFFICE_EXTENSIONS = new Set(['.docx', '.doc', '.xls', '.xlsx', '.ppt', '.pptx']);

export type FilePreviewType =
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'code'
  | 'text'
  | 'office'
  | 'download';

export function getFileExtension(file: FileRecord): string {
  const ext = file.fileExtension.toLowerCase();
  // Nokta yoksa ekle (örn. "pdf" → ".pdf")
  return ext.startsWith('.') ? ext : `.${ext}`;
}

export function getFileDownloadUrl(fileId: string, withToken = true): string {
  const base = `${API_BASE_URL}/files/${fileId}/download`;
  if (!withToken) return base;
  const token = localStorage.getItem('token');
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

export function getFilePreviewType(file: FileRecord): FilePreviewType {
  const ext = getFileExtension(file);

  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (AUDIO_EXTENSIONS.has(ext)) return 'audio';
  if (OFFICE_EXTENSIONS.has(ext)) return 'office';
  if (ext === '.pdf') return 'pdf';
  if (CODE_EXTENSIONS.has(ext)) return 'code';
  if (ext === '.txt') return 'text';
  return 'download';
}

export async function openFileDownload(file: FileRecord): Promise<void> {
  const url = getFileDownloadUrl(file.id);
  const suggestedName = `${file.displayName}${file.fileExtension}`;

  // File System Access API — kullanıcıya kayıt yeri seçtir
  if (typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
    try {
      const handle = await (window as Window & typeof globalThis & { showSaveFilePicker: (opts: { suggestedName: string }) => Promise<FileSystemFileHandle> }).showSaveFilePicker({ suggestedName });
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const writable = await handle.createWritable();
      await res.body!.pipeTo(writable);
      return;
    } catch (err: unknown) {
      // Kullanıcı iptal ettiyse sessizce çık
      if (err instanceof Error && err.name === 'AbortError') return;
      // Diğer hatalar → blob fallback'e düş
    }
  }

  // Fallback: blob indirme (showSaveFilePicker desteklenmiyorsa veya hata durumunda)
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = suggestedName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(objectUrl);
  } catch {
    // Son çare: tarayıcıya bırak
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
