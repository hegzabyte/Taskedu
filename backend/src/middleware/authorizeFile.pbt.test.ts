/**
 * authorizeFile middleware — Property-Based Testler
 * Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property 6: Öğrenci DELETE isteği — her zaman 403
 *
 * Validates: Requirements 4.2, 4.3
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
import { authorizeFile } from './authorizeFile';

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
  fileId: string;
  method?: string;
}): Request {
  return {
    userId: opts.userId,
    userRole: opts.userRole,
    params: { fileId: opts.fileId },
    method: opts.method ?? 'GET',
  } as unknown as Request;
}

/**
 * Dosya kaydı döndüren DB mock'unu ayarla (authorizeFile DB sorgusunu çağırır)
 * Not: DELETE + student durumunda DB sorgusu çağrılmaz — erken return gerçekleşir
 */
function setupFileMock(fileId: string, folderId: string | null = null, teacherId: string | null = null) {
  mockQuery.mockResolvedValueOnce({
    rows: [
      {
        id: fileId,
        class_id: 'class-1',
        display_name: 'test-file.txt',
        storage_path: '/uploads/test-file.txt',
        file_extension: '.txt',
        mime_type: 'text/plain',
        size_bytes: '1024',
        category: 'performans',
        folder_id: folderId,
        uploaded_at: new Date(),
        updated_at: new Date(),
        teacher_id: teacherId,
      },
    ],
    rowCount: 1,
  } as any);
}

// ─── UUID benzeri arbitrary ──────────────────────────────────────────────────

const uuidArb = fc
  .tuple(
    fc.hexaString({ minLength: 8, maxLength: 8 }),
    fc.hexaString({ minLength: 4, maxLength: 4 }),
    fc.hexaString({ minLength: 4, maxLength: 4 }),
    fc.hexaString({ minLength: 4, maxLength: 4 }),
    fc.hexaString({ minLength: 12, maxLength: 12 }),
  )
  .map(([a, b, c, d, e]) => `${a}-${b}-${c}-${d}-${e}`);

// ─────────────────────────────────────────────────────────────────────────────
// Özellik 6: Öğrenci DELETE isteği — her zaman 403
// ─────────────────────────────────────────────────────────────────────────────

describe('Property 6: Öğrenci DELETE isteği — kendi klasörüne erişim', () => {
  // Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property 6: Öğrenci DELETE isteği — kendi klasörüne erişim
  // Güncelleme: Öğrenciler artık kendi yükledikleri dosyaları silebilir.
  // canStudentAccessFile doğrulamasından geçerlerse next() çağrılır.

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it(
    'Öğrenci DELETE isteğinde DB sorgusu çağrılır (erken return yok)',
    async () => {
      /**
       * Validates: güncellenmiş davranış — öğrenci DELETE isteği artık
       * erken reject edilmez; normal yetki akışından geçer.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(uuidArb, uuidArb),
          async ([studentId, fileId]) => {
            vi.clearAllMocks();

            // Dosya bulunamadı döndür — en az bir DB sorgusu yapılmalı
            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

            const req = mockReq({
              userId: studentId,
              userRole: 'student',
              fileId,
              method: 'DELETE',
            });
            const res = mockRes();
            const next = vi.fn();

            await authorizeFile(req, res, next as any);

            // DB sorgusu çağrılmış olmalı (erken return yok)
            return mockQuery.mock.calls.length > 0;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Öğretmen DELETE isteğinde next() çağrılır (teacher_class_subjects ile eşleşme)',
    async () => {
      /**
       * Validates: Requirements 4.3 (negatif test — öğretmen etkilenmemeli)
       */
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(uuidArb, uuidArb, uuidArb),
          async ([teacherId, fileId, folderId]) => {
            vi.clearAllMocks();

            // Mock DB: dosyayı döndür, öğretmen sahibi
            setupFileMock(fileId, folderId, teacherId);
            // teacher_class_subjects sorgusu — eşleşme var
            mockQuery.mockResolvedValueOnce({
              rows: [{ id: 'tcs-id' }],
              rowCount: 1,
            } as any);

            const req = mockReq({
              userId: teacherId,
              userRole: 'teacher',
              fileId,
              method: 'DELETE',
            });
            const res = mockRes();
            const next = vi.fn();

            await authorizeFile(req, res, next as any);

            // Öğretmen next() çağrılarak geçmeli
            return next.mock.calls.length === 1;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );
});
