/**
 * Kayıt Route'ları
 */

import { Router, Request, Response } from 'express';
import { registerTeacher, registerStudent } from '../services/registration.service';
import { ERROR_CODES } from '../constants';
import { RegisterTeacherRequest, RegisterStudentRequest } from '../types';

const router = Router();

router.post('/teacher', async (req: Request, res: Response): Promise<void> => {
  const body = req.body as RegisterTeacherRequest;
  const { firstName, lastName, password, subjects, sections, registrationCode, username } = body;

  if (!firstName?.trim() || !lastName?.trim()) {
    res.status(400).json({ error: 'Ad ve soyad zorunludur', code: ERROR_CODES.INVALID_CREDENTIALS });
    return;
  }
  if (!password) {
    res.status(400).json({ error: 'Şifre zorunludur', code: ERROR_CODES.INVALID_CREDENTIALS });
    return;
  }
  if (!Array.isArray(subjects) || subjects.length === 0) {
    res.status(400).json({ error: 'En az bir ders seçilmelidir', code: ERROR_CODES.INVALID_CREDENTIALS });
    return;
  }
  if (!Array.isArray(sections) || sections.length === 0) {
    res.status(400).json({ error: 'En az bir şube seçilmelidir', code: ERROR_CODES.CLASS_NOT_FOUND });
    return;
  }

  try {
    const result = await registerTeacher({
      firstName,
      lastName,
      password,
      subjects,
      sections,
      registrationCode,
      username,
    });
    res.status(201).json(result);
  } catch (err) {
    handleRegisterError(err, res, 'Öğretmen kayıt hatası');
  }
});

router.post('/student', async (req: Request, res: Response): Promise<void> => {
  const body = req.body as RegisterStudentRequest;
  const { firstName, lastName, password, grade, branch, className, classId, username } = body;

  if (!firstName?.trim() || !lastName?.trim()) {
    res.status(400).json({ error: 'Ad ve soyad zorunludur', code: ERROR_CODES.INVALID_CREDENTIALS });
    return;
  }
  if (!password) {
    res.status(400).json({ error: 'Şifre zorunludur', code: ERROR_CODES.INVALID_CREDENTIALS });
    return;
  }
  if (!grade && !branch && !className?.trim() && !classId?.trim()) {
    res.status(400).json({ error: 'Sınıf ve şube bilgisi zorunludur', code: ERROR_CODES.CLASS_NOT_FOUND });
    return;
  }

  try {
    const result = await registerStudent({
      firstName,
      lastName,
      password,
      grade,
      branch,
      className,
      classId,
      username,
    });
    res.status(201).json(result);
  } catch (err) {
    handleRegisterError(err, res, 'Öğrenci kayıt hatası');
  }
});

function handleRegisterError(err: unknown, res: Response, logPrefix: string): void {
  const error = err as Error & { code?: string; statusCode?: number };

  if (error.code === ERROR_CODES.INVALID_REGISTRATION_CODE) {
    res.status(403).json({ error: 'Geçersiz öğretmen kayıt kodu', code: ERROR_CODES.INVALID_REGISTRATION_CODE });
    return;
  }
  if (error.code === ERROR_CODES.WEAK_PASSWORD) {
    res.status(422).json({ error: 'Şifre en az 8 karakter olmalıdır', code: ERROR_CODES.WEAK_PASSWORD });
    return;
  }
  if (error.code === ERROR_CODES.DUPLICATE_USERNAME) {
    res.status(409).json({ error: 'Bu kullanıcı adı zaten kullanılıyor', code: ERROR_CODES.DUPLICATE_USERNAME });
    return;
  }
  if (error.code === ERROR_CODES.CLASS_NOT_FOUND) {
    res.status(error.statusCode === 400 ? 400 : 404).json({
      error: error.message || 'Sınıf bulunamadı',
      code: ERROR_CODES.CLASS_NOT_FOUND,
    });
    return;
  }

  console.error(`${logPrefix}:`, error);
  res.status(500).json({ error: 'Sunucu hatası', code: ERROR_CODES.INTERNAL_ERROR });
}

export default router;
