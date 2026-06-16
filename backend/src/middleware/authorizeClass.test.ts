/**
 * authorizeClass middleware birim testleri
 * Requirement 10: Ortak öğretmen erişimi
 *
 * DB sorguları mock'lanır — gerçek veritabanı bağlantısı gerektirmez.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { ERROR_CODES } from '../constants';

vi.mock('../db', () => ({
  query: vi.fn(),
}));

import { query } from '../db';
import { authorizeClass } from './authorizeClass';

const mockQuery = vi.mocked(query);

function mockRes(): Response {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
}

function mockReq(opts: { teacherId?: string; classId?: string }): Partial<Request> {
  return {
    teacherId: opts.teacherId,
    userId: opts.teacherId,
    params: { id: opts.classId ?? 'class-123' },
  };
}

/** classes tablosu sorgu yanıtı */
function mockClassRow(teacherId: string, classId = 'class-123') {
  mockQuery.mockResolvedValueOnce({
    rows: [{ id: classId, teacher_id: teacherId, name: 'Test Sınıf', branch: null, created_at: new Date() }],
    rowCount: 1,
  } as any);
}

/** teacher_class_subjects sorgu yanıtı */
function mockSubjectCheck(found: boolean) {
  mockQuery.mockResolvedValueOnce({
    rows: found ? [{ id: 'tcs-1' }] : [],
    rowCount: found ? 1 : 0,
  } as any);
}

describe('authorizeClass middleware', () => {
  let next: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    next = vi.fn();
    vi.clearAllMocks();
  });

  it('teacherId yokken 401 döner', async () => {
    const req = mockReq({});
    (req as any).teacherId = undefined;
    (req as any).userId = undefined;
    const res = mockRes();
    await authorizeClass(req as Request, res, next as NextFunction);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('sınıf bulunamazsa 404 döner', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
    const req = mockReq({ teacherId: 'teacher-1', classId: 'missing-class' });
    const res = mockRes();
    await authorizeClass(req as Request, res, next as NextFunction);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ERROR_CODES.NOT_FOUND })
    );
  });

  // ── Sınıf sahibi ────────────────────────────────────────────────────────

  it('sınıf sahibi öğretmen erişimine izin verir', async () => {
    mockClassRow('teacher-1');
    const req = mockReq({ teacherId: 'teacher-1' });
    const res = mockRes();
    await authorizeClass(req as Request, res, next as NextFunction);
    // teacher_class_subjects sorgusu çalışmamalı — sınıf sahibi direkt geçer
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  // ── Ortak öğretmen (teacher_class_subjects) ─────────────────────────────

  it('teacher_class_subjects kaydı olan ortak öğretmen erişimine izin verir', async () => {
    // Sınıf başka öğretmene ait
    mockClassRow('teacher-owner');
    // Ortak öğretmen teacher_class_subjects tablosunda var
    mockSubjectCheck(true);

    const req = mockReq({ teacherId: 'teacher-shared' });
    const res = mockRes();
    await authorizeClass(req as Request, res, next as NextFunction);

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('teacher_class_subjects kaydı olmayan öğretmen 403 alır', async () => {
    mockClassRow('teacher-owner');
    mockSubjectCheck(false);

    const req = mockReq({ teacherId: 'teacher-other' });
    const res = mockRes();
    await authorizeClass(req as Request, res, next as NextFunction);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ERROR_CODES.FORBIDDEN })
    );
  });

  it('req.classRecord sınıf sahibi olduğunda doğru atanır', async () => {
    mockClassRow('teacher-1');
    const req = mockReq({ teacherId: 'teacher-1' });
    const res = mockRes();
    await authorizeClass(req as Request, res, next as NextFunction);
    expect((req as any).classRecord).toBeDefined();
    expect((req as any).classRecord.teacherId).toBe('teacher-1');
  });
});
