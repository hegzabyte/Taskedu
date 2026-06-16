/**
 * Sınıf Yetkilendirme Middleware
 * Route parametresindeki :id ile sınıfı DB'den çeker,
 * sınıf öğretmene aitse req.classRecord'a atar ve next() çağırır.
 * Sınıf yoksa 404, başka öğretmene aitse 403 döner.
 */

import { Request, Response, NextFunction } from 'express';
import { query } from '../db';
import { Class } from '../types';
import { ERROR_CODES } from '../constants';

interface ClassRow {
  id: string;
  teacher_id: string;
  name: string;
  branch: string | null;
  created_at: Date;
}

export async function authorizeClass(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const classId = req.params.id;
  const teacherId = req.teacherId || req.userId;

  if (!teacherId) {
    res.status(401).json({
      error: 'Token eksik',
      code: ERROR_CODES.TOKEN_MISSING,
    });
    return;
  }

  try {
    const result = await query<ClassRow>(
      'SELECT id, teacher_id, name, branch, created_at FROM classes WHERE id = $1',
      [classId]
    );

    const row = result.rows[0];

    if (!row) {
      res.status(404).json({
        error: 'Sınıf bulunamadı',
        code: ERROR_CODES.NOT_FOUND,
      });
      return;
    }

    // Sınıf sahibi mi kontrol et; değilse teacher_class_subjects üzerinden erişim kontrolü
    const isClassOwner = row.teacher_id === teacherId;
    if (!isClassOwner) {
      const subjectCheck = await query<{ id: string }>(
        'SELECT id FROM teacher_class_subjects WHERE teacher_id = $1 AND class_id = $2 LIMIT 1',
        [teacherId, classId]
      );
      if (subjectCheck.rows.length === 0) {
        res.status(403).json({
          error: 'Bu kaynağa erişim izniniz yok',
          code: ERROR_CODES.FORBIDDEN,
        });
        return;
      }
    }

    const classRecord: Class = {
      id: row.id,
      teacherId: row.teacher_id,
      name: row.name,
      branch: row.branch ?? undefined,
      createdAt: row.created_at,
    };

    req.classRecord = classRecord;
    next();
  } catch (err) {
    console.error('authorizeClass hatası:', err);
    res.status(500).json({
      error: 'Sunucu hatası',
      code: ERROR_CODES.INTERNAL_ERROR,
    });
  }
}
