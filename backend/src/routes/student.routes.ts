/**
 * Öğrenci Route'ları
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/authenticate';
import { query } from '../db';
import { ERROR_CODES } from '../constants';
import { formatSectionName, syncStudentSubjectFolders } from '../services/registration.service';

const router = Router();

/** Öğrencinin şubesindeki ders klasörleri (görünür: ders adı, gizli: student_folder_id) */
router.get('/subjects', authenticate, async (req: Request, res: Response): Promise<void> => {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  try {
    await syncStudentSubjectFolders(userId);

    const result = await query<{
      subject_name: string;
      subject_folder_id: string;
      student_folder_id: string;
      section_name: string;
      class_id: string;
    }>(
      `SELECT s.name AS subject_name,
              tcs.subject_folder_id,
              ssf.student_folder_id,
              CONCAT(c.name, '/', c.branch) AS section_name,
              c.id AS class_id
       FROM student_subject_folders ssf
       JOIN teacher_class_subjects tcs ON tcs.id = ssf.teacher_class_subject_id
       JOIN subjects s ON s.id = tcs.subject_id
       JOIN classes c ON c.id = tcs.class_id
       WHERE ssf.student_id = $1
       ORDER BY s.name`,
      [userId]
    );

    res.status(200).json(
      result.rows.map((r) => ({
        subjectName: r.subject_name,
        subjectFolderId: r.subject_folder_id,
        studentFolderId: r.student_folder_id,
        sectionName: r.section_name,
        classId: r.class_id,
      }))
    );
  } catch (err) {
    console.error('Öğrenci dersleri getirme hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
});

/** Geriye dönük uyumluluk */
router.get('/enrollments', authenticate, async (req: Request, res: Response): Promise<void> => {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  try {
    const result = await query<{
      student_folder_id: string;
      class_id: string;
      class_name: string;
      class_branch: string | null;
    }>(
      `SELECT ssf.student_folder_id, c.id AS class_id, c.name AS class_name, c.branch AS class_branch
       FROM student_subject_folders ssf
       JOIN teacher_class_subjects tcs ON tcs.id = ssf.teacher_class_subject_id
       JOIN classes c ON c.id = tcs.class_id
       WHERE ssf.student_id = $1`,
      [userId]
    );

    if (result.rows.length > 0) {
      res.status(200).json(result.rows);
      return;
    }

    const legacy = await query(
      `SELECT se.student_folder_id, se.class_id, c.name AS class_name, c.branch AS class_branch
       FROM student_enrollments se
       JOIN classes c ON c.id = se.class_id
       WHERE se.student_id = $1`,
      [userId]
    );
    res.status(200).json(legacy.rows);
  } catch (err) {
    console.error('Enrollment getirme hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
});

/** Öğrencinin şube bilgisi */
router.get('/section', authenticate, async (req: Request, res: Response): Promise<void> => {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  try {
    const result = await query<{ name: string; branch: string | null; class_id: string }>(
      `SELECT c.name, c.branch, c.id AS class_id
       FROM student_enrollments se
       JOIN classes c ON c.id = se.class_id
       WHERE se.student_id = $1
       LIMIT 1`,
      [userId]
    );

    if (result.rows.length === 0) {
      const alt = await query<{ name: string; branch: string | null; class_id: string }>(
        `SELECT c.name, c.branch, c.id AS class_id
         FROM student_subject_folders ssf
         JOIN teacher_class_subjects tcs ON tcs.id = ssf.teacher_class_subject_id
         JOIN classes c ON c.id = tcs.class_id
         WHERE ssf.student_id = $1 LIMIT 1`,
        [userId]
      );
      if (alt.rows.length === 0) {
        res.status(404).json({ error: 'Şube bulunamadı', code: ERROR_CODES.CLASS_NOT_FOUND });
        return;
      }
      const c = alt.rows[0];
      res.status(200).json({
        classId: c.class_id,
        sectionName: formatSectionName(c.name, c.branch ?? ''),
        grade: c.name,
        branch: c.branch,
      });
      return;
    }

    const c = result.rows[0];
    res.status(200).json({
      classId: c.class_id,
      sectionName: formatSectionName(c.name, c.branch ?? ''),
      grade: c.name,
      branch: c.branch,
    });
  } catch (err) {
    console.error('Şube getirme hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
});

export default router;
