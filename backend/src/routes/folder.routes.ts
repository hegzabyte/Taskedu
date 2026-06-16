/**
 * Klasör Yönetim Route'ları
 *
 * Class-scoped:
 *   POST   /api/classes/:classId/folders           — Yeni klasör oluştur
 *   GET    /api/classes/:classId/folders           — Root klasör içeriğini getir
 *
 * Folder-scoped:
 *   GET    /api/folders/:folderId/contents         — Klasör içeriğini getir
 *   GET    /api/folders/:folderId/path             — Breadcrumb yolu getir
 *   PUT    /api/folders/:folderId                  — Klasörü yeniden adlandır
 *   DELETE /api/folders/:folderId                  — Klasörü sil
 *   POST   /api/folders/:folderId/files            — Klasöre dosya yükle (öğrenci/öğretmen)
 *   GET    /api/folders/:folderId/files            — Klasördeki dosyaları listele
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authorizeClass } from '../middleware/authorizeClass';
import { authorizeFolder, resolveStudentUploadFolder } from '../middleware/authorizeFolder';
import {
  createFolder,
  getRootContents,
  getFolderContents,
  getBreadcrumbPath,
  renameFolder,
  deleteFolder,
} from '../services/folder.service';
import { ERROR_CODES } from '../constants';
import { CreateFolderRequest, RenameFolderRequest } from '../types';
import { query } from '../db';
import { upload } from '../config/multer.config';
import multer from 'multer';

// ─────────────────────────────────────────────
// Class-scoped router
// Kullanım: app.use('/api/classes', classFolderRouter)
// ─────────────────────────────────────────────
export const classFolderRouter = Router({ mergeParams: true });

/**
 * POST /api/classes/:classId/folders
 * Body: { name: string, parentId?: string }
 * Yeni klasör oluşturur
 */
classFolderRouter.post(
  '/:classId/folders',
  authenticate,
  (req: Request, _res: Response, next: Function) => {
    // authorizeClass req.params.id üzerinden çalışır; classId'yi id olarak yansıt
    req.params.id = req.params.classId;
    next();
  },
  authorizeClass,
  async (req: Request, res: Response): Promise<void> => {
    const classId = req.params.classId;
    const { name, parentId } = req.body as CreateFolderRequest;

    if (!name || !name.trim()) {
      res.status(400).json({
        error: 'Klasör adı boş olamaz',
        code: ERROR_CODES.FOLDER_NAME_EMPTY,
      });
      return;
    }

    try {
      const folder = await createFolder(classId, req.teacherId!, name, parentId);
      res.status(201).json(folder);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.FOLDER_NAME_EMPTY) {
        res.status(400).json({
          error: 'Klasör adı boş olamaz',
          code: ERROR_CODES.FOLDER_NAME_EMPTY,
        });
        return;
      }

      if (error.code === ERROR_CODES.FOLDER_NAME_TOO_LONG) {
        res.status(400).json({
          error: 'Klasör adı en fazla 200 karakter olabilir',
          code: ERROR_CODES.FOLDER_NAME_TOO_LONG,
        });
        return;
      }

      if (error.code === ERROR_CODES.DUPLICATE_FOLDER_NAME) {
        res.status(400).json({
          error: 'Bu konumda aynı isimde bir klasör zaten var',
          code: ERROR_CODES.DUPLICATE_FOLDER_NAME,
        });
        return;
      }

      if (error.code === ERROR_CODES.FOLDER_NOT_FOUND) {
        res.status(404).json({
          error: 'Üst klasör bulunamadı',
          code: ERROR_CODES.FOLDER_NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.INVALID_PARENT_FOLDER) {
        res.status(400).json({
          error: 'Geçersiz üst klasör',
          code: ERROR_CODES.INVALID_PARENT_FOLDER,
        });
        return;
      }

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Sınıf bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.FORBIDDEN) {
        res.status(403).json({
          error: 'Bu kaynağa erişim izniniz yok',
          code: ERROR_CODES.FORBIDDEN,
        });
        return;
      }

      console.error('Klasör oluşturma hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * GET /api/classes/:classId/folders
 * Sınıfın root seviyesindeki klasör ve dosyaları getirir
 */
classFolderRouter.get(
  '/:classId/folders',
  authenticate,
  (req: Request, _res: Response, next: Function) => {
    // authorizeClass req.params.id üzerinden çalışır; classId'yi id olarak yansıt
    req.params.id = req.params.classId;
    next();
  },
  authorizeClass,
  async (req: Request, res: Response): Promise<void> => {
    const classId = req.params.classId;

    try {
      const contents = await getRootContents(classId, req.teacherId!);
      res.status(200).json(contents);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Sınıf bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.FORBIDDEN) {
        res.status(403).json({
          error: 'Bu kaynağa erişim izniniz yok',
          code: ERROR_CODES.FORBIDDEN,
        });
        return;
      }

      console.error('Root içerik getirme hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

// ─────────────────────────────────────────────
// Folder-scoped router
// Kullanım: app.use('/api/folders', folderRouter)
// ─────────────────────────────────────────────
export const folderRouter = Router();

/**
 * GET /api/folders/:folderId/info
 * Klasörün adı ve parent_id bilgisini döner (öğrenci sayfası için)
 */
folderRouter.get(
  '/:folderId/info',
  authenticate,
  async (req: Request, res: Response): Promise<void> => {
    const folderId = req.params.folderId;
    try {
      const result = await query<{ id: string; name: string; parent_id: string | null; class_id: string | null }>(
        'SELECT id, name, parent_id, class_id FROM folders WHERE id = $1',
        [folderId]
      );
      if (!result.rows[0]) {
        res.status(404).json({ error: 'Klasör bulunamadı', code: ERROR_CODES.FOLDER_NOT_FOUND });
        return;
      }
      res.status(200).json(result.rows[0]);
    } catch (err) {
      console.error('Klasör info hatası:', err);
      res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
    }
  }
);

/**
 * GET /api/folders/:folderId/contents
 * Klasörün içindeki alt klasörler ve dosyaları getirir
 */
folderRouter.get(
  '/:folderId/contents',
  authenticate,
  authorizeFolder,
  async (req: Request, res: Response): Promise<void> => {
    const folderId = req.params.folderId;
    const userRole = req.userRole;
    const userId = req.userId!;

    try {
      if (userRole === 'student') {
        const uploadFolderId = await resolveStudentUploadFolder(userId, folderId);
        const targetId = uploadFolderId ?? folderId;

        const filesResult = await query(
          `SELECT id, class_id, display_name, storage_path, file_extension, mime_type,
                  size_bytes, category, folder_id, uploaded_at, updated_at
           FROM files WHERE folder_id = $1 ORDER BY uploaded_at DESC`,
          [targetId]
        );

        res.status(200).json({
          folders: [],
          files: filesResult.rows.map((r: Record<string, unknown>) => ({
            id: r.id,
            classId: r.class_id,
            displayName: r.display_name,
            storagePath: r.storage_path,
            fileExtension: r.file_extension,
            mimeType: r.mime_type,
            sizeBytes: Number(r.size_bytes),
            category: r.category,
            folderId: r.folder_id,
            uploadedAt: r.uploaded_at,
            updatedAt: r.updated_at,
          })),
        });
        return;
      }

      if (userRole === 'teacher') {
        const isSubjectFolder = await query(
          `SELECT id FROM teacher_class_subjects WHERE teacher_id = $1 AND subject_folder_id = $2`,
          [userId, folderId]
        );

        if (isSubjectFolder.rows.length > 0) {
          const tcsId = isSubjectFolder.rows[0].id;
          const studentsResult = await query<{
            id: string;
            class_id: string;
            parent_id: string;
            name: string;
            created_at: Date;
            updated_at: Date;
          }>(
            `SELECT f.id, f.class_id, f.parent_id, f.name, f.created_at, f.updated_at
             FROM student_subject_folders ssf
             JOIN folders f ON f.id = ssf.student_folder_id
             WHERE ssf.teacher_class_subject_id = $1
             ORDER BY f.name`,
            [tcsId]
          );

          res.status(200).json({
            folders: studentsResult.rows.map((f) => ({
              id: f.id,
              classId: f.class_id,
              parentId: f.parent_id,
              name: f.name,
              createdAt: f.created_at,
              updatedAt: f.updated_at,
            })),
            files: [],
          });
          return;
        }
      }

      const contents = await getFolderContents(folderId, req.teacherId ?? userId);
      res.status(200).json(contents);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.FOLDER_NOT_FOUND) {
        res.status(404).json({ error: 'Klasör bulunamadı', code: ERROR_CODES.FOLDER_NOT_FOUND });
        return;
      }

      console.error('Klasör içeriği getirme hatası:', error);
      res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
    }
  }
);

/**
 * GET /api/folders/:folderId/path
 * Klasörün breadcrumb yolunu getirir (root'tan mevcut klasöre)
 */
folderRouter.get(
  '/:folderId/path',
  authenticate,
  async (req: Request, res: Response): Promise<void> => {
    const folderId = req.params.folderId;

    try {
      // Önce klasörün varlığını ve yetki kontrolü yap
      const folderResult = await query<{
        id: string;
        class_id: string;
      }>(
        'SELECT id, class_id FROM folders WHERE id = $1',
        [folderId]
      );

      if (folderResult.rows.length === 0) {
        res.status(404).json({
          error: 'Klasör bulunamadı',
          code: ERROR_CODES.FOLDER_NOT_FOUND,
        });
        return;
      }

      const folder = folderResult.rows[0];

      // Sınıfın sahipliğini kontrol et
      const classResult = await query(
        'SELECT id, teacher_id FROM classes WHERE id = $1',
        [folder.class_id]
      );

      if (classResult.rows.length === 0) {
        res.status(404).json({
          error: 'Sınıf bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      if (classResult.rows[0].teacher_id !== req.teacherId) {
        res.status(403).json({
          error: 'Bu kaynağa erişim izniniz yok',
          code: ERROR_CODES.FORBIDDEN,
        });
        return;
      }

      // Breadcrumb yolunu getir
      const path = await getBreadcrumbPath(folderId);
      res.status(200).json(path);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.FOLDER_NOT_FOUND) {
        res.status(404).json({
          error: 'Klasör bulunamadı',
          code: ERROR_CODES.FOLDER_NOT_FOUND,
        });
        return;
      }

      console.error('Breadcrumb yolu getirme hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * PUT /api/folders/:folderId
 * Body: { name: string }
 * Klasörü yeniden adlandırır
 */
folderRouter.put(
  '/:folderId',
  authenticate,
  async (req: Request, res: Response): Promise<void> => {
    const folderId = req.params.folderId;
    const { name } = req.body as RenameFolderRequest;

    if (!name || !name.trim()) {
      res.status(400).json({
        error: 'Klasör adı boş olamaz',
        code: ERROR_CODES.FOLDER_NAME_EMPTY,
      });
      return;
    }

    try {
      // Önce klasörün varlığını ve yetki kontrolü yap
      const folderResult = await query<{
        id: string;
        class_id: string;
      }>(
        'SELECT id, class_id FROM folders WHERE id = $1',
        [folderId]
      );

      if (folderResult.rows.length === 0) {
        res.status(404).json({
          error: 'Klasör bulunamadı',
          code: ERROR_CODES.FOLDER_NOT_FOUND,
        });
        return;
      }

      const folder = folderResult.rows[0];

      // Sınıfın sahipliğini kontrol et
      const classResult = await query(
        'SELECT id, teacher_id FROM classes WHERE id = $1',
        [folder.class_id]
      );

      if (classResult.rows.length === 0) {
        res.status(404).json({
          error: 'Sınıf bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      if (classResult.rows[0].teacher_id !== req.teacherId) {
        res.status(403).json({
          error: 'Bu kaynağa erişim izniniz yok',
          code: ERROR_CODES.FORBIDDEN,
        });
        return;
      }

      // Klasörü yeniden adlandır
      const updatedFolder = await renameFolder(folderId, req.teacherId!, name);
      res.status(200).json(updatedFolder);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.FOLDER_NAME_EMPTY) {
        res.status(400).json({
          error: 'Klasör adı boş olamaz',
          code: ERROR_CODES.FOLDER_NAME_EMPTY,
        });
        return;
      }

      if (error.code === ERROR_CODES.FOLDER_NAME_TOO_LONG) {
        res.status(400).json({
          error: 'Klasör adı en fazla 200 karakter olabilir',
          code: ERROR_CODES.FOLDER_NAME_TOO_LONG,
        });
        return;
      }

      if (error.code === ERROR_CODES.DUPLICATE_FOLDER_NAME) {
        res.status(400).json({
          error: 'Bu konumda aynı isimde bir klasör zaten var',
          code: ERROR_CODES.DUPLICATE_FOLDER_NAME,
        });
        return;
      }

      if (error.code === ERROR_CODES.FOLDER_NOT_FOUND) {
        res.status(404).json({
          error: 'Klasör bulunamadı',
          code: ERROR_CODES.FOLDER_NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Sınıf bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.FORBIDDEN) {
        res.status(403).json({
          error: 'Bu kaynağa erişim izniniz yok',
          code: ERROR_CODES.FORBIDDEN,
        });
        return;
      }

      console.error('Klasör yeniden adlandırma hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * DELETE /api/folders/:folderId
 * Klasörü ve içindeki tüm içeriği siler (cascade)
 */
folderRouter.delete(
  '/:folderId',
  authenticate,
  async (req: Request, res: Response): Promise<void> => {
    const folderId = req.params.folderId;

    try {
      // Önce klasörün varlığını ve yetki kontrolü yap
      const folderResult = await query<{
        id: string;
        class_id: string;
      }>(
        'SELECT id, class_id FROM folders WHERE id = $1',
        [folderId]
      );

      if (folderResult.rows.length === 0) {
        res.status(404).json({
          error: 'Klasör bulunamadı',
          code: ERROR_CODES.FOLDER_NOT_FOUND,
        });
        return;
      }

      const folder = folderResult.rows[0];

      // Sınıfın sahipliğini kontrol et
      const classResult = await query(
        'SELECT id, teacher_id FROM classes WHERE id = $1',
        [folder.class_id]
      );

      if (classResult.rows.length === 0) {
        res.status(404).json({
          error: 'Sınıf bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      if (classResult.rows[0].teacher_id !== req.teacherId) {
        res.status(403).json({
          error: 'Bu kaynağa erişim izniniz yok',
          code: ERROR_CODES.FORBIDDEN,
        });
        return;
      }

      // Klasörü sil
      await deleteFolder(folderId, req.teacherId!);
      res.status(204).send();
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.FOLDER_NOT_FOUND) {
        res.status(404).json({
          error: 'Klasör bulunamadı',
          code: ERROR_CODES.FOLDER_NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Sınıf bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.FORBIDDEN) {
        res.status(403).json({
          error: 'Bu kaynağa erişim izniniz yok',
          code: ERROR_CODES.FORBIDDEN,
        });
        return;
      }

      console.error('Klasör silme hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * POST /api/folders/:folderId/files
 * Klasöre dosya yükler. Öğrenci ve öğretmen kullanabilir.
 * authorizeFolder middleware ile erişim kontrol edilir.
 */
folderRouter.post(
  '/:folderId/files',
  authenticate,
  authorizeFolder,
  (req: Request, res: Response, next: Function) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const multerErr = err as Error & { code?: string };
        if (err instanceof multer.MulterError && (err as multer.MulterError).code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'Dosya boyutu 500 MB sınırını aşıyor', code: ERROR_CODES.FILE_TOO_LARGE });
          return;
        }
        if (multerErr.code === ERROR_CODES.UNSUPPORTED_EXTENSION) {
          res.status(400).json({ error: 'Bu dosya formatı desteklenmiyor', code: ERROR_CODES.UNSUPPORTED_EXTENSION });
          return;
        }
        res.status(500).json({ error: 'Dosya yükleme sırasında hata oluştu', code: ERROR_CODES.INTERNAL_ERROR });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    let folderId = req.params.folderId;
    const userId = req.userId!;
    const userRole = req.userRole;

    if (userRole === 'student') {
      const resolved = await resolveStudentUploadFolder(userId, folderId);
      if (resolved) folderId = resolved;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Dosya bulunamadı', code: ERROR_CODES.INTERNAL_ERROR });
      return;
    }

    const { displayName, category } = req.body as { displayName?: string; category?: string };

    if (!category || !category.trim()) {
      res.status(400).json({ error: 'Ödev kategorisi seçilmeli', code: ERROR_CODES.CATEGORY_REQUIRED });
      return;
    }

    try {
      // Klasörün class_id'sini bul (folder -> class_id zinciri)
      const folderResult = await query<{ id: string; class_id: string | null }>(
        'SELECT id, class_id FROM folders WHERE id = $1',
        [folderId]
      );

      if (!folderResult.rows[0]) {
        res.status(404).json({ error: 'Klasör bulunamadı', code: ERROR_CODES.FOLDER_NOT_FOUND });
        return;
      }

      const classId = folderResult.rows[0].class_id;

      const { uploadFile } = await import('../services/file.service');
      const fileRecord = await uploadFile(
        classId!,
        req.file,
        displayName || req.file.originalname,
        category,
        folderId
      );
      res.status(201).json(fileRecord);
    } catch (err) {
      const error = err as Error & { code?: string };
      if (error.code === ERROR_CODES.CATEGORY_REQUIRED) {
        res.status(400).json({ error: 'Ödev kategorisi seçilmeli', code: ERROR_CODES.CATEGORY_REQUIRED });
        return;
      }
      if (error.code === ERROR_CODES.UNSUPPORTED_EXTENSION) {
        res.status(400).json({ error: 'Bu dosya formatı desteklenmiyor', code: ERROR_CODES.UNSUPPORTED_EXTENSION });
        return;
      }
      console.error('Klasör dosya yükleme hatası:', error);
      res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
    }
  }
);

/**
 * GET /api/folders/:folderId/files
 * Klasördeki dosyaları listeler. Öğrenci ve öğretmen kullanabilir.
 */
folderRouter.get(
  '/:folderId/files',
  authenticate,
  authorizeFolder,
  async (req: Request, res: Response): Promise<void> => {
    let folderId = req.params.folderId;
    const userId = req.userId!;
    const userRole = req.userRole;

    if (userRole === 'student') {
      const resolved = await resolveStudentUploadFolder(userId, folderId);
      if (resolved) folderId = resolved;
    }

    try {
      const result = await query(
        `SELECT id, class_id, display_name, storage_path, file_extension, mime_type,
                size_bytes, category, folder_id, uploaded_at, updated_at
         FROM files WHERE folder_id = $1
         ORDER BY uploaded_at DESC`,
        [folderId]
      );
      res.status(200).json(result.rows.map((r: any) => ({
        id: r.id,
        classId: r.class_id,
        displayName: r.display_name,
        storagePath: r.storage_path,
        fileExtension: r.file_extension,
        mimeType: r.mime_type,
        sizeBytes: Number(r.size_bytes),
        category: r.category,
        folderId: r.folder_id,
        uploadedAt: r.uploaded_at,
        updatedAt: r.updated_at,
      })));
    } catch (err) {
      console.error('Klasör dosya listeleme hatası:', err);
      res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
    }
  }
);
