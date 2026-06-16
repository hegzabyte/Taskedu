/**
 * Dosya Yönetim Route'ları
 *
 * Class-scoped:
 *   GET    /api/classes/:classId/files         — Dosya listesi
 *   POST   /api/classes/:classId/files         — Dosya yükle
 *
 * File-scoped:
 *   PUT    /api/files/:fileId                  — Meta veri güncelle (ad, kategori)
 *   DELETE /api/files/:fileId                  — Dosyayı sil
 *   GET    /api/files/:fileId/content          — Dosya içeriğini oku (kod/TXT önizleme)
 *   PUT    /api/files/:fileId/content          — TXT içeriğini güncelle
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authorizeClass } from '../middleware/authorizeClass';
import { authorizeFile } from '../middleware/authorizeFile';
import { upload } from '../config/multer.config';
import { uploadFile, deleteFile, deleteFileById, updateFileMetadata } from '../services/file.service';
import { getFilesByClass } from '../services/search.service';
import { getFileContent } from '../services/filePreview.service';
import { updateFileContent } from '../services/textEditor.service';
import { ERROR_CODES } from '../constants';
import { UpdateFileMetadataRequest, UpdateFileContentRequest, FileListQuery } from '../types';
import multer from 'multer';

// ─────────────────────────────────────────────
// Class-scoped router
// Kullanım: app.use('/api/classes', classFileRouter)
// ─────────────────────────────────────────────
export const classFileRouter = Router({ mergeParams: true });

/**
 * GET /api/classes/:classId/files
 * Query parametreleri:
 *   - folderId: klasör ID'si (opsiyonel, null ise root seviye)
 *   - search: dosya adına göre case-insensitive arama (opsiyonel)
 *   - sortBy: sıralama alanı — 'displayName' | 'category' | 'uploadedAt' (varsayılan: 'uploadedAt')
 *   - sortOrder: sıralama yönü — 'asc' | 'desc' (varsayılan: 'desc')
 * 
 * Requirements: 7.1, 7.2, 7.3
 */
classFileRouter.get(
  '/:classId/files',
  authenticate,
  (req: Request, _res: Response, next: Function) => {
    // authorizeClass req.params.id üzerinden çalışır; classId'yi id olarak yansıt
    req.params.id = req.params.classId;
    next();
  },
  authorizeClass,
  async (req: Request, res: Response): Promise<void> => {
    const classId = req.params.classId;
    const { folderId, search, sortBy, sortOrder } = req.query as {
      folderId?: string;
      search?: string;
      sortBy?: string;
      sortOrder?: string;
    };

    const queryParams: FileListQuery = {
      search,
      sortBy: ['displayName', 'category', 'uploadedAt'].includes(sortBy ?? '')
        ? (sortBy as FileListQuery['sortBy'])
        : undefined,
      sortOrder: sortOrder === 'asc' ? 'asc' : sortOrder === 'desc' ? 'desc' : undefined,
    };

    try {
      let files;
      // If folderId provided, call getFilesByFolder
      if (folderId !== undefined) {
        const { getFilesByFolder } = await import('../services/search.service');
        // folderId can be string 'null' from query param, convert to actual null
        const folderIdValue = folderId === 'null' ? null : folderId;
        files = await getFilesByFolder(folderIdValue, classId, queryParams);
      } else {
        // If folderId not provided, use existing getFilesByClass (backward compatibility)
        files = await getFilesByClass(classId, queryParams);
      }
      
      // Return 200 with FileRecord array
      res.status(200).json(files);
    } catch (err) {
      console.error('Dosya listeleme hatası:', err);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * POST /api/classes/:classId/files
 * Multipart form-data:
 *   - file: yüklenecek dosya
 *   - displayName: görüntüleme adı
 *   - category: 'performans' | 'proje'
 *   - folderId: (optional) klasör ID'si
 * Query parameters:
 *   - folderId: (optional) klasör ID'si (alternatif olarak body'den alınabilir)
 * 
 * Requirements: 9.7, 5.1, 5.2
 */
classFileRouter.post(
  '/:classId/files',
  authenticate,
  (req, _res, next) => {
    // authorizeClass req.params.id üzerinden çalışır; classId'yi id olarak yansıt
    req.params.id = req.params.classId;
    next();
  },
  authorizeClass,
  (req: Request, res: Response, next: Function) => {
    // Multer hata yönetimi için özel wrapper
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const multerErr = err as Error & { code?: string };

        // Multer'ın kendi boyut aşımı hatası
        if (
          err instanceof multer.MulterError &&
          (err as multer.MulterError).code === 'LIMIT_FILE_SIZE'
        ) {
          res.status(400).json({
            error: 'Dosya boyutu 500 MB sınırını aşıyor',
            code: ERROR_CODES.FILE_TOO_LARGE,
          });
          return;
        }

        // Bizim fileFilter'ımızdaki desteklenmeyen uzantı hatası
        if (multerErr.code === ERROR_CODES.UNSUPPORTED_EXTENSION) {
          res.status(400).json({
            error: 'Bu dosya formatı desteklenmiyor',
            code: ERROR_CODES.UNSUPPORTED_EXTENSION,
          });
          return;
        }

        // Diğer multer hataları
        res.status(500).json({
          error: 'Dosya yükleme sırasında hata oluştu',
          code: ERROR_CODES.INTERNAL_ERROR,
        });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    if (!req.file) {
      res.status(400).json({
        error: 'Dosya bulunamadı',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
      return;
    }

    const { displayName, category, folderId: bodyFolderId } = req.body as { 
      displayName?: string; 
      category?: string; 
      folderId?: string;
    };
    const classId = req.params.classId;
    
    // Extract optional folderId from query string or body
    const folderId = (req.query.folderId as string) || bodyFolderId;

    // Kategori zorunlu
    if (!category || !category.trim()) {
      res.status(400).json({
        error: 'Ödev kategorisi seçilmeli',
        code: ERROR_CODES.CATEGORY_REQUIRED,
      });
      return;
    }

    try {
      // Pass folderId to uploadFile service function
      const fileRecord = await uploadFile(
        classId,
        req.file,
        displayName || req.file.originalname,
        category,
        folderId
      );
      res.status(201).json(fileRecord);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.CATEGORY_REQUIRED) {
        res.status(400).json({
          error: 'Ödev kategorisi seçilmeli',
          code: ERROR_CODES.CATEGORY_REQUIRED,
        });
        return;
      }

      if (error.code === ERROR_CODES.UNSUPPORTED_EXTENSION) {
        res.status(400).json({
          error: 'Bu dosya formatı desteklenmiyor',
          code: ERROR_CODES.UNSUPPORTED_EXTENSION,
        });
        return;
      }

      // Handle FOLDER_NOT_FOUND error with 404 response
      if (error.code === ERROR_CODES.FOLDER_NOT_FOUND) {
        res.status(404).json({
          error: 'Klasör bulunamadı',
          code: ERROR_CODES.FOLDER_NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.INVALID_PARENT_FOLDER) {
        res.status(400).json({
          error: 'Klasör farklı bir sınıfa ait',
          code: ERROR_CODES.INVALID_PARENT_FOLDER,
        });
        return;
      }

      console.error('Dosya yükleme hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

// ─────────────────────────────────────────────
// File-scoped router
// Kullanım: app.use('/api/files', fileRouter)
// ─────────────────────────────────────────────
export const fileRouter = Router();

/**
 * GET /api/files/:fileId/content
 * Kod veya TXT dosyasının içeriğini döndürür.
 * Dönüş: FileContentResponse { content, fileExtension, displayName, sizeBytes }
 */
fileRouter.get(
  '/:fileId/content',
  authenticate,
  authorizeFile,
  async (req: Request, res: Response): Promise<void> => {
    const fileId = req.params.fileId;

    try {
      const userId = req.userId || req.teacherId!;
      const contentResponse = await getFileContent(fileId, userId, req.userRole);
      res.status(200).json(contentResponse);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.UNSUPPORTED_EXTENSION) {
        res.status(400).json({
          error: 'Bu dosya türü önizleme için desteklenmiyor',
          code: ERROR_CODES.UNSUPPORTED_EXTENSION,
        });
        return;
      }

      if (error.code === ERROR_CODES.PREVIEW_TOO_LARGE) {
        res.status(400).json({
          error: 'Dosya önizleme için çok büyük, lütfen indirin',
          code: ERROR_CODES.PREVIEW_TOO_LARGE,
        });
        return;
      }

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Dosya bulunamadı',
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

      if (error.code === ERROR_CODES.STORAGE_ERROR) {
        res.status(500).json({
          error: 'Dosya içeriği yüklenirken bir hata oluştu',
          code: ERROR_CODES.STORAGE_ERROR,
        });
        return;
      }

      console.error('Dosya içeriği okuma hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * PUT /api/files/:fileId/content
 * TXT dosyasının içeriğini günceller.
 * Body: { content: string }
 */
fileRouter.put(
  '/:fileId/content',
  authenticate,
  authorizeFile,
  async (req: Request, res: Response): Promise<void> => {
    const fileId = req.params.fileId;
    const { content } = req.body as UpdateFileContentRequest;

    if (content === undefined || content === null) {
      res.status(400).json({
        error: 'İçerik alanı zorunludur',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
      return;
    }

    try {
      const updatedFile = await updateFileContent(fileId, req.teacherId!, content);
      res.status(200).json(updatedFile);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.UNSUPPORTED_EXTENSION) {
        res.status(400).json({
          error: 'Bu dosya türü metin editörüyle düzenlenemiyor',
          code: ERROR_CODES.UNSUPPORTED_EXTENSION,
        });
        return;
      }

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Dosya bulunamadı',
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

      if (error.code === ERROR_CODES.STORAGE_ERROR) {
        res.status(500).json({
          error: 'Dosya kaydedilirken bir hata oluştu',
          code: ERROR_CODES.STORAGE_ERROR,
        });
        return;
      }

      console.error('Dosya içeriği güncelleme hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * PUT /api/files/:fileId
 * Body: { displayName?: string, category?: string }
 * Dosya meta verilerini (ad ve/veya kategori) günceller
 */
fileRouter.put(
  '/:fileId',
  authenticate,
  authorizeFile,
  async (req: Request, res: Response): Promise<void> => {
    const { displayName, category } = req.body as UpdateFileMetadataRequest;
    const fileId = req.params.fileId;

    // Boş ad kontrolü
    if (displayName !== undefined && !displayName.trim()) {
      res.status(400).json({
        error: 'Dosya adı boş olamaz',
        code: ERROR_CODES.EMPTY_NAME,
      });
      return;
    }

    try {
      const updatedFile = await updateFileMetadata(
        fileId,
        req.teacherId!,
        displayName,
        category
      );
      res.status(200).json(updatedFile);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.EMPTY_NAME) {
        res.status(400).json({
          error: 'Dosya adı boş olamaz',
          code: ERROR_CODES.EMPTY_NAME,
        });
        return;
      }

      if (error.code === ERROR_CODES.CATEGORY_REQUIRED) {
        res.status(400).json({
          error: 'Geçersiz kategori değeri',
          code: ERROR_CODES.CATEGORY_REQUIRED,
        });
        return;
      }

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Dosya bulunamadı',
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

      console.error('Dosya meta veri güncelleme hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * GET /api/files/:fileId/download
 * Dosyayı indirir veya stream eder (video için range request desteği)
 * Token query parameter veya Authorization header ile gönderilebilir
 */
fileRouter.get(
  '/:fileId/download',
  async (req: Request, res: Response): Promise<void> => {
    const fileId = req.params.fileId;

    try {
      // Token'ı query param veya header'dan al
      const tokenFromQuery = req.query.token as string;
      const tokenFromHeader = req.headers.authorization?.replace('Bearer ', '');
      const token = tokenFromQuery || tokenFromHeader;

      if (!token) {
        res.status(401).json({
          error: 'Token eksik',
          code: ERROR_CODES.TOKEN_MISSING,
        });
        return;
      }

      // Token'ı doğrula
      const { verifyToken } = await import('../services/auth.service');
      let payload;
      try {
        payload = verifyToken(token);
      } catch {
        res.status(401).json({
          error: 'Geçersiz token',
          code: ERROR_CODES.TOKEN_INVALID,
        });
        return;
      }

      req.teacherId = payload.teacherId;
      req.userId = payload.userId;
      req.userRole = payload.role;

      const { query } = await import('../db');
      const { canUserAccessFile } = await import('../services/fileAccess.service');

      const fileResult = await query(
        'SELECT f.storage_path, f.display_name, f.file_extension, f.mime_type, f.size_bytes, f.folder_id, f.class_id, c.teacher_id FROM files f LEFT JOIN classes c ON f.class_id = c.id WHERE f.id = $1',
        [fileId]
      );

      if (fileResult.rows.length === 0) {
        res.status(404).json({ error: 'Dosya bulunamadı', code: ERROR_CODES.NOT_FOUND });
        return;
      }

      const file = fileResult.rows[0];
      const requestUserId = payload.userId ?? payload.teacherId ?? '';

      // Öğretmen: teacher_class_subjects üzerinden de erişim kontrolü yap
      let hasAccess = false;
      if (!payload.role || payload.role === 'teacher') {
        // teacher_class_subjects kontrolü
        const tcsCheck = await query<{ id: string }>(
          'SELECT id FROM teacher_class_subjects WHERE teacher_id = $1 AND class_id = $2 LIMIT 1',
          [requestUserId, file.class_id]
        );
        if (tcsCheck.rows.length > 0) {
          hasAccess = true;
        }
        // Fallback: fileAccessService kontrolü (folder hiyerarşisi veya teacher_id)
        if (!hasAccess) {
          hasAccess = await canUserAccessFile(requestUserId, payload.role, {
            folder_id: file.folder_id,
            teacher_id: file.teacher_id,
          });
        }
      } else {
        hasAccess = await canUserAccessFile(requestUserId, payload.role, {
          folder_id: file.folder_id,
          teacher_id: file.teacher_id,
        });
      }

      if (!hasAccess) {
        res.status(403).json({ error: 'Bu kaynağa erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
        return;
      }

      const fs = await import('fs');
      const path = await import('path');
      // storage_path relative ise (örn. "uploads/uuid.ext"), proje köküne göre çöz
      const filePath = path.isAbsolute(file.storage_path)
        ? file.storage_path
        : path.resolve(process.cwd(), file.storage_path);

      if (!fs.existsSync(filePath)) {
        res.status(404).json({
          error: 'Dosya depolamada bulunamadı',
          code: ERROR_CODES.STORAGE_ERROR,
        });
        return;
      }

      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      const range = req.headers.range;

      // Video için range request desteği
      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        const chunkSize = end - start + 1;
        const fileStream = fs.createReadStream(filePath, { start, end });

        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkSize,
          'Content-Type': file.mime_type || 'application/octet-stream',
        });

        fileStream.pipe(res);
      } else {
        // Normal download
        res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
        res.setHeader('Content-Length', fileSize);
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.display_name)}${file.file_extension}"`);
        
        const fileStream = fs.createReadStream(filePath);
        fileStream.pipe(res);
      }
    } catch (err) {
      console.error('Dosya indirme hatası:', err);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * DELETE /api/files/:fileId
 * Dosyayı depolama ve DB'den siler
 * Öğretmenler: sınıflarına ait tüm dosyaları silebilir
 * Öğrenciler: authorizeFile erişim kontrolünden geçen dosyaları silebilir (kendi klasörleri)
 */
fileRouter.delete(
  '/:fileId',
  authenticate,
  authorizeFile,
  async (req: Request, res: Response): Promise<void> => {
    const fileId = req.params.fileId;

    try {
      // authorizeFile zaten yetki kontrolü yaptı.
      // Öğrenci için teacherId boştur; deleteFileById doğrudan siler.
      if (req.userRole === 'student') {
        await deleteFileById(fileId);
      } else {
        await deleteFile(fileId, req.teacherId!);
      }
      res.status(204).send();
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.STORAGE_ERROR) {
        res.status(500).json({
          error: 'Dosya silinirken bir hata oluştu',
          code: ERROR_CODES.STORAGE_ERROR,
        });
        return;
      }

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Dosya bulunamadı',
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

      console.error('Dosya silme hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * PATCH /api/files/:fileId/move
 * Body: { folderId: string | null }
 * Move file to a different folder or to root level
 * 
 * Requirements: 9.8, 6.1, 6.2
 */
fileRouter.patch(
  '/:fileId/move',
  authenticate,
  authorizeFile,
  async (req: Request, res: Response): Promise<void> => {
    const fileId = req.params.fileId;
    // Extract folderId (string | null) from body
    const { folderId } = req.body as { folderId: string | null };

    try {
      // Call moveFile service function
      const { moveFile } = await import('../services/file.service');
      const updatedFile = await moveFile(fileId, req.teacherId!, folderId);
      
      // Return 200 with updated FileRecord
      res.status(200).json(updatedFile);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Dosya bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.FOLDER_NOT_FOUND) {
        res.status(404).json({
          error: 'Hedef klasör bulunamadı',
          code: ERROR_CODES.FOLDER_NOT_FOUND,
        });
        return;
      }

      if (error.code === ERROR_CODES.INVALID_PARENT_FOLDER) {
        res.status(400).json({
          error: 'Klasör farklı bir sınıfa ait',
          code: ERROR_CODES.INVALID_PARENT_FOLDER,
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

      console.error('Dosya taşıma hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);
