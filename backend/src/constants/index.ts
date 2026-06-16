/**
 * Öğretmen Sınıf Dosya Yönetim Sistemi - Sabitler
 */

/**
 * Sistemin desteklediği tüm dosya uzantıları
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

/**
 * Kod görüntüleyici ile önizlenebilen dosya uzantıları
 */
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

/**
 * Dahili video oynatıcıyla oynatılabilen dosya uzantıları
 */
export const VIDEO_EXTENSIONS = new Set(['.mp4', '.avi', '.mov']);

/**
 * Maksimum yükleme boyutu: 500 MB
 */
export const MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024; // 500 MB

/**
 * Kod önizleme için maksimum boyut: 1 MB
 */
export const MAX_CODE_PREVIEW_BYTES = 1 * 1024 * 1024; // 1 MB

/**
 * JWT token süresi
 */
export const JWT_EXPIRES_IN = '7d';

/**
 * Bcrypt salt rounds
 */
export const BCRYPT_SALT_ROUNDS = 12;

/**
 * Dosya depolama dizini (disk tabanlı depolama için)
 */
export const UPLOAD_DIR = process.env.UPLOAD_DIR || 'uploads';

/**
 * Dosya kategorileri
 */
export const FILE_CATEGORIES = ['performans', 'proje'] as const;

/**
 * API hata kodları
 */
export const ERROR_CODES = {
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TOKEN_MISSING: 'TOKEN_MISSING',
  TOKEN_INVALID: 'TOKEN_INVALID',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CLASS_NAME_CONFLICT: 'CLASS_NAME_CONFLICT',
  EMPTY_NAME: 'EMPTY_NAME',
  UNSUPPORTED_EXTENSION: 'UNSUPPORTED_EXTENSION',
  CATEGORY_REQUIRED: 'CATEGORY_REQUIRED',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  PREVIEW_TOO_LARGE: 'PREVIEW_TOO_LARGE',
  STORAGE_ERROR: 'STORAGE_ERROR',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  // Folder-related error codes
  FOLDER_NOT_FOUND: 'FOLDER_NOT_FOUND',
  DUPLICATE_FOLDER_NAME: 'DUPLICATE_FOLDER_NAME',
  FOLDER_NAME_TOO_LONG: 'FOLDER_NAME_TOO_LONG',
  FOLDER_NAME_EMPTY: 'FOLDER_NAME_EMPTY',
  INVALID_PARENT_FOLDER: 'INVALID_PARENT_FOLDER',
  // Registration-related error codes
  DUPLICATE_USERNAME: 'DUPLICATE_USERNAME',
  WEAK_PASSWORD: 'WEAK_PASSWORD',
  INVALID_REGISTRATION_CODE: 'INVALID_REGISTRATION_CODE',
  CLASS_NOT_FOUND: 'CLASS_NOT_FOUND',
  SUBJECT_NOT_FOUND: 'SUBJECT_NOT_FOUND',
  UNAUTHORIZED_FOLDER_ACCESS: 'UNAUTHORIZED_FOLDER_ACCESS',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
