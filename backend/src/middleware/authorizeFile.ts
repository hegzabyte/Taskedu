/**
 * Dosya Yetkilendirme Middleware
 * Route parametresindeki :fileId ile dosyayı DB'den çeker,
 * öğretmen/öğrenci erişim kurallarını uygular.
 * Dosya yoksa 404, yetkisiz erişimde 403 döner.
 * Başarıda req.fileRecord'a atar ve next() çağırır.
 */

import { Request, Response, NextFunction } from 'express';
import { query } from '../db';
import { FileRecord, FileCategory } from '../types';
import { ERROR_CODES } from '../constants';
import { canUserAccessFile } from '../services/fileAccess.service';

interface FileWithTeacherRow {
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
  teacher_id: string | null;
}

export async function authorizeFile(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const fileId = req.params.fileId;
  const userId = req.userId || req.teacherId;
  const userRole = req.userRole;

  if (!userId) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  // Öğrenciler yalnızca kendi yükledikleri dosyaları silebilir (erişim kontrolü aşağıda yapılır)

  try {
    const result = await query<FileWithTeacherRow>(
      `SELECT f.id, f.class_id, f.display_name, f.storage_path, f.file_extension,
              f.mime_type, f.size_bytes, f.category, f.folder_id, f.uploaded_at, f.updated_at,
              c.teacher_id
       FROM files f
       LEFT JOIN classes c ON c.id = f.class_id
       WHERE f.id = $1`,
      [fileId]
    );

    const row = result.rows[0];
    if (!row) {
      res.status(404).json({ error: 'Dosya bulunamadı', code: ERROR_CODES.NOT_FOUND });
      return;
    }

    // Öğrenci DELETE isteği: canStudentAccessFile ile yetki kontrolü yapılır (aşağıda)
    // Öğrenciler yalnızca kendi klasörlerindeki dosyaları silebilir

    // Öğretmen: sınıfın teacher_id'si eşleşiyorsa direkt izin ver
    // (öğrenci yüklediği dosyalarda teacher_class_subjects zinciri yoksa da geçer)
    if (userRole === 'teacher' || !userRole) {
      const teacherClassCheck = await query<{ id: string }>(
        `SELECT id FROM teacher_class_subjects
         WHERE teacher_id = $1 AND class_id = $2
         LIMIT 1`,
        [userId, row.class_id]
      );
      if (teacherClassCheck.rows.length > 0) {
        const fileRecord: FileRecord = {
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
        req.fileRecord = fileRecord;
        next();
        return;
      }
    }

    const hasAccess = await canUserAccessFile(userId, userRole, {
      folder_id: row.folder_id,
      teacher_id: row.teacher_id,
    });

    if (!hasAccess) {
      res.status(403).json({ error: 'Bu kaynağa erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
      return;
    }

    const fileRecord: FileRecord = {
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

    req.fileRecord = fileRecord;
    next();
  } catch (err) {
    console.error('authorizeFile hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
}
