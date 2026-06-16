/**
 * authorizeRole middleware birim testleri
 * Gereksinimler: 4.1, 4.5, 5.1
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { requireRole } from './authorizeRole';
import { ERROR_CODES } from '../constants';
import { UserRole } from '../types';

function mockRes() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
  return res;
}

function mockReq(userRole?: UserRole): Partial<Request> {
  return { userRole };
}

describe('requireRole middleware', () => {
  let next: NextFunction;

  beforeEach(() => {
    next = vi.fn();
  });

  it('öğretmen rolüyle öğretmen gerektiren route\'a erişim izni verir', () => {
    const req = mockReq('teacher');
    const res = mockRes();
    requireRole('teacher')(req as Request, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('öğrenci token\'ı ile öğretmen gerektiren route\'a 403 döner', () => {
    const req = mockReq('student');
    const res = mockRes();
    requireRole('teacher')(req as Request, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ERROR_CODES.FORBIDDEN })
    );
  });

  it('userRole yokken 403 döner', () => {
    const req = mockReq(undefined);
    const res = mockRes();
    requireRole('teacher')(req as Request, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ERROR_CODES.FORBIDDEN })
    );
  });

  it('öğrenci rolüyle öğrenci gerektiren route\'a erişim izni verir', () => {
    const req = mockReq('student');
    const res = mockRes();
    requireRole('student')(req as Request, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('çoklu rol listesinde eşleşme varsa izin verir', () => {
    const req = mockReq('student');
    const res = mockRes();
    requireRole('teacher', 'student')(req as Request, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('çoklu rol listesinde eşleşme yoksa 403 döner', () => {
    const req = mockReq('student');
    const res = mockRes();
    requireRole('teacher')(req as Request, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
