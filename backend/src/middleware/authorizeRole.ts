/**
 * Rol Yetkilendirme Middleware
 * Belirtilen rollere sahip kullanıcılara erişim izni verir.
 * req.userRole yoksa veya izin verilen roller arasında değilse 403 döner.
 */

import { Request, Response, NextFunction } from 'express';
import { UserRole } from '../types';
import { ERROR_CODES } from '../constants';

/**
 * requireRole - belirtilen rollerden birine sahip kullanıcılara izin veren middleware factory
 * @param roles - İzin verilen rol listesi (en az bir tane belirtilmeli)
 */
export function requireRole(...roles: UserRole[]) {
  return function (req: Request, res: Response, next: NextFunction): void {
    const userRole = req.userRole;

    if (!userRole || !roles.includes(userRole)) {
      res.status(403).json({
        error: 'Bu işlem için yetkiniz yok',
        code: ERROR_CODES.FORBIDDEN,
      });
      return;
    }

    next();
  };
}
