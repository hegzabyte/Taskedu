/**
 * authorizeFolder middleware — Property-Based Testler
 * Feature: kullanici-kayit-sistemi
 *
 * Özellik 8:  Öğretmen erişim izolasyonu  → iki farklı öğretmen, birinin ders klasörüne diğeri erişirse 403
 * Özellik 10: Öğrenci erişim izolasyonu   → çapraz klasör erişimi → 403; kendi klasörünü silme → 403
 *
 * Validates: Gereksinimler 4.1, 4.5, 5.1, 5.2, 5.3, 5.4
 *
 * DB sorguları mock'lanır — gerçek veritabanı bağlantısı gerektirmez.
 * Minimum 100 iterasyon per property.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { Request, Response } from 'express';
import { ERROR_CODES } from '../constants';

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
  userId: string;
  userRole: 'teacher' | 'student';
  folderId: string;
  method?: string;
}): Request {
  return {
    userId: opts.userId,
    userRole: opts.userRole,
    params: { folderId: opts.folderId },
    method: opts.method ?? 'GET',
  } as unknown as Request;
}

/**
 * Öğretmen için mock sorguları ayarla:
 * 1. teacher_subjects sorgusunda verilen subjectFolderIds döner
 * 2. ancestor CTE sorgusunda verilen ancestorIds döner
 */
function setupTeacherMocks(subjectFolderIds: string[], ancestorIds: string[]) {
  // 1. teacher_subjects sorgusu
  mockQuery.mockResolvedValueOnce({
    rows: subjectFolderIds.map((id) => ({ folder_id: id })),
    rowCount: subjectFolderIds.length,
  } as any);

  // 2. ancestor CTE sorgusu
  mockQuery.mockResolvedValueOnce({
    rows: ancestorIds.map((id) => ({ id })),
    rowCount: ancestorIds.length,
  } as any);
}

/**
 * Öğrenci için mock sorguları ayarla:
 * 1. student_enrollments sorgusunda verilen studentFolderIds döner
 * 2. ancestor CTE sorgusunda verilen ancestorIds döner (DELETE case'inde çağrılmaz)
 */
function setupStudentMocks(studentFolderIds: string[], ancestorIds?: string[]) {
  // 1. student_enrollments sorgusu
  mockQuery.mockResolvedValueOnce({
    rows: studentFolderIds.map((id) => ({ student_folder_id: id })),
    rowCount: studentFolderIds.length,
  } as any);

  // 2. ancestor CTE sorgusu (sadece DELETE+root değilse)
  if (ancestorIds !== undefined) {
    mockQuery.mockResolvedValueOnce({
      rows: ancestorIds.map((id) => ({ id })),
      rowCount: ancestorIds.length,
    } as any);
  }
}

// ─── UUID benzeri arbitrary ──────────────────────────────────────────────────

/**
 * UUID v4 formatında string üretir (örn: "a1b2c3d4-e5f6-7890-abcd-ef1234567890")
 * Gerçek UUID formatını simüle eder fakat tam RFC4122 uyumlu olmak zorunda değil.
 */
const uuidArb = fc
  .tuple(
    fc.hexaString({ minLength: 8, maxLength: 8 }),
    fc.hexaString({ minLength: 4, maxLength: 4 }),
    fc.hexaString({ minLength: 4, maxLength: 4 }),
    fc.hexaString({ minLength: 4, maxLength: 4 }),
    fc.hexaString({ minLength: 12, maxLength: 12 }),
  )
  .map(([a, b, c, d, e]) => `${a}-${b}-${c}-${d}-${e}`);

/**
 * İki farklı UUID üretir (aynı değer olmadığından emin olur)
 */
const twoDistinctUuidsArb = fc
  .tuple(uuidArb, uuidArb)
  .filter(([a, b]) => a !== b);

// ─────────────────────────────────────────────────────────────────────────────
// Özellik 8: Öğretmen erişim izolasyonu
// ─────────────────────────────────────────────────────────────────────────────

describe('Özellik 8: Öğretmen erişim izolasyonu', () => {
  // Feature: kullanici-kayit-sistemi, Property 8

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it(
    'Öğretmen B, Öğretmen A\'nın ders klasörüne erişirse 403 FORBIDDEN döner',
    async () => {
      /**
       * Validates: Gereksinimler 4.1, 4.5
       *
       * İki farklı öğretmen (teacherA, teacherB) her biri ayrı ders klasörlerine sahip.
       * teacherB, teacherA'nın ders klasörüne (veya alt klasörüne) erişmeye çalıştığında
       * authorizeFolder 403 FORBIDDEN döndürmeli.
       *
       * Senaryo:
       *   - teacherA → subjectFolderA'ya sahip
       *   - teacherB → subjectFolderB'ye sahip (subjectFolderA'ya sahip değil)
       *   - teacherB, targetFolder (subjectFolderA'nın altı) erişmeye çalışır
       *   - Beklenen: 403 FORBIDDEN
       */
      await fc.assert(
        fc.asyncProperty(
          // teacherA ID, teacherB ID, subjectFolderA, subjectFolderB, hedef klasör
          fc.tuple(uuidArb, uuidArb, uuidArb, uuidArb, uuidArb).filter(
            ([teacherA, teacherB, folderA, folderB, target]) =>
              teacherA !== teacherB &&
              folderA !== folderB &&
              // hedef klasör teacher A'nın ders klasörünün hiyerarşisinde
              target !== folderB,
          ),
          async ([_teacherA, teacherB, subjectFolderA, subjectFolderB, targetFolder]) => {
            vi.clearAllMocks();

            // teacherB'nin teacher_subjects kaydı: sadece subjectFolderB var
            // targetFolder'ın ancestor'ları: targetFolder kendisi + subjectFolderA (teacherB'nin klasörü değil)
            setupTeacherMocks(
              [subjectFolderB],                     // teacherB'nin ders klasörleri
              [targetFolder, subjectFolderA],       // targetFolder'ın ancestor'ları (subjectFolderB yok)
            );

            const req = mockReq({
              userId: teacherB,
              userRole: 'teacher',
              folderId: targetFolder,
              method: 'GET',
            });
            const res = mockRes();
            const next = vi.fn();

            await authorizeFolder(req, res, next as any);

            // teacherB'nin erişimi reddedilmeli
            return (
              next.mock.calls.length === 0 &&
              (res.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] === 403 &&
              (res.json as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]?.code === ERROR_CODES.FORBIDDEN
            );
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Öğretmen kendi ders klasörüne her zaman erişebilir (izolasyon sadece cross-teacher\'ı etkiler)',
    async () => {
      /**
       * Validates: Gereksinim 4.1
       *
       * Bir öğretmen, kendi teacher_subjects kaydındaki klasörün
       * alt hiyerarşisindeki bir klasöre erişmeye çalışırsa izin verilmeli.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(uuidArb, uuidArb, uuidArb).filter(
            ([teacher, subjectFolder, childFolder]) =>
              teacher !== subjectFolder && subjectFolder !== childFolder,
          ),
          async ([teacherId, subjectFolderId, childFolderId]) => {
            vi.clearAllMocks();

            // teacher'ın ders klasörü: subjectFolderId
            // childFolder'ın ancestor'ları: childFolder + subjectFolderId (öğretmenin klasörü dahil)
            setupTeacherMocks(
              [subjectFolderId],
              [childFolderId, subjectFolderId],
            );

            const req = mockReq({
              userId: teacherId,
              userRole: 'teacher',
              folderId: childFolderId,
              method: 'GET',
            });
            const res = mockRes();
            const next = vi.fn();

            await authorizeFolder(req, res, next as any);

            // Erişim verilmeli
            return (
              next.mock.calls.length === 1 &&
              (res.status as ReturnType<typeof vi.fn>).mock.calls.length === 0
            );
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Öğretmene birden fazla ders klasörü atanmışsa, herhangi birine erişim verilir; başkasına reddedilir',
    async () => {
      /**
       * Validates: Gereksinimler 4.1, 4.5
       *
       * Öğretmen birden fazla derse atanmışsa, sahip olduğu klasörlerden
       * birine erişirken izin almalı; ait olmadığı bir klasöre erişince 403 almalı.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(uuidArb, uuidArb, uuidArb, uuidArb).filter(
            ([teacher, folderA, folderB, otherFolder]) =>
              folderA !== folderB &&
              folderA !== otherFolder &&
              folderB !== otherFolder &&
              teacher !== folderA &&
              teacher !== folderB,
          ),
          async ([teacherId, ownedFolderA, ownedFolderB, foreignFolderId]) => {
            vi.clearAllMocks();

            // Erişim izin case: öğretmen ownedFolderA'ya erişiyor
            setupTeacherMocks(
              [ownedFolderA, ownedFolderB],
              [ownedFolderA],  // ancestor: sadece kendisi
            );

            const req1 = mockReq({
              userId: teacherId,
              userRole: 'teacher',
              folderId: ownedFolderA,
              method: 'GET',
            });
            const res1 = mockRes();
            const next1 = vi.fn();
            await authorizeFolder(req1, res1, next1 as any);

            const accessGranted = next1.mock.calls.length === 1;

            vi.clearAllMocks();

            // Erişim red case: öğretmen foreignFolderId'ye erişiyor
            setupTeacherMocks(
              [ownedFolderA, ownedFolderB],
              [foreignFolderId],  // ancestor: sadece kendisi, öğretmenin klasörü yok
            );

            const req2 = mockReq({
              userId: teacherId,
              userRole: 'teacher',
              folderId: foreignFolderId,
              method: 'GET',
            });
            const res2 = mockRes();
            const next2 = vi.fn();
            await authorizeFolder(req2, res2, next2 as any);

            const accessDenied =
              next2.mock.calls.length === 0 &&
              (res2.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] === 403;

            return accessGranted && accessDenied;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Özellik 10: Öğrenci erişim izolasyonu
// ─────────────────────────────────────────────────────────────────────────────

describe('Özellik 10: Öğrenci erişim izolasyonu', () => {
  // Feature: kullanici-kayit-sistemi, Property 10

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it(
    'Öğrenci B, Öğrenci A\'nın klasörüne erişirse 403 FORBIDDEN döner',
    async () => {
      /**
       * Validates: Gereksinimler 5.3, 5.4
       *
       * İki farklı öğrenci (studentA, studentB) her biri ayrı student_folder_id'ye sahip.
       * studentB, studentA'nın klasörüne (veya alt klasörüne) erişmeye çalıştığında
       * authorizeFolder 403 FORBIDDEN döndürmeli.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(uuidArb, uuidArb, uuidArb, uuidArb, uuidArb).filter(
            ([sA, sB, fA, fB, target]) =>
              sA !== sB &&
              fA !== fB &&
              fA !== target &&
              fB !== target,
          ),
          async ([_studentA, studentB, studentFolderA, studentFolderB, targetFolder]) => {
            vi.clearAllMocks();

            // studentB'nin student_enrollments kaydı: studentFolderB
            // targetFolder'ın ancestor'ları: targetFolder + studentFolderA (studentB'nin klasörü değil)
            setupStudentMocks(
              [studentFolderB],
              [targetFolder, studentFolderA],
            );

            const req = mockReq({
              userId: studentB,
              userRole: 'student',
              folderId: targetFolder,
              method: 'GET',
            });
            const res = mockRes();
            const next = vi.fn();

            await authorizeFolder(req, res, next as any);

            return (
              next.mock.calls.length === 0 &&
              (res.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] === 403 &&
              (res.json as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]?.code === ERROR_CODES.FORBIDDEN
            );
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Öğrenci kendi Öğrenci_Klasörü\'nü DELETE ile silmeye çalışırsa 403 döner',
    async () => {
      /**
       * Validates: Gereksinim 5.2
       *
       * Öğrenci kendi student_folder_id'sine DELETE isteği gönderirse,
       * authorizeFolder 403 FORBIDDEN döndürmeli.
       */
      await fc.assert(
        fc.asyncProperty(
          twoDistinctUuidsArb,
          async ([studentId, studentFolderId]) => {
            vi.clearAllMocks();

            // student_enrollments: studentFolderId döner
            // DELETE + kendi root klasörü → ancestor sorgusuna gerek yok (erken return)
            setupStudentMocks(
              [studentFolderId],
              undefined, // ancestor sorgusu çağrılmaz
            );

            const req = mockReq({
              userId: studentId,
              userRole: 'student',
              folderId: studentFolderId,
              method: 'DELETE',
            });
            const res = mockRes();
            const next = vi.fn();

            await authorizeFolder(req, res, next as any);

            return (
              next.mock.calls.length === 0 &&
              (res.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] === 403 &&
              (res.json as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]?.code === ERROR_CODES.FORBIDDEN
            );
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Öğrenci kendi Öğrenci_Klasörü altındaki bir klasöre erişebilir',
    async () => {
      /**
       * Validates: Gereksinim 5.1
       *
       * Öğrenci, kendi student_folder_id hiyerarşisindeki bir klasöre
       * erişmeye çalışırsa izin verilmeli.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(uuidArb, uuidArb, uuidArb).filter(
            ([student, studentFolder, childFolder]) =>
              student !== studentFolder &&
              studentFolder !== childFolder &&
              student !== childFolder,
          ),
          async ([studentId, studentFolderId, childFolderId]) => {
            vi.clearAllMocks();

            // student_enrollments: studentFolderId döner
            // childFolder'ın ancestor'ları: childFolder + studentFolderId (öğrencinin klasörü dahil)
            setupStudentMocks(
              [studentFolderId],
              [childFolderId, studentFolderId],
            );

            const req = mockReq({
              userId: studentId,
              userRole: 'student',
              folderId: childFolderId,
              method: 'GET',
            });
            const res = mockRes();
            const next = vi.fn();

            await authorizeFolder(req, res, next as any);

            return (
              next.mock.calls.length === 1 &&
              (res.status as ReturnType<typeof vi.fn>).mock.calls.length === 0
            );
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Öğrenci DELETE ile kendi root klasörünün dışındaki bir alt klasörünü silebilir',
    async () => {
      /**
       * Validates: Gereksinim 5.1
       *
       * Öğrenci, kendi student_folder_id hiyerarşisindeki bir ALT klasörü
       * (root olmayan) DELETE ile silmeye çalışırsa izin verilmeli.
       * Sadece root klasörünü silmesi engellenir.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(uuidArb, uuidArb, uuidArb).filter(
            ([student, studentFolder, childFolder]) =>
              student !== studentFolder &&
              studentFolder !== childFolder &&
              student !== childFolder,
          ),
          async ([studentId, studentFolderId, childFolderId]) => {
            vi.clearAllMocks();

            // student_enrollments: studentFolderId döner
            // childFolderId root klasör değil → DELETE izni var
            // ancestor CTE: childFolder + studentFolderId
            setupStudentMocks(
              [studentFolderId],
              [childFolderId, studentFolderId],
            );

            const req = mockReq({
              userId: studentId,
              userRole: 'student',
              folderId: childFolderId,
              method: 'DELETE',
            });
            const res = mockRes();
            const next = vi.fn();

            await authorizeFolder(req, res, next as any);

            return (
              next.mock.calls.length === 1 &&
              (res.status as ReturnType<typeof vi.fn>).mock.calls.length === 0
            );
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Birden fazla kayıtlı öğrenci — çapraz erişim her zaman 403 döner',
    async () => {
      /**
       * Validates: Gereksinimler 5.3, 5.4
       *
       * Öğrencinin birden fazla enrollment kaydı olsa bile,
       * tamamen farklı bir öğrencinin klasörüne erişimi reddedilmeli.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(uuidArb, uuidArb, uuidArb, uuidArb).filter(
            ([sB, fA, fB1, fB2]) =>
              fA !== fB1 &&
              fA !== fB2 &&
              fB1 !== fB2 &&
              sB !== fA &&
              sB !== fB1 &&
              sB !== fB2,
          ),
          async ([studentB, foreignFolder, ownFolder1, ownFolder2]) => {
            vi.clearAllMocks();

            // studentB'nin iki enrollment'ı var: ownFolder1, ownFolder2
            // foreignFolder'ın ancestor'ları: sadece kendisi (ne ownFolder1 ne ownFolder2)
            setupStudentMocks(
              [ownFolder1, ownFolder2],
              [foreignFolder],
            );

            const req = mockReq({
              userId: studentB,
              userRole: 'student',
              folderId: foreignFolder,
              method: 'GET',
            });
            const res = mockRes();
            const next = vi.fn();

            await authorizeFolder(req, res, next as any);

            return (
              next.mock.calls.length === 0 &&
              (res.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] === 403 &&
              (res.json as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]?.code === ERROR_CODES.FORBIDDEN
            );
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );
});
