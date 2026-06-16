/**
 * Klasör Yetkilendirme Middleware
 *
 * Öğretmen: teacher_class_subjects üzerinden ders klasörü ve altı
 * Öğrenci: student_subject_folders üzerinden kendi gizli klasörü
 */

import { Request, Response, NextFunction } from 'express';
import { query } from '../db';
import { ERROR_CODES } from '../constants';

async function getFolderAncestorIds(folderId: string): Promise<Set<string>> {
  const result = await query<{ id: string }>(
    `WITH RECURSIVE ancestors AS (
       SELECT id, parent_id FROM folders WHERE id = $1
       UNION ALL
       SELECT f.id, f.parent_id FROM folders f JOIN ancestors a ON f.id = a.parent_id
     )
     SELECT id FROM ancestors`,
    [folderId]
  );
  return new Set(result.rows.map((r) => r.id));
}

export async function authorizeFolder(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const folderId = req.params.folderId ?? req.params.id;
  const userId = req.userId;
  const userRole = req.userRole;

  if (!userId || !userRole) {
    res.status(401).json({ error: 'Token eksik', code: ERROR_CODES.TOKEN_MISSING });
    return;
  }

  if (!folderId) {
    next();
    return;
  }

  try {
    if (userRole === 'teacher') {
      await authorizeTeacherFolder(req, res, next, userId, folderId);
    } else if (userRole === 'student') {
      await authorizeStudentFolder(req, res, next, userId, folderId);
    } else {
      res.status(403).json({ error: 'Bu işlem için yetkiniz yok', code: ERROR_CODES.FORBIDDEN });
    }
  } catch (err) {
    console.error('authorizeFolder hatası:', err);
    res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
  }
}

async function authorizeTeacherFolder(
  req: Request,
  res: Response,
  next: NextFunction,
  teacherId: string,
  folderId: string
): Promise<void> {
  const subjectFolders = await query<{ subject_folder_id: string }>(
    'SELECT subject_folder_id FROM teacher_class_subjects WHERE teacher_id = $1',
    [teacherId]
  );

  if (subjectFolders.rows.length === 0) {
    const legacy = await query<{ folder_id: string }>(
      'SELECT folder_id FROM teacher_subjects WHERE teacher_id = $1',
      [teacherId]
    );
    if (legacy.rows.length === 0) {
      res.status(403).json({ error: 'Bu klasöre erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
      return;
    }
    const ancestorIds = await getFolderAncestorIds(folderId);
    const hasLegacy = legacy.rows.some((row) => ancestorIds.has(row.folder_id));
    if (!hasLegacy) {
      res.status(403).json({ error: 'Bu klasöre erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
      return;
    }
    next();
    return;
  }

  const ancestorIds = await getFolderAncestorIds(folderId);
  const hasAccess = subjectFolders.rows.some((row) => ancestorIds.has(row.subject_folder_id));

  if (!hasAccess) {
    res.status(403).json({ error: 'Bu klasöre erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
    return;
  }

  next();
}

async function authorizeStudentFolder(
  req: Request,
  res: Response,
  next: NextFunction,
  studentId: string,
  folderId: string
): Promise<void> {
  const studentFolders = await query<{ student_folder_id: string }>(
    'SELECT student_folder_id FROM student_subject_folders WHERE student_id = $1',
    [studentId]
  );

  if (studentFolders.rows.length === 0) {
    const legacy = await query<{ student_folder_id: string }>(
      'SELECT student_folder_id FROM student_enrollments WHERE student_id = $1',
      [studentId]
    );
    if (legacy.rows.length === 0) {
      res.status(403).json({ error: 'Bu klasöre erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
      return;
    }
    const ancestorIds = await getFolderAncestorIds(folderId);
    const hasLegacy = legacy.rows.some((row) => ancestorIds.has(row.student_folder_id));
    if (!hasLegacy) {
      res.status(403).json({ error: 'Bu klasöre erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
      return;
    }
    next();
    return;
  }

  const isOwnFolder = studentFolders.rows.some((row) => row.student_folder_id === folderId);
  if (isOwnFolder && req.method === 'DELETE') {
    res.status(403).json({ error: 'Kendi klasörünüzü silemezsiniz', code: ERROR_CODES.FORBIDDEN });
    return;
  }

  const allowedFolderIds = new Set(studentFolders.rows.map((r) => r.student_folder_id));

  if (allowedFolderIds.has(folderId)) {
    next();
    return;
  }

  const subjectAccess = await query<{ subject_folder_id: string; student_folder_id: string }>(
    `SELECT tcs.subject_folder_id, ssf.student_folder_id
     FROM student_subject_folders ssf
     JOIN teacher_class_subjects tcs ON tcs.id = ssf.teacher_class_subject_id
     WHERE ssf.student_id = $1`,
    [studentId]
  );

  const matched = subjectAccess.rows.find((row) => row.subject_folder_id === folderId);
  if (matched) {
    (req as Request & { resolvedStudentFolderId?: string }).resolvedStudentFolderId =
      matched.student_folder_id;
    next();
    return;
  }

  res.status(403).json({ error: 'Bu klasöre erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
}

/** Öğrenci ders klasörüne tıkladığında gerçek yükleme klasörünü döner */
export async function resolveStudentUploadFolder(
  studentId: string,
  folderId: string
): Promise<string | null> {
  const direct = await query<{ student_folder_id: string }>(
    'SELECT student_folder_id FROM student_subject_folders WHERE student_id = $1 AND student_folder_id = $2',
    [studentId, folderId]
  );
  if (direct.rows.length > 0) return folderId;

  const viaSubject = await query<{ student_folder_id: string }>(
    `SELECT ssf.student_folder_id
     FROM student_subject_folders ssf
     JOIN teacher_class_subjects tcs ON tcs.id = ssf.teacher_class_subject_id
     WHERE ssf.student_id = $1 AND tcs.subject_folder_id = $2`,
    [studentId, folderId]
  );
  return viaSubject.rows[0]?.student_folder_id ?? null;
}
