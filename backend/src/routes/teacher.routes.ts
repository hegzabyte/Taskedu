/**
 * Öğretmen Route'ları
 * Şube > Ders > Öğrenci gezinmesi
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/authenticate';
import { query } from '../db';
import { ERROR_CODES } from '../constants';
import { formatSectionName } from '../services/registration.service';

const router = Router();

/** Öğretmenin dersleri (geriye dönük) */
router.get('/subjects', authenticate, async (req: Request, res: Response): Promise<void> => {
  const userId = req.userId || req.teacherId;
  if (!userId) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  try {
    const result = await query<{
      subject_id: string;
      subject_name: string;
      folder_id: string;
    }>(
      `SELECT DISTINCT ts.subject_id, s.name AS subject_name, ts.folder_id
       FROM teacher_subjects ts
       JOIN subjects s ON s.id = ts.subject_id
       WHERE ts.teacher_id = $1
       ORDER BY s.name`,
      [userId]
    );
    res.status(200).json(result.rows);
  } catch (err) {
    console.error('Öğretmen dersleri getirme hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
});

/** Öğretmenin şubeleri */
router.get('/sections', authenticate, async (req: Request, res: Response): Promise<void> => {
  const userId = req.userId || req.teacherId;
  if (!userId) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  try {
    const result = await query<{
      class_id: string;
      grade: string;
      branch: string | null;
      section_folder_id: string | null;
    }>(
      `SELECT DISTINCT c.id AS class_id, c.name AS grade, c.branch, c.section_folder_id
       FROM teacher_class_subjects tcs
       JOIN classes c ON c.id = tcs.class_id
       WHERE tcs.teacher_id = $1
       ORDER BY c.name, c.branch`,
      [userId]
    );

    res.status(200).json(
      result.rows.map((r) => ({
        classId: r.class_id,
        sectionName: formatSectionName(r.grade, r.branch ?? ''),
        sectionFolderId: r.section_folder_id,
        grade: r.grade,
        branch: r.branch,
      }))
    );
  } catch (err) {
    console.error('Öğretmen şubeleri getirme hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
});

/** Bir şubedeki öğretmenin ders klasörleri */
router.get('/sections/:classId/subjects', authenticate, async (req: Request, res: Response): Promise<void> => {
  const userId = req.userId || req.teacherId;
  const { classId } = req.params;

  if (!userId) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  try {
    const result = await query<{
      subject_id: string;
      subject_name: string;
      subject_folder_id: string;
    }>(
      `SELECT tcs.subject_id, s.name AS subject_name, tcs.subject_folder_id
       FROM teacher_class_subjects tcs
       JOIN subjects s ON s.id = tcs.subject_id
       WHERE tcs.teacher_id = $1 AND tcs.class_id = $2
       ORDER BY s.name`,
      [userId, classId]
    );

    res.status(200).json(
      result.rows.map((r) => ({
        subjectId: r.subject_id,
        subjectName: r.subject_name,
        subjectFolderId: r.subject_folder_id,
      }))
    );
  } catch (err) {
    console.error('Şube dersleri getirme hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
});

/** Bir ders klasöründeki öğrenci klasörleri */
router.get('/subjects/:subjectFolderId/students', authenticate, async (req: Request, res: Response): Promise<void> => {
  const userId = req.userId || req.teacherId;
  const { subjectFolderId } = req.params;

  if (!userId) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  try {
    const access = await query(
      `SELECT id FROM teacher_class_subjects WHERE teacher_id = $1 AND subject_folder_id = $2`,
      [userId, subjectFolderId]
    );
    if (access.rows.length === 0) {
      res.status(403).json({ error: 'Bu derse erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
      return;
    }

    const tcsId = access.rows[0].id;

    const result = await query<{
      student_id: string;
      student_name: string;
      student_folder_id: string;
    }>(
      `SELECT ssf.student_id, u.full_name AS student_name, ssf.student_folder_id
       FROM student_subject_folders ssf
       JOIN users u ON u.id = ssf.student_id
       WHERE ssf.teacher_class_subject_id = $1
       ORDER BY u.full_name`,
      [tcsId]
    );

    res.status(200).json(
      result.rows.map((r) => ({
        studentId: r.student_id,
        studentName: r.student_name,
        studentFolderId: r.student_folder_id,
      }))
    );
  } catch (err) {
    console.error('Öğrenci listesi getirme hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
});

/** Geriye dönük */
router.get('/students/:classId', authenticate, async (req: Request, res: Response): Promise<void> => {
  const userId = req.userId || req.teacherId;
  const { classId } = req.params;

  if (!userId) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  try {
    const result = await query<{
      student_id: string;
      student_name: string;
      student_folder_id: string;
      subject_name: string;
    }>(
      `SELECT ssf.student_id, u.full_name AS student_name, ssf.student_folder_id, s.name AS subject_name
       FROM student_subject_folders ssf
       JOIN teacher_class_subjects tcs ON tcs.id = ssf.teacher_class_subject_id
       JOIN users u ON u.id = ssf.student_id
       JOIN subjects s ON s.id = tcs.subject_id
       WHERE tcs.teacher_id = $1 AND tcs.class_id = $2
       ORDER BY s.name, u.full_name`,
      [userId, classId]
    );

    res.status(200).json(result.rows);
  } catch (err) {
    console.error('Öğrenci listesi getirme hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
});

export default router;
