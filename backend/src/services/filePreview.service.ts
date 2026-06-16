/**
 * Dosya Önizleme Servisi
 * Kod ve TXT dosyalarının içeriğini diskten okuyarak döndürür.
 */

import fs from 'fs';
import path from 'path';
import { query } from '../db';
import { FileContentResponse } from '../types';
import { ERROR_CODES, CODE_EXTENSIONS, MAX_CODE_PREVIEW_BYTES } from '../constants';

/**
 * Dosya uzantısına göre MIME türünü döndürür.
 * .ino dosyaları için 'text/x-arduino' döner.
 *
 * @param ext - Dosya uzantısı (örn. '.ino', '.txt', '.js')
 * @returns MIME türü string'i
 */
export function getMimeType(ext: string): string {
  const mimeMap: Record<string, string> = {
    '.txt': 'text/plain',
    '.ino': 'text/x-arduino',
    '.js': 'application/javascript',
    '.ts': 'application/typescript',
    '.py': 'text/x-python',
    '.java': 'text/x-java-source',
    '.c': 'text/x-csrc',
    '.cpp': 'text/x-c++src',
    '.cs': 'text/x-csharp',
    '.html': 'text/html',
    '.css': 'text/css',
    '.json': 'application/json',
    '.xml': 'application/xml',
  };
  return mimeMap[ext.toLowerCase()] ?? 'application/octet-stream';
}

interface FileRow {
  id: string;
  class_id: string;
  display_name: string;
  storage_path: string;
  file_extension: string;
  mime_type: string | null;
  size_bytes: string;
  category: string;
  uploaded_at: Date;
  updated_at: Date;
  teacher_id: string;
}

/**
 * Kod veya TXT dosyasının içeriğini döndürür.
 *
 * @param fileId   - Okunacak dosyanın ID'si
 * @param userId   - İsteği yapan kullanıcının ID'si
 * @param userRole - İsteği yapan kullanıcının rolü ('teacher' | 'student' | undefined)
 * @returns FileContentResponse — { content, fileExtension, displayName, sizeBytes }
 *
 * Hata koşulları:
 * - Dosya bulunamazsa              → NOT_FOUND (404)
 * - Desteklenmeyen uzantı          → UNSUPPORTED_EXTENSION (400)
 * - Boyut 1 MB aşıyorsa            → PREVIEW_TOO_LARGE (400)
 * - Diskten okuma başarısız olursa → STORAGE_ERROR (500)
 *
 * Not: Sahiplik / erişim kontrolü authorizeFile middleware tarafından
 * bu servisten önce yapılmaktadır. Servis yalnızca dosya varlığı,
 * uzantı desteği ve boyut sınırı kontrollerini gerçekleştirir.
 */
export async function getFileContent(
  fileId: string,
  userId: string,
  userRole?: string
): Promise<FileContentResponse> {
  // DB'den dosya kaydını çek
  const result = await query<FileRow>(
    `SELECT f.id, f.class_id, f.display_name, f.storage_path, f.file_extension,
            f.mime_type, f.size_bytes, f.category, f.uploaded_at, f.updated_at,
            c.teacher_id
     FROM files f
     JOIN classes c ON c.id = f.class_id
     WHERE f.id = $1`,
    [fileId]
  );

  const row = result.rows[0];

  if (!row) {
    const error = new Error('Dosya bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  // Sahiplik kontrolü authorizeFile middleware'ine devredilmiştir;
  // servis katmanı burada tekrar kontrol yapmaz.

  const ext = row.file_extension.toLowerCase();
  const isCodeFile = CODE_EXTENSIONS.has(ext);
  const isTxtFile = ext === '.txt';

  // Yalnızca kod ve TXT dosyaları desteklenir
  if (!isCodeFile && !isTxtFile) {
    const error = new Error('Bu dosya türü önizleme için desteklenmiyor') as Error & {
      code: string;
    };
    error.code = ERROR_CODES.UNSUPPORTED_EXTENSION;
    throw error;
  }

  const sizeBytes = Number(row.size_bytes);

  // 1 MB boyut sınırı kontrolü
  if (sizeBytes > MAX_CODE_PREVIEW_BYTES) {
    const error = new Error(
      'Dosya önizleme için çok büyük, lütfen indirin'
    ) as Error & { code: string };
    error.code = ERROR_CODES.PREVIEW_TOO_LARGE;
    throw error;
  }

  // Dosyayı diskten oku
  let content: string;
  try {
    const resolvedPath = path.isAbsolute(row.storage_path)
      ? row.storage_path
      : path.resolve(process.cwd(), row.storage_path);
    content = fs.readFileSync(resolvedPath, 'utf-8');
  } catch (readErr) {
    console.error('Dosya okuma hatası:', readErr);
    const error = new Error('Dosya içeriği yüklenirken bir hata oluştu') as Error & {
      code: string;
    };
    error.code = ERROR_CODES.STORAGE_ERROR;
    throw error;
  }

  return {
    content,
    fileExtension: row.file_extension,
    displayName: row.display_name,
    sizeBytes,
    mimeType: getMimeType(ext),
  };
}
