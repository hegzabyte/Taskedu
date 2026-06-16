/**
 * Öğretmen Sınıf Dosya Yönetim Sistemi - Frontend Sabitler
 */

export const SUPPORTED_EXTENSIONS = new Set([
  // Metin / Döküman
  '.txt',
  '.pdf',
  '.docx',
  // Görsel
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.bmp',
  '.webp',
  // Ses
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
  // Video
  '.mp4',
  '.avi',
  '.mov',
  // Kod
  '.js',
  '.ts',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.cs',
  '.html',
  '.css',
  '.json',
  '.xml',
  '.ino',
]);

export const CODE_EXTENSIONS = new Set([
  '.js',
  '.ts',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.cs',
  '.html',
  '.css',
  '.json',
  '.xml',
  '.ino',
]);

export const VIDEO_EXTENSIONS = new Set(['.mp4', '.avi', '.mov']);

export const MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024; // 500 MB
export const MAX_CODE_PREVIEW_BYTES = 1 * 1024 * 1024; // 1 MB

export const FILE_CATEGORIES: { value: string; label: string }[] = [
  { value: 'performans', label: 'Performans Ödevi' },
  { value: 'proje', label: 'Proje Ödevi' },
];

export const API_BASE_URL = '/api';
