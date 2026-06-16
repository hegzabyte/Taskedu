/**
 * Dosya Arama ve Listeleme Servisi
 * Bir sınıfa ait dosyaları arama ve sıralama desteğiyle listeler.
 */

import { query } from '../db';
import { FileRecord, FileCategory, FileListQuery } from '../types';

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
 * İzin verilen sıralama alanlarının whitelist'i
 * SQL injection'a karşı korunmak için yalnızca bu sütun adları kabul edilir.
 */
const ALLOWED_SORT_COLUMNS: Record<string, string> = {
  displayName: 'display_name',
  category: 'category',
  uploadedAt: 'uploaded_at',
};

/**
 * Belirtilen sınıfa ait dosyaları arama ve sıralama desteğiyle listeler.
 *
 * @param classId - Dosyaların listeleneceği sınıf ID'si
 * @param queryParams - Arama ve sıralama parametreleri
 * @returns Sıralanmış ve filtrelenmiş FileRecord dizisi
 *
 * Davranış:
 * - search parametresi varsa display_name üzerinde case-insensitive (ILIKE) arama yapar
 * - sortBy için yalnızca whitelist'teki alanlar kabul edilir; geçersiz değer varsayılana düşer
 * - sortOrder 'asc' veya 'desc' olabilir; geçersiz değer 'desc' olarak varsayılır
 * - Varsayılan sıralama: uploaded_at DESC
 */
export async function getFilesByClass(
  classId: string,
  queryParams: FileListQuery
): Promise<FileRecord[]> {
  const { search, sortBy, sortOrder } = queryParams;

  // Sıralama sütununu whitelist'ten al; geçersiz değer için varsayılan kullan
  const sortColumn = (sortBy && ALLOWED_SORT_COLUMNS[sortBy]) || 'uploaded_at';

  // Sıralama yönünü doğrula; yalnızca 'asc' veya 'desc' kabul et
  const direction = sortOrder === 'asc' ? 'ASC' : 'DESC';

  const params: unknown[] = [classId];
  let whereClause = 'WHERE class_id = $1';

  if (search && search.trim()) {
    params.push('%' + search.trim() + '%');
    const paramIndex = params.length;
    whereClause += ` AND display_name ILIKE $${paramIndex}`;
  }

  // sortColumn whitelist'ten geldiği için SQL injection riski yoktur
  const sql =
    'SELECT id, class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category, folder_id, uploaded_at, updated_at ' +
    'FROM files ' +
    whereClause +
    ' ORDER BY ' + sortColumn + ' ' + direction;

  const result = await query<FileRow>(sql, params);

  return result.rows.map(rowToFileRecord);
}

/**
 * Belirtilen klasördeki dosyaları arama ve sıralama desteğiyle listeler.
 *
 * @param folderId - Dosyaların listeleneceği klasör ID'si (null = root seviye)
 * @param classId - Dosyaların ait olduğu sınıf ID'si
 * @param queryParams - Arama ve sıralama parametreleri
 * @returns Sıralanmış ve filtrelenmiş FileRecord dizisi
 *
 * Davranış:
 * - folder_id = folderId AND class_id = classId filtresi uygular
 * - folderId null ise root seviyedeki dosyaları listeler
 * - search parametresi varsa display_name üzerinde case-insensitive (ILIKE) arama yapar
 * - sortBy için yalnızca whitelist'teki alanlar kabul edilir; geçersiz değer varsayılana düşer
 * - sortOrder 'asc' veya 'desc' olabilir; geçersiz değer 'desc' olarak varsayılır
 * - Varsayılan sıralama: uploaded_at DESC
 */
export async function getFilesByFolder(
  folderId: string | null,
  classId: string,
  queryParams: FileListQuery
): Promise<FileRecord[]> {
  const { search, sortBy, sortOrder } = queryParams;

  // Sıralama sütununu whitelist'ten al; geçersiz değer için varsayılan kullan
  const sortColumn = (sortBy && ALLOWED_SORT_COLUMNS[sortBy]) || 'uploaded_at';

  // Sıralama yönünü doğrula; yalnızca 'asc' veya 'desc' kabul et
  const direction = sortOrder === 'asc' ? 'ASC' : 'DESC';

  const params: unknown[] = [classId];
  let whereClause = 'WHERE class_id = $1';

  // folder_id filtresi ekle
  if (folderId === null) {
    whereClause += ' AND folder_id IS NULL';
  } else {
    params.push(folderId);
    whereClause += ` AND folder_id = $${params.length}`;
  }

  if (search && search.trim()) {
    params.push('%' + search.trim() + '%');
    whereClause += ` AND display_name ILIKE $${params.length}`;
  }

  // sortColumn whitelist'ten geldiği için SQL injection riski yoktur
  const sql =
    'SELECT id, class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category, folder_id, uploaded_at, updated_at ' +
    'FROM files ' +
    whereClause +
    ' ORDER BY ' + sortColumn + ' ' + direction;

  const result = await query<FileRow>(sql, params);

  return result.rows.map(rowToFileRecord);
}
