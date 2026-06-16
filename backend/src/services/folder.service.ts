/**
 * Klasör Yönetim Servisi
 * Klasör CRUD operasyonları, hiyerarşik yapı yönetimi
 */

import { query, withTransaction } from '../db';
import { Folder, FolderContents, BreadcrumbSegment, FileRecord } from '../types';
import { ERROR_CODES } from '../constants';
import fs from 'fs';
import { PoolClient } from 'pg';

/**
 * Yeni klasör oluşturur
 * @param classId - Sınıf ID
 * @param teacherId - Öğretmen ID (yetkilendirme için)
 * @param name - Klasör adı
 * @param parentId - Üst klasör ID (opsiyonel, null ise root seviyesi)
 * @returns Oluşturulan klasör kaydı
 */
export async function createFolder(
  classId: string,
  teacherId: string,
  name: string,
  parentId?: string
): Promise<Folder> {
  // Klasör adı validasyonu
  const trimmedName = name.trim();
  
  if (!trimmedName) {
    const error = new Error('Klasör adı boş olamaz') as Error & { code: string };
    error.code = ERROR_CODES.FOLDER_NAME_EMPTY;
    throw error;
  }

  if (trimmedName.length > 200) {
    const error = new Error('Klasör adı en fazla 200 karakter olabilir') as Error & { code: string };
    error.code = ERROR_CODES.FOLDER_NAME_TOO_LONG;
    throw error;
  }

  // Sınıfın varlığını ve sahipliğini kontrol et
  const classResult = await query(
    'SELECT id, teacher_id FROM classes WHERE id = $1',
    [classId]
  );

  if (classResult.rows.length === 0) {
    const error = new Error('Sınıf bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  if (classResult.rows[0].teacher_id !== teacherId) {
    const error = new Error('Bu kaynağa erişim izniniz yok') as Error & { code: string };
    error.code = ERROR_CODES.FORBIDDEN;
    throw error;
  }

  // Üst klasör kontrolü (eğer belirtilmişse)
  if (parentId) {
    const parentResult = await query(
      'SELECT id, class_id FROM folders WHERE id = $1',
      [parentId]
    );

    if (parentResult.rows.length === 0) {
      const error = new Error('Üst klasör bulunamadı') as Error & { code: string };
      error.code = ERROR_CODES.FOLDER_NOT_FOUND;
      throw error;
    }

    if (parentResult.rows[0].class_id !== classId) {
      const error = new Error('Üst klasör farklı bir sınıfa ait') as Error & { code: string };
      error.code = ERROR_CODES.INVALID_PARENT_FOLDER;
      throw error;
    }
  }

  // Aynı konumda aynı isimde klasör kontrolü
  // PostgreSQL UNIQUE kısıtı NULL değerlerini eşit saymaz (NULL != NULL),
  // bu yüzden parent_id IS NULL durumunu uygulama katmanında kontrol etmemiz gerekiyor.
  const duplicateCheckResult = await query(
    parentId
      ? 'SELECT id FROM folders WHERE class_id = $1 AND parent_id = $2 AND name = $3'
      : 'SELECT id FROM folders WHERE class_id = $1 AND parent_id IS NULL AND name = $2',
    parentId ? [classId, parentId, trimmedName] : [classId, trimmedName]
  );

  if (duplicateCheckResult.rows.length > 0) {
    const duplicateError = new Error('Bu konumda aynı isimde bir klasör zaten var') as Error & { code: string };
    duplicateError.code = ERROR_CODES.DUPLICATE_FOLDER_NAME;
    throw duplicateError;
  }

  // Klasörü oluştur
  try {
    const result = await query<{
      id: string;
      class_id: string;
      parent_id: string | null;
      name: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO folders (class_id, parent_id, name)
       VALUES ($1, $2, $3)
       RETURNING id, class_id, parent_id, name, created_at, updated_at`,
      [classId, parentId || null, trimmedName]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      classId: row.class_id,
      parentId: row.parent_id,
      name: row.name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch (err) {
    const error = err as Error & { code?: string };
    
    // PostgreSQL unique constraint violation
    if (error.code === '23505') {
      const duplicateError = new Error('Bu konumda aynı isimde bir klasör zaten var') as Error & { code: string };
      duplicateError.code = ERROR_CODES.DUPLICATE_FOLDER_NAME;
      throw duplicateError;
    }

    // PostgreSQL foreign key violation
    if (error.code === '23503') {
      const fkError = new Error('Geçersiz referans') as Error & { code: string };
      fkError.code = ERROR_CODES.INVALID_PARENT_FOLDER;
      throw fkError;
    }

    throw error;
  }
}


/**
 * Sınıfın root seviyesindeki klasör ve dosyaları getirir
 * @param classId - Sınıf ID
 * @param teacherId - Öğretmen ID (yetkilendirme için)
 * @returns Root seviyesindeki klasörler ve dosyalar
 */
export async function getRootContents(
  classId: string,
  teacherId: string
): Promise<FolderContents> {
  // Sınıfın varlığını ve sahipliğini kontrol et
  const classResult = await query(
    'SELECT id, teacher_id FROM classes WHERE id = $1',
    [classId]
  );

  if (classResult.rows.length === 0) {
    const error = new Error('Sınıf bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  if (classResult.rows[0].teacher_id !== teacherId) {
    const error = new Error('Bu kaynağa erişim izniniz yok') as Error & { code: string };
    error.code = ERROR_CODES.FORBIDDEN;
    throw error;
  }

  // Root seviyesindeki klasörleri getir (parent_id IS NULL)
  const foldersResult = await query<{
    id: string;
    class_id: string;
    parent_id: string | null;
    name: string;
    created_at: Date;
    updated_at: Date;
  }>(
    `SELECT id, class_id, parent_id, name, created_at, updated_at
     FROM folders
     WHERE class_id = $1 AND parent_id IS NULL
     ORDER BY created_at DESC`,
    [classId]
  );

  // Root seviyesindeki dosyaları getir (folder_id IS NULL)
  const filesResult = await query<{
    id: string;
    class_id: string;
    display_name: string;
    storage_path: string;
    file_extension: string;
    mime_type: string | null;
    size_bytes: number;
    category: string;
    folder_id: string | null;
    uploaded_at: Date;
    updated_at: Date;
  }>(
    `SELECT id, class_id, display_name, storage_path, file_extension,
            mime_type, size_bytes, category, folder_id, uploaded_at, updated_at
     FROM files
     WHERE class_id = $1 AND folder_id IS NULL
     ORDER BY uploaded_at DESC`,
    [classId]
  );

  const folders: Folder[] = foldersResult.rows.map((row) => ({
    id: row.id,
    classId: row.class_id,
    parentId: row.parent_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const files: FileRecord[] = filesResult.rows.map((row) => ({
    id: row.id,
    classId: row.class_id,
    displayName: row.display_name,
    storagePath: row.storage_path,
    fileExtension: row.file_extension,
    mimeType: row.mime_type || undefined,
    sizeBytes: row.size_bytes,
    category: row.category as 'performans' | 'proje',
    folderId: row.folder_id,
    uploadedAt: row.uploaded_at,
    updatedAt: row.updated_at,
  }));

  return { folders, files };
}

/**
 * Belirli bir klasörün içeriğini getirir (alt klasörler ve dosyalar)
 * @param folderId - Klasör ID
 * @param teacherId - Öğretmen ID (yetkilendirme için)
 * @returns Klasörün içindeki alt klasörler ve dosyalar
 */
export async function getFolderContents(
  folderId: string,
  teacherId: string
): Promise<FolderContents> {
  // Klasörün varlığını kontrol et ve sınıf bilgisini al
  const folderResult = await query<{
    id: string;
    class_id: string;
    parent_id: string | null;
    name: string;
  }>(
    'SELECT id, class_id, parent_id, name FROM folders WHERE id = $1',
    [folderId]
  );

  if (folderResult.rows.length === 0) {
    const error = new Error('Klasör bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.FOLDER_NOT_FOUND;
    throw error;
  }

  const folder = folderResult.rows[0];

  // Sınıfın sahipliğini kontrol et
  const classResult = await query(
    'SELECT id, teacher_id FROM classes WHERE id = $1',
    [folder.class_id]
  );

  if (classResult.rows.length === 0) {
    const error = new Error('Sınıf bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  if (classResult.rows[0].teacher_id !== teacherId) {
    const error = new Error('Bu kaynağa erişim izniniz yok') as Error & { code: string };
    error.code = ERROR_CODES.FORBIDDEN;
    throw error;
  }

  // Alt klasörleri getir (parent_id equals folderId)
  const subfoldersResult = await query<{
    id: string;
    class_id: string;
    parent_id: string | null;
    name: string;
    created_at: Date;
    updated_at: Date;
  }>(
    `SELECT id, class_id, parent_id, name, created_at, updated_at
     FROM folders
     WHERE parent_id = $1
     ORDER BY created_at DESC`,
    [folderId]
  );

  // Klasördeki dosyaları getir (folder_id equals folderId)
  const filesResult = await query<{
    id: string;
    class_id: string;
    display_name: string;
    storage_path: string;
    file_extension: string;
    mime_type: string | null;
    size_bytes: number;
    category: string;
    folder_id: string | null;
    uploaded_at: Date;
    updated_at: Date;
  }>(
    `SELECT id, class_id, display_name, storage_path, file_extension,
            mime_type, size_bytes, category, folder_id, uploaded_at, updated_at
     FROM files
     WHERE folder_id = $1
     ORDER BY uploaded_at DESC`,
    [folderId]
  );

  const folders: Folder[] = subfoldersResult.rows.map((row) => ({
    id: row.id,
    classId: row.class_id,
    parentId: row.parent_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const files: FileRecord[] = filesResult.rows.map((row) => ({
    id: row.id,
    classId: row.class_id,
    displayName: row.display_name,
    storagePath: row.storage_path,
    fileExtension: row.file_extension,
    mimeType: row.mime_type || undefined,
    sizeBytes: row.size_bytes,
    category: row.category as 'performans' | 'proje',
    folderId: row.folder_id,
    uploadedAt: row.uploaded_at,
    updatedAt: row.updated_at,
  }));

  return { folders, files };
}

/**
 * Belirli bir klasör için breadcrumb yolunu getirir (root'tan mevcut klasöre)
 * @param folderId - Klasör ID
 * @returns Root'tan mevcut klasöre kadar breadcrumb segmentleri dizisi
 */
export async function getBreadcrumbPath(
  folderId: string
): Promise<BreadcrumbSegment[]> {
  const path: BreadcrumbSegment[] = [];
  let currentId: string | null = folderId;

  // Klasörün varlığını kontrol et
  const folderCheckResult = await query(
    'SELECT id FROM folders WHERE id = $1',
    [folderId]
  );

  if (folderCheckResult.rows.length === 0) {
    const error = new Error('Klasör bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.FOLDER_NOT_FOUND;
    throw error;
  }

  // Parent_id zincirini takip ederek root'a kadar çık
  while (currentId !== null) {
    const result = await query<{
      id: string;
      name: string;
      parent_id: string | null;
    }>(
      'SELECT id, name, parent_id FROM folders WHERE id = $1',
      [currentId]
    );

    if (result.rows.length === 0) {
      // Bu duruma normalde gelmemeli, çünkü referential integrity var
      break;
    }

    const folder: { id: string; name: string; parent_id: string | null } = result.rows[0];
    path.unshift({ id: folder.id, name: folder.name });
    currentId = folder.parent_id;
  }

  return path;
}

/**
 * Klasörü yeniden adlandırır
 * @param folderId - Klasör ID
 * @param teacherId - Öğretmen ID (yetkilendirme için)
 * @param newName - Yeni klasör adı
 * @returns Güncellenmiş klasör kaydı
 */
export async function renameFolder(
  folderId: string,
  teacherId: string,
  newName: string
): Promise<Folder> {
  // Yeni ad validasyonu
  const trimmedName = newName.trim();
  
  if (!trimmedName) {
    const error = new Error('Klasör adı boş olamaz') as Error & { code: string };
    error.code = ERROR_CODES.FOLDER_NAME_EMPTY;
    throw error;
  }

  if (trimmedName.length > 200) {
    const error = new Error('Klasör adı en fazla 200 karakter olabilir') as Error & { code: string };
    error.code = ERROR_CODES.FOLDER_NAME_TOO_LONG;
    throw error;
  }

  // Klasörün varlığını kontrol et ve sınıf bilgisini al
  const folderResult = await query<{
    id: string;
    class_id: string;
    parent_id: string | null;
    name: string;
  }>(
    'SELECT id, class_id, parent_id, name FROM folders WHERE id = $1',
    [folderId]
  );

  if (folderResult.rows.length === 0) {
    const error = new Error('Klasör bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.FOLDER_NOT_FOUND;
    throw error;
  }

  const folder = folderResult.rows[0];

  // Sınıfın sahipliğini kontrol et
  const classResult = await query(
    'SELECT id, teacher_id FROM classes WHERE id = $1',
    [folder.class_id]
  );

  if (classResult.rows.length === 0) {
    const error = new Error('Sınıf bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  if (classResult.rows[0].teacher_id !== teacherId) {
    const error = new Error('Bu kaynağa erişim izniniz yok') as Error & { code: string };
    error.code = ERROR_CODES.FORBIDDEN;
    throw error;
  }

  // Aynı konumda aynı isimde başka klasör olup olmadığını kontrol et
  const duplicateCheckResult = await query(
    folder.parent_id
      ? 'SELECT id FROM folders WHERE class_id = $1 AND parent_id = $2 AND name = $3 AND id != $4'
      : 'SELECT id FROM folders WHERE class_id = $1 AND parent_id IS NULL AND name = $2 AND id != $3',
    folder.parent_id 
      ? [folder.class_id, folder.parent_id, trimmedName, folderId]
      : [folder.class_id, trimmedName, folderId]
  );

  if (duplicateCheckResult.rows.length > 0) {
    const error = new Error('Bu konumda aynı isimde bir klasör zaten var') as Error & { code: string };
    error.code = ERROR_CODES.DUPLICATE_FOLDER_NAME;
    throw error;
  }

  // Klasör adını güncelle
  try {
    const result = await query<{
      id: string;
      class_id: string;
      parent_id: string | null;
      name: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `UPDATE folders
       SET name = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, class_id, parent_id, name, created_at, updated_at`,
      [trimmedName, folderId]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      classId: row.class_id,
      parentId: row.parent_id,
      name: row.name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch (err) {
    const error = err as Error & { code?: string };
    
    // PostgreSQL unique constraint violation
    if (error.code === '23505') {
      const duplicateError = new Error('Bu konumda aynı isimde bir klasör zaten var') as Error & { code: string };
      duplicateError.code = ERROR_CODES.DUPLICATE_FOLDER_NAME;
      throw duplicateError;
    }

    throw error;
  }
}

/**
 * Klasörü ve içindeki tüm içeriği siler (cascade delete)
 * @param folderId - Klasör ID
 * @param teacherId - Öğretmen ID (yetkilendirme için)
 */
export async function deleteFolder(
  folderId: string,
  teacherId: string
): Promise<void> {
  // Klasörün varlığını kontrol et ve sınıf bilgisini al
  const folderResult = await query<{
    id: string;
    class_id: string;
  }>(
    'SELECT id, class_id FROM folders WHERE id = $1',
    [folderId]
  );

  if (folderResult.rows.length === 0) {
    const error = new Error('Klasör bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.FOLDER_NOT_FOUND;
    throw error;
  }

  const folder = folderResult.rows[0];

  // Sınıfın sahipliğini kontrol et
  const classResult = await query(
    'SELECT id, teacher_id FROM classes WHERE id = $1',
    [folder.class_id]
  );

  if (classResult.rows.length === 0) {
    const error = new Error('Sınıf bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  if (classResult.rows[0].teacher_id !== teacherId) {
    const error = new Error('Bu kaynağa erişim izniniz yok') as Error & { code: string };
    error.code = ERROR_CODES.FORBIDDEN;
    throw error;
  }

  // Recursive CTE ile bu klasör ve tüm alt klasörlerdeki dosyaları bul
  const filesResult = await query<{
    id: string;
    storage_path: string;
  }>(
    `WITH RECURSIVE folder_tree AS (
       -- Base case: başlangıç klasörü
       SELECT id FROM folders WHERE id = $1
       UNION
       -- Recursive case: alt klasörler
       SELECT f.id FROM folders f
       INNER JOIN folder_tree ft ON f.parent_id = ft.id
     )
     SELECT f.id, f.storage_path
     FROM files f
     WHERE f.folder_id IN (SELECT id FROM folder_tree)`,
    [folderId]
  );

  const filesToDelete = filesResult.rows;

  // Transaction içinde klasörü sil (CASCADE ile dosyalar ve alt klasörler de silinir)
  await withTransaction(async (client: PoolClient) => {
    await client.query('DELETE FROM folders WHERE id = $1', [folderId]);
  });

  // Transaction başarılı olduysa, fiziksel dosyaları sil
  // Hata durumunda loglama yap ama transaction tamamlanmış olduğu için devam et
  for (const file of filesToDelete) {
    try {
      if (fs.existsSync(file.storage_path)) {
        fs.unlinkSync(file.storage_path);
      }
    } catch (storageErr) {
      console.error(
        `Fiziksel dosya silinirken hata oluştu (file_id: ${file.id}, path: ${file.storage_path}):`,
        storageErr
      );
      // Devam et - DB'den silinmiş ama fiziksel dosya kalmış olabilir
      // Manuel temizleme için log tutuldu
    }
  }
}
