/**
 * Dosya erişim yetkilendirme servisi.
 * Öğretmen: sınıf sahibi veya teacher_class_subjects / teacher_subjects klasör hiyerarşisi
 * Öğrenci: student_subject_folders veya student_enrollments klasör hiyerarşisi
 */

import { query } from '../db';

export interface FileAccessRow {
  folder_id: string | null;
  teacher_id: string | null;
}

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

async function folderUnderTeacherSubjects(
  teacherId: string,
  folderId: string
): Promise<boolean> {
  const ancestorIds = await getFolderAncestorIds(folderId);

  const subjectFolders = await query<{ subject_folder_id: string }>(
    'SELECT subject_folder_id FROM teacher_class_subjects WHERE teacher_id = $1',
    [teacherId]
  );
  if (subjectFolders.rows.some((row) => ancestorIds.has(row.subject_folder_id))) {
    return true;
  }

  const legacy = await query<{ folder_id: string }>(
    'SELECT folder_id FROM teacher_subjects WHERE teacher_id = $1',
    [teacherId]
  );
  return legacy.rows.some((row) => ancestorIds.has(row.folder_id));
}

async function folderUnderStudentFolders(
  studentId: string,
  folderId: string
): Promise<boolean> {
  const ancestorIds = await getFolderAncestorIds(folderId);

  // Öğrencinin kendi klasörleri (student_folder_id) — alt klasörler
  const studentFolders = await query<{ student_folder_id: string }>(
    'SELECT student_folder_id FROM student_subject_folders WHERE student_id = $1',
    [studentId]
  );
  if (studentFolders.rows.some((row) => ancestorIds.has(row.student_folder_id))) {
    return true;
  }

  const enrollments = await query<{ student_folder_id: string }>(
    'SELECT student_folder_id FROM student_enrollments WHERE student_id = $1',
    [studentId]
  );
  if (enrollments.rows.some((row) => ancestorIds.has(row.student_folder_id))) {
    return true;
  }

  // Öğrencinin kayıtlı olduğu subject klasörleri — dosya buraya yüklenmiş olabilir
  const subjectFolders = await query<{ subject_folder_id: string }>(
    'SELECT tcs.subject_folder_id FROM teacher_class_subjects tcs ' +
    'INNER JOIN student_subject_folders ssf ON ssf.teacher_class_subject_id = tcs.id ' +
    'WHERE ssf.student_id = $1',
    [studentId]
  );
  if (subjectFolders.rows.some((row) => ancestorIds.has(row.subject_folder_id))) {
    return true;
  }

  // Eski kayıt sistemi: student_enrollments → subject klasörü
  const enrollmentSubjects = await query<{ subject_folder_id: string }>(
    'SELECT tcs.subject_folder_id FROM teacher_class_subjects tcs ' +
    'INNER JOIN student_enrollments se ON se.class_id = tcs.class_id ' +
    'WHERE se.student_id = $1',
    [studentId]
  );
  return enrollmentSubjects.rows.some((row) => ancestorIds.has(row.subject_folder_id));
}

export async function canTeacherAccessFile(
  teacherId: string,
  file: FileAccessRow
): Promise<boolean> {
  // Dosyanın sınıfı olan öğretmen kontrolü (teacher_id eşleşmesi)
  if (file.teacher_id && file.teacher_id === teacherId) {
    return true;
  }

  // teacher_class_subjects üzerinden atanmış öğretmen kontrolü
  // (folder_id olsun ya da olmasın — class_id üzerinden kontrol yapılmalı)
  // Bu kontrol caller'da (authorizeFile / download endpoint) yapılıyor;
  // burada folder hiyerarşisi ile ek kontrol yapılır.

  if (file.folder_id) {
    return folderUnderTeacherSubjects(teacherId, file.folder_id);
  }

  return false;
}

export async function canStudentAccessFile(
  studentId: string,
  file: FileAccessRow
): Promise<boolean> {
  if (!file.folder_id) {
    return false;
  }

  return folderUnderStudentFolders(studentId, file.folder_id);
}

export async function canUserAccessFile(
  userId: string,
  role: string | undefined,
  file: FileAccessRow
): Promise<boolean> {
  if (!role || role === 'teacher') {
    return canTeacherAccessFile(userId, file);
  }

  if (role === 'student') {
    return canStudentAccessFile(userId, file);
  }

  return false;
}
