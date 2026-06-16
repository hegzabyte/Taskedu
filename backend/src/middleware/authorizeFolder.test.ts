/**
 * authorizeFolder middleware birim testleri
 * Gereksinimler: 4.5, 5.1, 5.2, 5.3, 5.4
 *
 * DB sorguları mock'lanır — gerçek veritabanı bağlantısı gerektirmez.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { ERROR_CODES } from '../constants';
import { UserRole } from '../types';

// DB modülünü mock'la
vi.mock('../db', () => ({
  query: vi.fn(),
}));

import { query } from '../db';
import { authorizeFolder } from './authorizeFolder';

const mockQuery = vi.mocked(query);

// ─── Yardımcılar ────────────────────────────────────────────────────────────

function mockRes() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
  return res;
}

function mockReq(opts: {
  userId?: string;
  userRole?: UserRole;
  folderId?: string;
  method?: string;
}): Partial<Request> {
  return {
    userId: opts.userId,
    userRole: opts.userRole,
    params: { folderId: opts.folderId ?? 'folder-123' },
    method: opts.method ?? 'GET',
  };
}

/**
 * Recursive CTE ancestor sorgusunu simüle eder.
 * Verilen ancestor id listesiyle mock yanıt döner.
 */
function mockAncestors(ids: string[]) {
  mockQuery.mockResolvedValueOnce({
    rows: ids.map((id) => ({ id })),
    rowCount: ids.length,
  } as any);
}

// ─── Testler ────────────────────────────────────────────────────────────────

describe('authorizeFolder middleware', () => {
  let next: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    next = vi.fn();
    vi.clearAllMocks();
  });

  // ── Kimlik doğrulama eksik ─────────────────────────────────────────────

  it('userId yokken 401 döner', async () => {
    const req = mockReq({ userRole: 'teacher' });
    (req as any).userId = undefined;
    const res = mockRes();
    await authorizeFolder(req as Request, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ERROR_CODES.TOKEN_MISSING })
    );
  });

  it('userRole yokken 401 döner', async () => {
    const req = mockReq({ userId: 'user-1' });
    (req as any).userRole = undefined;
    const res = mockRes();
    await authorizeFolder(req as Request, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });

  // ── Öğretmen: kendi dersinin klasörüne erişim ──────────────────────────

  it('öğretmen kendi dersinin klasörüne GET erişimine izin verir', async () => {
    const subjectFolderId = 'subject-folder-1';
    const targetFolderId = 'child-folder-abc';

    // 1. sorgu: teacher_subjects → öğretmenin ders klasörlerini döner
    mockQuery.mockResolvedValueOnce({
      rows: [{ folder_id: subjectFolderId }],
      rowCount: 1,
    } as any);

    // 2. sorgu: ancestor CTE → hedef klasörün ancestor'larını döner (ders klasörü dahil)
    mockAncestors([targetFolderId, subjectFolderId]);

    const req = mockReq({
      userId: 'teacher-1',
      userRole: 'teacher',
      folderId: targetFolderId,
    });
    const res = mockRes();
    await authorizeFolder(req as Request, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('öğretmen başka dersin klasörüne erişirse 403 döner', async () => {
    // 1. sorgu: teacher_subjects → öğretmenin ders klasörü "subject-A"
    mockQuery.mockResolvedValueOnce({
      rows: [{ folder_id: 'subject-A' }],
      rowCount: 1,
    } as any);

    // 2. sorgu: ancestor CTE → hedef klasörün ancestor'ları "subject-B" içeriyor (farklı ders)
    mockAncestors(['target-folder', 'subject-B']);

    const req = mockReq({
      userId: 'teacher-1',
      userRole: 'teacher',
      folderId: 'target-folder',
    });
    const res = mockRes();
    await authorizeFolder(req as Request, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ERROR_CODES.FORBIDDEN })
    );
  });

  it('öğretmenin hiç derse atanmamışsa 403 döner', async () => {
    // 1. sorgu: teacher_subjects → boş sonuç
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

    const req = mockReq({
      userId: 'teacher-1',
      userRole: 'teacher',
      folderId: 'some-folder',
    });
    const res = mockRes();
    await authorizeFolder(req as Request, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  // ── Öğrenci: kendi klasörüne erişim ───────────────────────────────────

  it('öğrenci kendi Öğrenci_Klasörü altındaki alt klasöre erişimine izin verir', async () => {
    const studentFolderId = 'student-folder-1';
    const childFolderId = 'child-inside-student';

    // 1. sorgu: student_enrollments → öğrencinin student_folder_id'si
    mockQuery.mockResolvedValueOnce({
      rows: [{ student_folder_id: studentFolderId }],
      rowCount: 1,
    } as any);

    // 2. sorgu: ancestor CTE → hedef klasörün ancestor'ları (student_folder dahil)
    mockAncestors([childFolderId, studentFolderId]);

    const req = mockReq({
      userId: 'student-1',
      userRole: 'student',
      folderId: childFolderId,
    });
    const res = mockRes();
    await authorizeFolder(req as Request, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('öğrenci başka öğrencinin klasörüne erişirse 403 döner', async () => {
    // 1. sorgu: student_enrollments → öğrencinin kendi folder'ı "student-A"
    mockQuery.mockResolvedValueOnce({
      rows: [{ student_folder_id: 'student-A' }],
      rowCount: 1,
    } as any);

    // 2. sorgu: ancestor CTE → hedef klasörün ancestor'ları "student-B" içeriyor
    mockAncestors(['target-folder', 'student-B']);

    const req = mockReq({
      userId: 'student-1',
      userRole: 'student',
      folderId: 'target-folder',
    });
    const res = mockRes();
    await authorizeFolder(req as Request, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ERROR_CODES.FORBIDDEN })
    );
  });

  it('öğrenci kendi Öğrenci_Klasörünü DELETE ile silmeye çalışırsa 403 döner', async () => {
    const studentFolderId = 'student-folder-1';

    // 1. sorgu: student_enrollments
    mockQuery.mockResolvedValueOnce({
      rows: [{ student_folder_id: studentFolderId }],
      rowCount: 1,
    } as any);

    // Not: DELETE + kendi root klasörü → ancestor sorgusuna bile gerek kalmadan 403 döner
    const req = mockReq({
      userId: 'student-1',
      userRole: 'student',
      folderId: studentFolderId,
      method: 'DELETE',
    });
    const res = mockRes();
    await authorizeFolder(req as Request, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: ERROR_CODES.FORBIDDEN })
    );
  });

  it('öğrenci kayıt yokken (enrollments boş) 403 döner', async () => {
    // 1. sorgu: student_enrollments → boş
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

    const req = mockReq({
      userId: 'student-1',
      userRole: 'student',
      folderId: 'some-folder',
    });
    const res = mockRes();
    await authorizeFolder(req as Request, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
