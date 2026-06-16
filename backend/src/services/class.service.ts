/**
 * Sınıf Yönetim Servisi
 * Öğretmene ait sınıfların CRUD işlemlerini yönetir
 */

import { query } from '../db';
import { Class, CreateClassRequest, UpdateClassRequest } from '../types';
import { ERROR_CODES } from '../constants';

interface ClassRow {
  id: string;
  teacher_id: string;
  name: string;
  branch: string | null;
  created_at: Date;
}

/**
 * DB satırını Class arayüzüne dönüştürür
 */
function rowToClass(row: ClassRow): Class {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    name: row.name,
    branch: row.branch ?? undefined,
    createdAt: row.created_at,
  };
}

/**
 * Öğretmenin tüm sınıflarını döner (oluşturma tarihine göre artan sırayla)
 */
export async function getClassesByTeacher(teacherId: string): Promise<Class[]> {
  const result = await query<ClassRow>(
    'SELECT id, teacher_id, name, branch, created_at FROM classes WHERE teacher_id = $1 ORDER BY created_at ASC',
    [teacherId]
  );
  return result.rows.map(rowToClass);
}

/**
 * Yeni sınıf oluşturur
 * Aynı öğretmende aynı isimde sınıf varsa CLASS_NAME_CONFLICT hatası fırlatır
 * Sınıf adı boşsa EMPTY_NAME hatası fırlatır
 */
export async function createClass(
  teacherId: string,
  name: string,
  branch?: string
): Promise<Class> {
  const trimmedName = name.trim();

  if (!trimmedName) {
    const error = new Error('Sınıf adı boş olamaz') as Error & { code: string };
    error.code = ERROR_CODES.EMPTY_NAME;
    throw error;
  }

  try {
    const result = await query<ClassRow>(
      `INSERT INTO classes (teacher_id, name, branch)
       VALUES ($1, $2, $3)
       RETURNING id, teacher_id, name, branch, created_at`,
      [teacherId, trimmedName, branch ?? null]
    );
    return rowToClass(result.rows[0]);
  } catch (err) {
    const pgError = err as { code?: string; constraint?: string };
    // PostgreSQL unique constraint violation kodu: 23505
    if (pgError.code === '23505') {
      const error = new Error('Bu isimde bir sınıf zaten mevcut') as Error & { code: string };
      error.code = ERROR_CODES.CLASS_NAME_CONFLICT;
      throw error;
    }
    throw err;
  }
}

/**
 * Sınıf adını günceller
 * Sınıf adı boşsa EMPTY_NAME hatası fırlatır
 * Aynı isimde başka sınıf varsa CLASS_NAME_CONFLICT hatası fırlatır
 */
export async function updateClass(
  classId: string,
  teacherId: string,
  name: string
): Promise<Class> {
  const trimmedName = name.trim();

  if (!trimmedName) {
    const error = new Error('Sınıf adı boş olamaz') as Error & { code: string };
    error.code = ERROR_CODES.EMPTY_NAME;
    throw error;
  }

  try {
    const result = await query<ClassRow>(
      `UPDATE classes
       SET name = $1
       WHERE id = $2 AND teacher_id = $3
       RETURNING id, teacher_id, name, branch, created_at`,
      [trimmedName, classId, teacherId]
    );

    if (result.rowCount === 0) {
      const error = new Error('Sınıf bulunamadı') as Error & { code: string };
      error.code = ERROR_CODES.NOT_FOUND;
      throw error;
    }

    return rowToClass(result.rows[0]);
  } catch (err) {
    const pgError = err as { code?: string };
    if (pgError.code === '23505') {
      const error = new Error('Bu isimde bir sınıf zaten mevcut') as Error & { code: string };
      error.code = ERROR_CODES.CLASS_NAME_CONFLICT;
      throw error;
    }
    throw err;
  }
}

/**
 * Sınıfı ve tüm ilgili dosyaları siler (cascade DB tarafında yapılır)
 * Sınıf bulunamazsa NOT_FOUND hatası fırlatır
 */
export async function deleteClass(classId: string, teacherId: string): Promise<void> {
  const result = await query(
    'DELETE FROM classes WHERE id = $1 AND teacher_id = $2',
    [classId, teacherId]
  );

  if (result.rowCount === 0) {
    const error = new Error('Sınıf bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }
}

/**
 * Belirli bir sınıfı teacherId ile birlikte getirir (yetki kontrolüyle)
 * Bulunamazsa ya da öğretmene ait değilse NOT_FOUND hatası fırlatır
 */
export async function getClassById(classId: string, teacherId: string): Promise<Class> {
  const result = await query<ClassRow>(
    'SELECT id, teacher_id, name, branch, created_at FROM classes WHERE id = $1 AND teacher_id = $2',
    [classId, teacherId]
  );

  if (!result.rows[0]) {
    const error = new Error('Sınıf bulunamadı') as Error & { code: string };
    error.code = ERROR_CODES.NOT_FOUND;
    throw error;
  }

  return rowToClass(result.rows[0]);
}
