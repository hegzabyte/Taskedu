/**
 * Ders ve Sınıf-Ders Erişim Route'ları
 *
 * GET  /api/subjects                                       — Mevcut dersleri listele (public)
 * GET  /api/classes                                        — Mevcut sınıfları listele (public)
 * POST /api/classes/:classId/subjects/:subjectId/access    — Sınıfa ders erişimi aç (teacher)
 * DELETE /api/classes/:classId/subjects/:subjectId/access  — Sınıftan ders erişimini kapat (teacher)
 *
 * Requirements: 4.2, 4.3, 6.2, 6.4
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireRole } from '../middleware/authorizeRole';
import { ensureClassFolder } from '../services/registration.service';
import { query, getClient } from '../db';
import { ERROR_CODES } from '../constants';

const router = Router();

/**
 * GET /api/subjects
 * Sistemdeki tüm dersleri listeler.
 * Auth gerektirmez — kayıt formları için açık endpoint (Req 4.2).
 */
router.get('/subjects', async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await query<{ id: string; name: string; created_at: Date }>(
      'SELECT id, name, created_at FROM subjects ORDER BY name ASC'
    );
    res.status(200).json(result.rows);
  } catch (err) {
    console.error('Ders listeleme hatası:', err);
    res.status(500).json({
      error: 'Sunucu hatası',
      code: ERROR_CODES.INTERNAL_ERROR,
    });
  }
});

/**
 * GET /api/classes
 * Sistemdeki tüm sınıfları listeler.
 * Auth gerektirmez — kayıt formları için açık endpoint (Req 4.2).
 */
router.get('/classes', async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await query<{
      id: string;
      name: string;
      branch: string | null;
      created_at: Date;
    }>('SELECT id, name, branch, created_at FROM classes ORDER BY name ASC, branch ASC');
    res.status(200).json(result.rows);
  } catch (err) {
    console.error('Sınıf listeleme hatası:', err);
    res.status(500).json({
      error: 'Sunucu hatası',
      code: ERROR_CODES.INTERNAL_ERROR,
    });
  }
});

/**
 * POST /api/classes/:classId/subjects/:subjectId/access
 * Belirtilen sınıfa bir dersin erişimini açar.
 * Öğretmen rolü gerektirir (Req 4.3).
 * ensureClassFolder çağrısı ile Sınıf_Klasörü oluşturur (Req 6.2).
 */
router.post(
  '/classes/:classId/subjects/:subjectId/access',
  authenticate,
  requireRole('teacher'),
  async (req: Request, res: Response): Promise<void> => {
    const { classId, subjectId } = req.params;
    const teacherId = req.userId!;

    // Sınıfın varlığını kontrol et
    const classResult = await query<{ id: string; name: string; branch: string | null }>(
      'SELECT id, name, branch FROM classes WHERE id = $1',
      [classId]
    );

    if (classResult.rows.length === 0) {
      res.status(404).json({
        error: 'Sınıf bulunamadı',
        code: ERROR_CODES.CLASS_NOT_FOUND,
      });
      return;
    }

    const classRecord = classResult.rows[0];
    const className = classRecord.branch
      ? `${classRecord.name}-${classRecord.branch}`
      : classRecord.name;

    // Dersin varlığını kontrol et
    const subjectResult = await query<{ id: string; name: string }>(
      'SELECT id, name FROM subjects WHERE id = $1',
      [subjectId]
    );

    if (subjectResult.rows.length === 0) {
      res.status(404).json({
        error: 'Ders bulunamadı',
        code: ERROR_CODES.SUBJECT_NOT_FOUND,
      });
      return;
    }

    // Bu öğretmenin bu derse ait subject_folder_id'sini bul
    const teacherSubjectResult = await query<{ folder_id: string }>(
      'SELECT folder_id FROM teacher_subjects WHERE teacher_id = $1 AND subject_id = $2',
      [teacherId, subjectId]
    );

    if (teacherSubjectResult.rows.length === 0) {
      res.status(403).json({
        error: 'Bu ders için erişim yetkiniz yok',
        code: ERROR_CODES.FORBIDDEN,
      });
      return;
    }

    const subjectFolderId = teacherSubjectResult.rows[0].folder_id;

    const client = await getClient();
    try {
      await client.query('BEGIN');

      const classFolderId = await ensureClassFolder(
        subjectFolderId,
        classId,
        className,
        subjectId,
        client
      );

      await client.query('COMMIT');

      res.status(201).json({
        classId,
        subjectId,
        classFolderId,
        message: 'Ders erişimi açıldı',
      });
    } catch (err) {
      await client.query('ROLLBACK');
      const error = err as Error & { code?: string };
      console.error('Ders erişimi açma hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    } finally {
      client.release();
    }
  }
);

/**
 * DELETE /api/classes/:classId/subjects/:subjectId/access
 * Belirtilen sınıfın ders erişimini kapatır.
 * Yalnızca class_subject_access kaydını siler — klasörlere dokunmaz (Req 4.3, 6.4).
 * Öğretmen rolü gerektirir.
 */
router.delete(
  '/classes/:classId/subjects/:subjectId/access',
  authenticate,
  requireRole('teacher'),
  async (req: Request, res: Response): Promise<void> => {
    const { classId, subjectId } = req.params;
    const teacherId = req.userId!;

    // Öğretmenin bu derse sahip olup olmadığını kontrol et (yetki kontrolü)
    const teacherSubjectResult = await query<{ folder_id: string }>(
      'SELECT folder_id FROM teacher_subjects WHERE teacher_id = $1 AND subject_id = $2',
      [teacherId, subjectId]
    );

    if (teacherSubjectResult.rows.length === 0) {
      res.status(403).json({
        error: 'Bu ders için erişim yetkiniz yok',
        code: ERROR_CODES.FORBIDDEN,
      });
      return;
    }

    try {
      // class_subject_access kaydını sil — klasörlere dokunma (Req 4.3, 6.4)
      const deleteResult = await query(
        'DELETE FROM class_subject_access WHERE class_id = $1 AND subject_id = $2',
        [classId, subjectId]
      );

      if ((deleteResult.rowCount ?? 0) === 0) {
        res.status(404).json({
          error: 'Bu sınıf için ders erişimi bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      res.status(204).send();
    } catch (err) {
      console.error('Ders erişimi kaldırma hatası:', err);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

export default router;
