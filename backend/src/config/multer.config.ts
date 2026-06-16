/**
 * Multer Yapılandırması
 * Dosya yükleme için disk depolama, uzantı filtresi ve boyut sınırı tanımlar.
 * Kabul edilen uzantılar: SUPPORTED_EXTENSIONS setinden alınır
 * Maksimum boyut: 500 MB
 * Depolama dizini: uploads/
 * Dosya adı: {uuid}{ext} formatı
 */

import multer, { FileFilterCallback } from 'multer';
import path from 'path';
import fs from 'fs';
import { Request } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { SUPPORTED_EXTENSIONS, MAX_FILE_SIZE_BYTES, UPLOAD_DIR } from '../constants';
import { ERROR_CODES } from '../constants';

// Depolama dizinini oluştur (yoksa)
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/**
 * Disk depolama yapılandırması
 * - destination: UPLOAD_DIR
 * - filename: {uuid}{ext}
 */
const storage = multer.diskStorage({
  destination(_req: Request, _file: Express.Multer.File, cb) {
    cb(null, UPLOAD_DIR);
  },
  filename(_req: Request, file: Express.Multer.File, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${uuidv4()}${ext}`;
    cb(null, uniqueName);
  },
});

/**
 * Dosya filtresi: Yalnızca SUPPORTED_EXTENSIONS setindeki uzantıları kabul eder.
 * Desteklenmeyen uzantılarda UNSUPPORTED_EXTENSION kodlu hata fırlatır.
 */
const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback
): void => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (SUPPORTED_EXTENSIONS.has(ext)) {
    cb(null, true);
  } else {
    const error = new Error('Bu dosya formatı desteklenmiyor') as Error & { code: string };
    error.code = ERROR_CODES.UNSUPPORTED_EXTENSION;
    cb(error);
  }
};

/**
 * Multer örneği:
 * - storage: diskStorage (uploads/ dizini, uuid tabanlı dosya adı)
 * - fileFilter: desteklenmeyen uzantıları reddeder
 * - limits.fileSize: MAX_FILE_SIZE_BYTES (500 MB)
 */
export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
});
