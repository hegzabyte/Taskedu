/**
 * Dosya Yönetim Servisi
 * Dosya yükleme, silme ve meta veri güncelleme işlemlerini yönetir.
 */

import path from 'path';
import fs from 'fs';
import { query, withTransaction } from '../db';
import { FileRecord, FileCategory } from '../types';
import { ERROR_CODES, SUPPORTED_EXTENSIONS, FILE_CATEGORIES } from '../constants';
import { PoolClient } from 'pg';

interface FileRow {
  id: string;
  class_id: string;
  display_name: string;
  storage_path: string;
  file_extension: string;
  mime_type: string | null;
  size_bytes: string; // PostgreSQL BIGINT comes as string
  category: string;
  folder_id: string | null;
  uploaded_at: Date;
  updated_at: Date;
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
 * Multer'dan gelen dosyayı DB'ye kaydeder.
 *
 * @param classId - Dosyanın yükleneceği sınıf ID'si
 * @param file - Multer tarafından diske yazılmış dosya nesnesi
 * @param displayName - Kullanıcının verdiği görüntüleme adı
 * @param category - Ödev kategorisi ('performans' | 'proje')
 * @param folderId - Dosyanın yükleneceği klasör ID'si (opsiyonel)
 * @returns Oluşturulan FileRecord
 *
 * Hata koşulları:
 * - category boşsa → CATEGORY_REQUIRED (400)
 * - Desteklenmeyen uzantı → UNSUPPORTED_EXTENSION (400)
 * - folderId sağlanmış ama klasör bulunamazsa → FOLDER_NOT_FOUND (404)
 * - folderId sağlanmış ama farklı sınıfa aitse → INVALID_PARENT_FOLDER (400)
 */
export async function uploadFile(
  classId: string,
  file: Express.Multer.File,
  displayName: string,
  category: string,
  folderId?: string
): Promise<FileRecord> {
  // Kategori zorunlu kontrolü
  if (!category || !category.trim()) {
    const error = new Error('Ödev kategorisi seçilmeli') as Error & { code: string };
    error.code = ERROR_CODES.CATEGORY_REQUIRED;
    throw error;
  }

  // Kategori geçerlilik kontrolü
  const validCategories: string[] = [...FILE_CATEGORIES];
  if (!validCategories.includes(category.trim())) {
    const error = new Error('Geçersiz kategori değeri') as Error & { code: string };
    error.code = ERROR_CODES.CATEGORY_REQUIRED;
    throw error;
  }

  // Uzantı kontrolü (multer fileFilter zaten kontrol eder, ama servis katmanında da doğruluyoruz)
  const ext = path.extname(file.originalname).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    const error = new Error('Bu dosya formatı desteklenmiyor') as Error & { code: string };
    error.code = ERROR_CODES.UNSUPPORTED_EXTENSION;
    throw error;
  }

  // folderId sağlanmışsa, klasörün var olduğunu ve aynı sınıfa ait olduğunu doğrula
  if (folderId) {
    interface FolderRow {
      id: string;
      class_id: string;
    }
    
    const folderResult = await query<FolderRow>(
      'SELECT id, class_id FROM folders WHERE id = $1',
      [folderId]
    );

    if (!folderResult.rows[0]) {
      const error = new Error('Klasör bulunamadı') as Error & { code: string };
      error.code = ERROR_CODES.FOLDER_NOT_FOUND;
      throw error;
    }

    if (folderResult.rows[0].class_id !== classId) {
      const error = new Error('Klasör farklı bir sınıfa ait') as Error & { code: string };
      error.code = ERROR_CODES.INVALID_PARENT_FOLDER;
      throw error;
    }
  }

  const trimmedDisplayName = displayName ? displayName.trim() : '';
  const storagePath = file.path;
  const mimeType = file.mimetype || null;
  const sizeBytes = file.size;
  const fileExtension = ext;

  const result = await query<FileRow>(
    `INSERT INTO files
       (class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category, folder_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category, folder_id, uploaded_at, updated_at`,
    [classId, trimmedDisplayName, storagePath, fileExtension, mimeType, sizeBytes, category.trim(), folderId || null]
  );

  return rowToFileRecord(result.rows[0]);
}

/**
 * Dosyayı hem depolamadan hem DB'den siler.
 * Depolama hatası durumunda DB kaydı korunur (kısmi silme koruması).
 *
 * @param fileId - Silinecek dosyanın ID'si
 * @param teacherId - İsteği yapan öğretmenin ID'si (yetki kontrolü için)
 *
 * Hata koşulları:
 * - Dosya bulunamazsa → NOT_FOUND (404)
 * - Başka öğretmene ait dosya → FORBIDDEN (403)
 * - Depolama silme hatası → STORAGE_ERROR (500), DB kaydı korunur
 */
export async function deleteFile(fileId: string, teacherId: string): Promise<void> {
  interface FileWithTeacher {
    id: string;
    class_id: string;
    storage_path: string;
    teacher_id: string | null;
  }

  const fileResult = await query<FileWithTeacher>(
    `SELECT f.id, f.class_id, f.storage_path, c.teacher_id
     FROM files f
     LEFT JOIN classes c ON c.id = f.class_id
     WHERE f.id = $1`,
    [fileId]
  );

  const fileRow = fileResult.rows[0];

  if (!fileRow) {
    const error = new Error('Dosya bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  // Sınıf sahibi veya teacher_class_subjects üzerinden atanmış öğretmen kontrolü
  const isClassOwner = fileRow.teacher_id === teacherId;
  if (!isClassOwner) {
    const subjectCheck = await query<{ id: string }>(
      'SELECT id FROM teacher_class_subjects WHERE teacher_id = $1 AND class_id = $2 LIMIT 1',
      [teacherId, fileRow.class_id]
    );
    if (subjectCheck.rows.length === 0) {
      const error = new Error('Bu kaynağa erişim izniniz yok') as Error & { code: string };
      error.code = ERROR_CODES.FORBIDDEN;
      throw error;
    }
  }

  const storagePath = fileRow.storage_path;

  // Önce diskten silmeyi dene
  try {
    const resolvedPath = path.isAbsolute(storagePath)
      ? storagePath
      : path.resolve(process.cwd(), storagePath);
    if (fs.existsSync(resolvedPath)) {
      fs.unlinkSync(resolvedPath);
    }
  } catch (storageErr) {
    console.error('Depolama silme hatası:', storageErr);
    // Depolama hatası: DB kaydını koru, hata fırlat
    const error = new Error('Dosya silinirken bir hata oluştu') as Error & { code: string };
    error.code = ERROR_CODES.STORAGE_ERROR;
    throw error;
  }

  // Disk silme başarılı olduysa DB'den sil
  await query('DELETE FROM files WHERE id = $1', [fileId]);
}

/**
 * Dosyayı yetki kontrolü olmadan siler (authorizeFile middleware zaten yetki kontrolü yapmıştır).
 * Öğrencilerin kendi dosyalarını silmesi için kullanılır.
 */
export async function deleteFileById(fileId: string): Promise<void> {
  interface FileRow {
    id: string;
    storage_path: string;
  }

  const fileResult = await query<FileRow>(
    'SELECT id, storage_path FROM files WHERE id = $1',
    [fileId]
  );

  const fileRow = fileResult.rows[0];
  if (!fileRow) {
    const error = new Error('Dosya bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  const storagePath = fileRow.storage_path;

  try {
    const resolvedPath = path.isAbsolute(storagePath)
      ? storagePath
      : path.resolve(process.cwd(), storagePath);
    if (fs.existsSync(resolvedPath)) {
      fs.unlinkSync(resolvedPath);
    }
  } catch (storageErr) {
    console.error('Depolama silme hatası:', storageErr);
    const error = new Error('Dosya silinirken bir hata oluştu') as Error & { code: string };
    error.code = ERROR_CODES.STORAGE_ERROR;
    throw error;
  }

  await query('DELETE FROM files WHERE id = $1', [fileId]);
}

/**
 * Dosyanın görüntüleme adını ve/veya kategorisini günceller.
 *
 * @param fileId - Güncellenecek dosyanın ID'si
 * @param teacherId - İsteği yapan öğretmenin ID'si (yetki kontrolü için)
 * @param displayName - Yeni görüntüleme adı (opsiyonel)
 * @param category - Yeni kategori (opsiyonel)
 * @returns Güncellenmiş FileRecord
 *
 * Hata koşulları:
 * - displayName boşsa → EMPTY_NAME (400)
 * - Dosya bulunamazsa → NOT_FOUND (404)
 * - Başka öğretmene ait dosya → FORBIDDEN (403)
 */
export async function updateFileMetadata(
  fileId: string,
  teacherId: string,
  displayName?: string,
  category?: string
): Promise<FileRecord> {
  // Boş ad kontrolü
  if (displayName !== undefined && !displayName.trim()) {
    const error = new Error('Dosya adı boş olamaz') as Error & { code: string };
    error.code = ERROR_CODES.EMPTY_NAME;
    throw error;
  }

  // Dosya ve öğretmen sahipliği kontrolü
  interface FileWithTeacher {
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

  const fileResult = await query<FileWithTeacher>(
    `SELECT f.id, f.class_id, f.display_name, f.storage_path, f.file_extension,
            f.mime_type, f.size_bytes, f.category, f.uploaded_at, f.updated_at,
            c.teacher_id
     FROM files f
     JOIN classes c ON c.id = f.class_id
     WHERE f.id = $1`,
    [fileId]
  );

  const fileRow = fileResult.rows[0];

  if (!fileRow) {
    const error = new Error('Dosya bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  // Sınıf sahibi veya teacher_class_subjects üzerinden atanmış öğretmen kontrolü
  const isClassOwnerMeta = fileRow.teacher_id === teacherId;
  if (!isClassOwnerMeta) {
    const subjectCheckMeta = await query<{ id: string }>(
      'SELECT id FROM teacher_class_subjects WHERE teacher_id = $1 AND class_id = $2 LIMIT 1',
      [teacherId, fileRow.class_id]
    );
    if (subjectCheckMeta.rows.length === 0) {
      const error = new Error('Bu kaynağa erişim izniniz yok') as Error & { code: string };
      error.code = ERROR_CODES.FORBIDDEN;
      throw error;
    }
  }

  // Güncellenecek alanları belirle
  const newDisplayName = displayName !== undefined ? displayName.trim() : fileRow.display_name;
  const newCategory = category !== undefined ? category.trim() : fileRow.category;

  // Kategori geçerlilik kontrolü
  if (category !== undefined) {
    const validCategories: string[] = [...FILE_CATEGORIES];
    if (!validCategories.includes(newCategory)) {
      const error = new Error('Geçersiz kategori değeri') as Error & { code: string };
      error.code = ERROR_CODES.CATEGORY_REQUIRED;
      throw error;
    }
  }

  const result = await query<FileRow>(
    `UPDATE files
     SET display_name = $1, category = $2, updated_at = NOW()
     WHERE id = $3
     RETURNING id, class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category, folder_id, uploaded_at, updated_at`,
    [newDisplayName, newCategory, fileId]
  );

  return rowToFileRecord(result.rows[0]);
}

/**
 * Dosyayı farklı bir klasöre taşır veya root'a taşır.
 *
 * @param fileId - Taşınacak dosyanın ID'si
 * @param teacherId - İsteği yapan öğretmenin ID'si (yetki kontrolü için)
 * @param folderId - Hedef klasör ID'si (null = root'a taşı)
 * @returns Güncellenmiş FileRecord
 *
 * Hata koşulları:
 * - Dosya bulunamazsa → NOT_FOUND (404)
 * - Başka öğretmene ait dosya → FORBIDDEN (403)
 * - folderId null değilse ve klasör bulunamazsa → FOLDER_NOT_FOUND (404)
 * - folderId null değilse ve klasör farklı sınıfa aitse → INVALID_PARENT_FOLDER (400)
 */
export async function moveFile(
  fileId: string,
  teacherId: string,
  folderId: string | null
): Promise<FileRecord> {
  // Dosya ve öğretmen sahipliği kontrolü
  interface FileWithTeacher {
    id: string;
    class_id: string;
    teacher_id: string;
  }

  const fileResult = await query<FileWithTeacher>(
    `SELECT f.id, f.class_id, c.teacher_id
     FROM files f
     JOIN classes c ON c.id = f.class_id
     WHERE f.id = $1`,
    [fileId]
  );

  const fileRow = fileResult.rows[0];

  if (!fileRow) {
    const error = new Error('Dosya bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  // Sınıf sahibi veya teacher_class_subjects üzerinden atanmış öğretmen kontrolü
  const isClassOwnerMove = fileRow.teacher_id === teacherId;
  if (!isClassOwnerMove) {
    const subjectCheckMove = await query<{ id: string }>(
      'SELECT id FROM teacher_class_subjects WHERE teacher_id = $1 AND class_id = $2 LIMIT 1',
      [teacherId, fileRow.class_id]
    );
    if (subjectCheckMove.rows.length === 0) {
      const error = new Error('Bu kaynağa erişim izniniz yok') as Error & { code: string };
      error.code = ERROR_CODES.FORBIDDEN;
      throw error;
    }
  }

  // folderId null değilse, klasörün var olduğunu ve aynı sınıfa ait olduğunu doğrula
  if (folderId !== null) {
    interface FolderRow {
      id: string;
      class_id: string;
    }

    const folderResult = await query<FolderRow>(
      'SELECT id, class_id FROM folders WHERE id = $1',
      [folderId]
    );

    if (!folderResult.rows[0]) {
      const error = new Error('Klasör bulunamadı') as Error & { code: string };
      error.code = ERROR_CODES.FOLDER_NOT_FOUND;
      throw error;
    }

    if (folderResult.rows[0].class_id !== fileRow.class_id) {
      const error = new Error('Klasör farklı bir sınıfa ait') as Error & { code: string };
      error.code = ERROR_CODES.INVALID_PARENT_FOLDER;
      throw error;
    }
  }

  // Dosyanın folder_id'sini güncelle
  const result = await query<FileRow>(
    `UPDATE files
     SET folder_id = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id, class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category, folder_id, uploaded_at, updated_at`,
    [folderId, fileId]
  );

  return rowToFileRecord(result.rows[0]);
}

/**
 * Belirli bir dosyayı ID'si ile getirir (sahiplik kontrolsüz, authorizeFile middleware ile kullanılır)
 */
export async function getFileById(fileId: string): Promise<FileRecord | null> {
  const result = await query<FileRow>(
    `SELECT id, class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category, folder_id, uploaded_at, updated_at
     FROM files WHERE id = $1`,
    [fileId]
  );

  if (!result.rows[0]) {
    return null;
  }

  return rowToFileRecord(result.rows[0]);
}
