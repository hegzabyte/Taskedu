import { get, post, put, del, patch } from '../lib/api';
import type { Folder, FolderContents, BreadcrumbSegment, FileRecord } from '../types';

/**
 * POST /api/classes/:classId/folders
 * Yeni bir klasör oluşturur (root veya alt klasör olarak)
 */
export async function createFolder(
  classId: string,
  name: string,
  parentId?: string
): Promise<Folder> {
  return post<Folder>(`/classes/${classId}/folders`, {
    name,
    parentId: parentId || undefined,
  });
}

/**
 * GET /api/folders/:folderId/contents
 * Klasör içeriğini getirir (alt klasörler ve dosyalar)
 */
export async function getFolderContents(folderId: string): Promise<FolderContents> {
  return get<FolderContents>(`/folders/${folderId}/contents`);
}

/**
 * GET /api/classes/:classId/folders
 * Sınıfın root seviyesindeki içeriği getirir (klasörler ve dosyalar)
 */
export async function getRootContents(classId: string): Promise<FolderContents> {
  return get<FolderContents>(`/classes/${classId}/folders`);
}

/**
 * GET /api/folders/:folderId/path
 * Klasörün breadcrumb yolunu getirir (root'tan mevcut klasöre kadar)
 */
export async function getBreadcrumbPath(folderId: string): Promise<BreadcrumbSegment[]> {
  return get<BreadcrumbSegment[]>(`/folders/${folderId}/path`);
}

/**
 * PUT /api/folders/:folderId
 * Klasörü yeniden adlandırır
 */
export async function renameFolder(folderId: string, name: string): Promise<Folder> {
  return put<Folder>(`/folders/${folderId}`, { name });
}

/**
 * DELETE /api/folders/:folderId
 * Klasörü siler (cascade ile alt klasörler ve dosyalar da silinir)
 */
export async function deleteFolder(folderId: string): Promise<void> {
  return del<void>(`/folders/${folderId}`);
}

/**
 * PATCH /api/files/:fileId/move
 * Dosyayı başka bir klasöre taşır veya root'a taşır (folderId null ise)
 */
export async function moveFile(fileId: string, folderId: string | null): Promise<FileRecord> {
  return patch<FileRecord>(`/files/${fileId}/move`, { folderId });
}
