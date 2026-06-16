/**
 * JWT Kimlik Doğrulama Middleware
 * Bearer token'ı header'dan alır, doğrular ve req.userId, req.userRole, req.teacherId'yi atar
 */

import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../services/auth.service';
import { ERROR_CODES } from '../constants';

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Token eksik',
      code: ERROR_CODES.TOKEN_MISSING,
    });
    return;
  }

  const token = authHeader.slice(7); // "Bearer " kısmını çıkar

  if (!token) {
    res.status(401).json({
      error: 'Token eksik',
      code: ERROR_CODES.TOKEN_MISSING,
    });
    return;
  }

  try {
    const payload = verifyToken(token);
    req.userId = payload.userId;           // yeni alan (Requirement 7.2)
    req.userRole = payload.role;           // yeni alan (Requirement 7.3)
    req.teacherId = payload.userId;        // geriye dönük uyumluluk
    next();
  } catch (err) {
    const error = err as Error & { code?: string };

    if (error.code === ERROR_CODES.TOKEN_EXPIRED) {
      res.status(401).json({
        error: 'Token süresi dolmuş',
        code: ERROR_CODES.TOKEN_EXPIRED,
      });
      return;
    }

    res.status(401).json({
      error: 'Token geçersiz',
      code: ERROR_CODES.TOKEN_INVALID,
    });
  }
}
