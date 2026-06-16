/**
 * Kimlik Doğrulama Route'ları
 * POST /api/auth/login — username/password alır, JWT döner
 */

import { Router, Request, Response } from 'express';
import { login } from '../services/auth.service';
import { ERROR_CODES } from '../constants';
import { LoginRequest, LoginResponse } from '../types';

const router = Router();

/**
 * POST /api/auth/login
 * Body: { username: string, password: string }
 * Returns: { token: string, teacher: Teacher }
 */
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { username, password } = req.body as LoginRequest;

  console.log('Login denemesi:', { username, passwordLength: password?.length });

  if (!username || !password) {
    res.status(400).json({
      error: 'Kullanıcı adı ve şifre zorunludur',
      code: ERROR_CODES.INVALID_CREDENTIALS,
    });
    return;
  }

  try {
    const result = await login(username, password);
    console.log('Login başarılı:', username);
    // { token, user } yeni format; teacher geriye dönük uyumluluk için de eklenir
    const response: LoginResponse = {
      token: result.token,
      user: result.user,
      teacher: result.teacher,
    };
    res.status(200).json(response);
  } catch (err) {
    const error = err as Error & { code?: string };

    console.error('Login hatası:', { username, errorCode: error.code, message: error.message });

    if (error.code === ERROR_CODES.INVALID_CREDENTIALS) {
      res.status(401).json({
        error: 'Kullanıcı adı veya şifre hatalı',
        code: ERROR_CODES.INVALID_CREDENTIALS,
      });
      return;
    }

    console.error('Login hatası:', error);
    res.status(500).json({
      error: 'Sunucu hatası',
      code: ERROR_CODES.INTERNAL_ERROR,
    });
  }
});

export default router;
