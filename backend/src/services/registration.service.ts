/**
 * Kayıt Servisi
 * Şube (11/D) > Ders (Atölye) > Öğrenci klasör hiyerarşisi
 */

import { PoolClient } from 'pg';
import { getClient, query } from '../db';
import { hashPassword, generateToken } from './auth.service';
import {
  RegisterTeacherRequest,
  RegisterStudentRequest,
  AuthResult,
  User,
} from '../types';
import { ERROR_CODES } from '../constants';
import { buildUsernameFromName } from '../utils/username.util';

class AppError extends Error {
  code: string;
  statusCode: number;

  constructor(message: string, code: string, statusCode: number) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.name = 'AppError';
  }
}

// ─── Yardımcılar ─────────────────────────────────────────────────────────────

export function formatSectionName(grade: string, branch: string): string {
  return `${grade}/${branch.trim().toUpperCase()}`;
}

export function parseSection(section: string): { grade: string; branch: string } {
  const trimmed = section.trim();
  const match = trimmed.match(/^(\d+)\s*[\/\-]\s*(.+)$/i);
  if (!match) {
    throw new AppError(
      'Geçersiz şube formatı. Örnek: 11/D',
      ERROR_CODES.CLASS_NOT_FOUND,
      400
    );
  }
  return { grade: match[1], branch: match[2].trim().toUpperCase() };
}

function buildUsername(firstName: string, lastName: string): string {
  return buildUsernameFromName(firstName, lastName);
}

async function ensureUniqueUsername(base: string, client: PoolClient): Promise<string> {
  let candidate = base;
  let suffix = 1;
  while (true) {
    const existing = await client.query('SELECT id FROM users WHERE username = $1', [candidate]);
    if (existing.rows.length === 0) return candidate;
    candidate = `${base}${suffix}`;
    suffix += 1;
  }
}

/**
 * Şube sınıfını ve kök klasörünü oluşturur (idempotent).
 * Hiyerarşi: {11/D} (kök şube klasörü)
 */
export async function ensureSectionClass(
  grade: string,
  branch: string,
  client: PoolClient
): Promise<{ classId: string; sectionFolderId: string; sectionName: string }> {
  const branchUpper = branch.trim().toUpperCase();
  const sectionName = formatSectionName(grade, branchUpper);

  const existing = await client.query<{ id: string; section_folder_id: string | null }>(
    'SELECT id, section_folder_id FROM classes WHERE name = $1 AND branch = $2',
    [grade, branchUpper]
  );

  if (existing.rows.length > 0) {
    const classId = existing.rows[0].id;
    let sectionFolderId = existing.rows[0].section_folder_id;

    if (!sectionFolderId) {
      const folderResult = await client.query<{ id: string }>(
        `INSERT INTO folders (class_id, parent_id, name) VALUES ($1, NULL, $2) RETURNING id`,
        [classId, sectionName]
      );
      sectionFolderId = folderResult.rows[0].id;
      await client.query('UPDATE classes SET section_folder_id = $1 WHERE id = $2', [
        sectionFolderId,
        classId,
      ]);
    }

    return { classId, sectionFolderId, sectionName };
  }

  const classResult = await client.query<{ id: string }>(
    `INSERT INTO classes (name, branch) VALUES ($1, $2) RETURNING id`,
    [grade, branchUpper]
  );
  const classId = classResult.rows[0].id;

  const folderResult = await client.query<{ id: string }>(
    `INSERT INTO folders (class_id, parent_id, name) VALUES ($1, NULL, $2) RETURNING id`,
    [classId, sectionName]
  );
  const sectionFolderId = folderResult.rows[0].id;

  await client.query('UPDATE classes SET section_folder_id = $1 WHERE id = $2', [
    sectionFolderId,
    classId,
  ]);

  return { classId, sectionFolderId, sectionName };
}

/**
 * Şube klasörü altında öğretmene özel ders klasörü oluşturur.
 * Hiyerarşi: 11/D > Atölye
 */
export async function ensureTeacherSubjectFolder(
  sectionFolderId: string,
  classId: string,
  subjectName: string,
  teacherId: string,
  client: PoolClient
): Promise<{ subjectId: string; subjectFolderId: string; tcsId: string }> {
  await client.query(
    `INSERT INTO subjects (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`,
    [subjectName]
  );

  const subjectResult = await client.query<{ id: string }>(
    'SELECT id FROM subjects WHERE name = $1',
    [subjectName]
  );
  const subjectId = subjectResult.rows[0].id;

  const existingTcs = await client.query<{ id: string; subject_folder_id: string }>(
    `SELECT id, subject_folder_id FROM teacher_class_subjects
     WHERE teacher_id = $1 AND class_id = $2 AND subject_id = $3`,
    [teacherId, classId, subjectId]
  );

  if (existingTcs.rows.length > 0) {
    const tcsId = existingTcs.rows[0].id;
    const subjectFolderId = existingTcs.rows[0].subject_folder_id;
    await provisionStudentsForClassSubject(classId, tcsId, subjectFolderId, client);
    return { subjectId, subjectFolderId, tcsId };
  }

  let folderName = subjectName;
  const conflict = await client.query<{ id: string; teacher_id: string | null }>(
    `SELECT f.id, tcs.teacher_id
     FROM folders f
     LEFT JOIN teacher_class_subjects tcs ON tcs.subject_folder_id = f.id
     WHERE f.parent_id = $1 AND f.name = $2 AND f.class_id = $3`,
    [sectionFolderId, folderName, classId]
  );

  if (conflict.rows.length > 0 && conflict.rows[0].teacher_id !== teacherId) {
    folderName = `${subjectName}__${teacherId.slice(0, 8)}`;
  }

  const existingFolder = await client.query<{ id: string }>(
    `SELECT id FROM folders WHERE parent_id = $1 AND name = $2 AND class_id = $3`,
    [sectionFolderId, folderName, classId]
  );

  let subjectFolderId: string;
  if (existingFolder.rows.length > 0) {
    subjectFolderId = existingFolder.rows[0].id;
  } else {
    const folderResult = await client.query<{ id: string }>(
      `INSERT INTO folders (class_id, parent_id, name) VALUES ($1, $2, $3) RETURNING id`,
      [classId, sectionFolderId, folderName]
    );
    subjectFolderId = folderResult.rows[0].id;
  }

  const tcsResult = await client.query<{ id: string }>(
    `INSERT INTO teacher_class_subjects (teacher_id, class_id, subject_id, subject_folder_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (teacher_id, class_id, subject_id) DO UPDATE SET subject_folder_id = EXCLUDED.subject_folder_id
     RETURNING id`,
    [teacherId, classId, subjectId, subjectFolderId]
  );

  await client.query(
    `INSERT INTO teacher_subjects (teacher_id, subject_id, folder_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (teacher_id, subject_id) DO NOTHING`,
    [teacherId, subjectId, subjectFolderId]
  );

  await client.query(
    `INSERT INTO class_subject_access (class_id, subject_id, class_folder_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (class_id, subject_id) DO NOTHING`,
    [classId, subjectId, subjectFolderId]
  );

  const tcsId = tcsResult.rows[0].id;
  await provisionStudentsForClassSubject(classId, tcsId, subjectFolderId, client);

  return { subjectId, subjectFolderId, tcsId };
}

/**
 * Ders klasörü altında öğrenci klasörü oluşturur (öğretmen görür, öğrenci görmez).
 * Hiyerarşi: 11/D > Atölye > Ahmet Yılmaz
 */
export async function createStudentSubjectFolder(
  subjectFolderId: string,
  studentName: string,
  studentId: string,
  tcsId: string,
  classId: string,
  client: PoolClient
): Promise<string> {
  const existing = await client.query<{ student_folder_id: string }>(
    `SELECT student_folder_id FROM student_subject_folders
     WHERE student_id = $1 AND teacher_class_subject_id = $2`,
    [studentId, tcsId]
  );

  if (existing.rows.length > 0) {
    return existing.rows[0].student_folder_id;
  }

  const existingFolder = await client.query<{ id: string }>(
    `SELECT id FROM folders WHERE parent_id = $1 AND name = $2 AND class_id = $3`,
    [subjectFolderId, studentName, classId]
  );

  let studentFolderId: string;
  if (existingFolder.rows.length > 0) {
    studentFolderId = existingFolder.rows[0].id;
  } else {
    const folderResult = await client.query<{ id: string }>(
      `INSERT INTO folders (class_id, parent_id, name) VALUES ($1, $2, $3) RETURNING id`,
      [classId, subjectFolderId, studentName]
    );
    studentFolderId = folderResult.rows[0].id;
  }

  await client.query(
    `INSERT INTO student_subject_folders (student_id, teacher_class_subject_id, student_folder_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (student_id, teacher_class_subject_id) DO NOTHING`,
    [studentId, tcsId, studentFolderId]
  );

  return studentFolderId;
}

/**
 * Şubedeki tüm kayıtlı öğrencilere yeni ders klasörü oluşturur.
 * Öğretmen sonradan ders eklediğinde mevcut öğrenciler de görebilsin diye.
 */
export async function provisionStudentsForClassSubject(
  classId: string,
  tcsId: string,
  subjectFolderId: string,
  client: PoolClient
): Promise<void> {
  const students = await client.query<{ student_id: string; full_name: string }>(
    `SELECT se.student_id, u.full_name
     FROM student_enrollments se
     JOIN users u ON u.id = se.student_id
     WHERE se.class_id = $1 AND u.role = 'student'`,
    [classId]
  );

  for (const student of students.rows) {
    await createStudentSubjectFolder(
      subjectFolderId,
      student.full_name,
      student.student_id,
      tcsId,
      classId,
      client
    );
  }
}

/**
 * Öğrencinin şubesindeki tüm dersler için eksik klasörleri tamamlar.
 */
export async function syncStudentSubjectFolders(studentId: string): Promise<void> {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const userResult = await client.query<{ full_name: string }>(
      'SELECT full_name FROM users WHERE id = $1',
      [studentId]
    );
    if (!userResult.rows[0]) {
      await client.query('COMMIT');
      return;
    }
    const fullName = userResult.rows[0].full_name;

    const classIds = new Set<string>();

    const enrollments = await client.query<{ class_id: string }>(
      'SELECT class_id FROM student_enrollments WHERE student_id = $1',
      [studentId]
    );
    enrollments.rows.forEach((r) => classIds.add(r.class_id));

    const fromFolders = await client.query<{ class_id: string }>(
      `SELECT DISTINCT tcs.class_id
       FROM student_subject_folders ssf
       JOIN teacher_class_subjects tcs ON tcs.id = ssf.teacher_class_subject_id
       WHERE ssf.student_id = $1`,
      [studentId]
    );
    fromFolders.rows.forEach((r) => classIds.add(r.class_id));

    for (const classId of classIds) {
      const teacherSubjects = await client.query<{ id: string; subject_folder_id: string }>(
        'SELECT id, subject_folder_id FROM teacher_class_subjects WHERE class_id = $1',
        [classId]
      );

      for (const tcs of teacherSubjects.rows) {
        await createStudentSubjectFolder(
          tcs.subject_folder_id,
          fullName,
          studentId,
          tcs.id,
          classId,
          client
        );
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Geriye dönük uyumluluk — eski API'ler için
export async function ensureSubjectFolder(
  subjectName: string,
  userId: string,
  client: PoolClient
): Promise<string> {
  const existing = await client.query<{ folder_id: string }>(
    `SELECT folder_id FROM teacher_subjects ts
     JOIN subjects s ON s.id = ts.subject_id
     WHERE ts.teacher_id = $1 AND s.name = $2 LIMIT 1`,
    [userId, subjectName]
  );
  if (existing.rows.length > 0) return existing.rows[0].folder_id;

  await client.query(`INSERT INTO subjects (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, [
    subjectName,
  ]);
  const subjectResult = await client.query<{ id: string }>(
    'SELECT id FROM subjects WHERE name = $1',
    [subjectName]
  );
  const subjectId = subjectResult.rows[0].id;

  const folderResult = await client.query<{ id: string }>(
    `INSERT INTO folders (class_id, parent_id, name) VALUES (NULL, NULL, $1) RETURNING id`,
    [subjectName]
  );
  const folderId = folderResult.rows[0].id;

  await client.query(
    `INSERT INTO teacher_subjects (teacher_id, subject_id, folder_id) VALUES ($1, $2, $3)
     ON CONFLICT (teacher_id, subject_id) DO NOTHING`,
    [userId, subjectId, folderId]
  );

  return folderId;
}

export async function ensureClassFolder(
  subjectFolderId: string,
  classId: string,
  className: string,
  subjectId: string,
  client: PoolClient
): Promise<string> {
  const existing = await client.query<{ class_folder_id: string }>(
    'SELECT class_folder_id FROM class_subject_access WHERE class_id = $1 AND subject_id = $2',
    [classId, subjectId]
  );
  if (existing.rows.length > 0) return existing.rows[0].class_folder_id;

  const folderResult = await client.query<{ id: string }>(
    `INSERT INTO folders (class_id, parent_id, name) VALUES ($1, $2, $3) RETURNING id`,
    [classId, subjectFolderId, className]
  );
  const classFolderId = folderResult.rows[0].id;

  await client.query(
    `INSERT INTO class_subject_access (class_id, subject_id, class_folder_id) VALUES ($1, $2, $3)
     ON CONFLICT (class_id, subject_id) DO NOTHING`,
    [classId, subjectId, classFolderId]
  );

  return classFolderId;
}

export async function createStudentFolder(
  classFolderId: string,
  studentName: string,
  _studentId: string,
  classId: string,
  client: PoolClient
): Promise<string> {
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM folders WHERE parent_id = $1 AND name = $2`,
    [classFolderId, studentName]
  );
  if (existing.rows.length > 0) return existing.rows[0].id;

  const result = await client.query<{ id: string }>(
    `INSERT INTO folders (class_id, parent_id, name) VALUES ($1, $2, $3) RETURNING id`,
    [classId, classFolderId, studentName]
  );
  return result.rows[0].id;
}

// ─── Öğretmen Kaydı ──────────────────────────────────────────────────────────

export async function registerTeacher(data: RegisterTeacherRequest): Promise<AuthResult> {
  const {
    firstName,
    lastName,
    password,
    subjects,
    sections,
    registrationCode,
    username: providedUsername,
  } = data;

  const fullName = `${firstName.trim()} ${lastName.trim()}`;

  const expectedCode = process.env.TEACHER_REGISTRATION_CODE;
  if (expectedCode && registrationCode !== expectedCode) {
    throw new AppError(
      'Geçersiz öğretmen kayıt kodu',
      ERROR_CODES.INVALID_REGISTRATION_CODE,
      403
    );
  }

  if (password.length < 8) {
    throw new AppError('Şifre en az 8 karakter olmalıdır', ERROR_CODES.WEAK_PASSWORD, 422);
  }

  if (!subjects.length) {
    throw new AppError('En az bir ders seçilmelidir', ERROR_CODES.INVALID_CREDENTIALS, 400);
  }

  if (!sections.length) {
    throw new AppError('En az bir şube seçilmelidir', ERROR_CODES.CLASS_NOT_FOUND, 400);
  }

  const passwordHash = await hashPassword(password);
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const baseUsername = providedUsername?.trim().toLowerCase() || buildUsername(firstName, lastName);
    const normalizedUsername = await ensureUniqueUsername(baseUsername, client);

    let userId: string;
    try {
      const userResult = await client.query<{ id: string }>(
        `INSERT INTO users (username, password_hash, full_name, role)
         VALUES ($1, $2, $3, 'teacher') RETURNING id`,
        [normalizedUsername, passwordHash, fullName]
      );
      userId = userResult.rows[0].id;
    } catch (err) {
      const pgErr = err as { code?: string };
      if (pgErr.code === '23505') {
        throw new AppError('Bu kullanıcı adı zaten kullanılıyor', ERROR_CODES.DUPLICATE_USERNAME, 409);
      }
      throw err;
    }

    for (const sectionRaw of sections) {
      const { grade, branch } = parseSection(sectionRaw);
      const { classId, sectionFolderId } = await ensureSectionClass(grade, branch, client);

      for (const subjectName of subjects) {
        await ensureTeacherSubjectFolder(
          sectionFolderId,
          classId,
          subjectName.trim(),
          userId,
          client
        );
      }
    }

    await client.query('COMMIT');

    const token = generateToken({ userId, role: 'teacher', username: normalizedUsername });
    const user: User = {
      id: userId,
      username: normalizedUsername,
      fullName,
      role: 'teacher',
      createdAt: new Date(),
    };

    return { token, user };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// ─── Öğrenci Kaydı ───────────────────────────────────────────────────────────

export async function registerStudent(data: RegisterStudentRequest): Promise<AuthResult> {
  const {
    firstName,
    lastName,
    password,
    grade,
    branch,
    username: providedUsername,
    className,
    classId: classIdDirect,
  } = data;

  const fullName = `${firstName.trim()} ${lastName.trim()}`;

  if (password.length < 8) {
    throw new AppError('Şifre en az 8 karakter olmalıdır', ERROR_CODES.WEAK_PASSWORD, 422);
  }

  let resolvedGrade: string;
  let resolvedBranch: string;

  if (grade && branch) {
    resolvedGrade = grade.trim();
    resolvedBranch = branch.trim().toUpperCase();
  } else if (className?.trim()) {
    const parsed = parseSection(className);
    resolvedGrade = parsed.grade;
    resolvedBranch = parsed.branch;
  } else if (classIdDirect) {
    const classCheck = await query<{ name: string; branch: string | null }>(
      'SELECT name, branch FROM classes WHERE id = $1',
      [classIdDirect]
    );
    if (classCheck.rows.length === 0) {
      throw new AppError('Sınıf bulunamadı', ERROR_CODES.CLASS_NOT_FOUND, 404);
    }
    resolvedGrade = classCheck.rows[0].name;
    resolvedBranch = classCheck.rows[0].branch ?? '';
  } else {
    throw new AppError('Sınıf ve şube bilgisi gereklidir', ERROR_CODES.CLASS_NOT_FOUND, 400);
  }

  const validGrades = ['9', '10', '11', '12'];
  if (!validGrades.includes(resolvedGrade)) {
    throw new AppError('Sınıf 9, 10, 11 veya 12 olmalıdır', ERROR_CODES.CLASS_NOT_FOUND, 400);
  }

  if (!resolvedBranch) {
    throw new AppError('Şube bilgisi gereklidir', ERROR_CODES.CLASS_NOT_FOUND, 400);
  }

  const passwordHash = await hashPassword(password);
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const baseUsername = providedUsername?.trim().toLowerCase() || buildUsername(firstName, lastName);
    const normalizedUsername = await ensureUniqueUsername(baseUsername, client);

    let studentId: string;
    try {
      const userResult = await client.query<{ id: string }>(
        `INSERT INTO users (username, password_hash, full_name, role)
         VALUES ($1, $2, $3, 'student') RETURNING id`,
        [normalizedUsername, passwordHash, fullName]
      );
      studentId = userResult.rows[0].id;
    } catch (err) {
      const pgErr = err as { code?: string };
      if (pgErr.code === '23505') {
        throw new AppError('Bu kullanıcı adı zaten kullanılıyor', ERROR_CODES.DUPLICATE_USERNAME, 409);
      }
      throw err;
    }

    const { classId, sectionName } = await ensureSectionClass(resolvedGrade, resolvedBranch, client);

    const teacherSubjects = await client.query<{
      id: string;
      subject_folder_id: string;
      subject_name: string;
    }>(
      `SELECT tcs.id, tcs.subject_folder_id, s.name AS subject_name
       FROM teacher_class_subjects tcs
       JOIN subjects s ON s.id = tcs.subject_id
       WHERE tcs.class_id = $1`,
      [classId]
    );

    let firstStudentFolderId: string | null = null;

    for (const row of teacherSubjects.rows) {
      const sfId = await createStudentSubjectFolder(
        row.subject_folder_id,
        fullName,
        studentId,
        row.id,
        classId,
        client
      );
      if (!firstStudentFolderId) firstStudentFolderId = sfId;
    }

    if (firstStudentFolderId) {
      await client.query(
        `INSERT INTO student_enrollments (student_id, class_id, student_folder_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (student_id, class_id) DO NOTHING`,
        [studentId, classId, firstStudentFolderId]
      );
    } else {
      const sectionRow = await client.query<{ section_folder_id: string | null }>(
        'SELECT section_folder_id FROM classes WHERE id = $1',
        [classId]
      );
      const sectionFolderId = sectionRow.rows[0]?.section_folder_id;
      if (sectionFolderId) {
        await client.query(
          `INSERT INTO student_enrollments (student_id, class_id, student_folder_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (student_id, class_id) DO NOTHING`,
          [studentId, classId, sectionFolderId]
        );
      }
    }

    await client.query('COMMIT');

    const token = generateToken({ userId: studentId, role: 'student', username: normalizedUsername });
    const user: User = {
      id: studentId,
      username: normalizedUsername,
      fullName,
      role: 'student',
      createdAt: new Date(),
    };

    return { token, user };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}






