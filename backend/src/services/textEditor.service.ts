/**
 * Metin Editörü Servisi
 * TXT dosyalarının içeriğini günceller: diske yazar ve DB'de updated_at günceller.
 */

import fs from 'fs';
import path from 'path';
import { query } from '../db';
import { FileRecord, FileCategory } from '../types';
import { ERROR_CODES } from '../constants';

interface FileRow {
  id: string;
  class_id: string;
  display_name: string;
  storage_path: string;
  file_extension: string;
  mime_type: string | null;
  size_bytes: string;
  category: string;
  folder_id: string | null;
  uploaded_at: Date;
  updated_at: Date;
  teacher_id: string;
}

/**
 * DB satırını FileRecord arayüzüne dönüştürür
 */
function rowToFileRecord(row: FileRow): FileRecord {
  return {
    id: row.id,
    classId: row.class_id,
    displayName: row.display_name,
    storagePath: row.storage_path,
    fileExtension: row.file_extension,
    mimeType: row.mime_type ?? undefined,
    sizeBytes: Number(row.size_bytes),
    category: row.category as FileCategory,
    folderId: row.folder_id,
    uploadedAt: row.uploaded_at,
    updatedAt: row.updated_at,
  };
}

/**
 * TXT dosyasının içeriğini günceller.
 * İçeriği diske yazar ve DB'de size_bytes ile updated_at'ı günceller.
 *
 * @param fileId   - Güncellenecek dosyanın ID'si
 * @param teacherId - İsteği yapan öğretmenin ID'si (sahiplik kontrolü için)
 * @param content  - Yeni dosya içeriği
 * @returns Güncellenmiş FileRecord
 *
 * Hata koşulları:
 * - Dosya bulunamazsa              → NOT_FOUND (404)
 * - Başka öğretmene ait dosya      → FORBIDDEN (403)
 * - .txt veya .ino dışı uzantı          → UNSUPPORTED_EXTENSION (400)
 * - Diske yazma başarısız olursa   → STORAGE_ERROR (500)
 */
export async function updateFileContent(
  fileId: string,
  teacherId: string,
  content: string
): Promise<FileRecord> {
  // DB'den dosya kaydını çek (öğretmen sahipliği ile birlikte)
  const result = await query<FileRow>(
    `SELECT f.id, f.class_id, f.display_name, f.storage_path, f.file_extension,
            f.mime_type, f.size_bytes, f.category, f.folder_id, f.uploaded_at, f.updated_at,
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

  if (row.teacher_id !== teacherId) {
    const error = new Error('Bu kaynağa erişim izniniz yok') as Error & { code: string };
    error.code = ERROR_CODES.FORBIDDEN;
    throw error;
  }

  // Yalnızca desteklenen uzantılı dosyalar düzenlenebilir
  const editableExtensions = new Set(['.txt', '.ino']);
  if (!editableExtensions.has(row.file_extension.toLowerCase())) {
    const error = new Error('Bu dosya türü metin editörüyle düzenlenemiyor') as Error & {
      code: string;
    };
    error.code = ERROR_CODES.UNSUPPORTED_EXTENSION;
    throw error;
  }

  // İçeriği diske yaz
  const contentBuffer = Buffer.from(content, 'utf-8');
  try {
    const resolvedPath = path.isAbsolute(row.storage_path)
      ? row.storage_path
      : path.resolve(process.cwd(), row.storage_path);
    fs.writeFileSync(resolvedPath, contentBuffer);
  } catch (writeErr) {
    console.error('Dosya yazma hatası:', writeErr);
    const error = new Error('Dosya kaydedilirken bir hata oluştu') as Error & {
      code: string;
    };
    error.code = ERROR_CODES.STORAGE_ERROR;
    throw error;
  }

  const newSizeBytes = contentBuffer.length;

  // DB'de size_bytes ve updated_at güncelle
  interface UpdatedFileRow {
    id: string;
    class_id: string;
    display_name: string;
    storage_path: string;
    file_extension: string;
    mime_type: string | null;
    size_bytes: string;
    category: string;
    folder_id: string | null;
    uploaded_at: Date;
    updated_at: Date;
  }

  const updateResult = await query<UpdatedFileRow>(
    `UPDATE files
     SET size_bytes = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category, folder_id, uploaded_at, updated_at`,
    [newSizeBytes, fileId]
  );

  const updatedRow = updateResult.rows[0];

  return {
    id: updatedRow.id,
    classId: updatedRow.class_id,
    displayName: updatedRow.display_name,
    storagePath: updatedRow.storage_path,
    fileExtension: updatedRow.file_extension,
    mimeType: updatedRow.mime_type ?? undefined,
    sizeBytes: Number(updatedRow.size_bytes),
    category: updatedRow.category as FileCategory,
    folderId: updatedRow.folder_id,
    uploadedAt: updatedRow.uploaded_at,
    updatedAt: updatedRow.updated_at,
  };
}
