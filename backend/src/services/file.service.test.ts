/**
 * file.service.ts birim testleri
 * Requirement 10/11: Ortak öğretmen dosya yönetimi
 *
 * DB ve fs modülleri mock'lanır.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../db', () => ({ query: vi.fn(), withTransaction: vi.fn() }));
vi.mock('fs', () => ({
  default: {
    existsSync: vi.fn().mockReturnValue(true),
    unlinkSync: vi.fn(),
    statSync: vi.fn(),
  },
  existsSync: vi.fn().mockReturnValue(true),
  unlinkSync: vi.fn(),
  statSync: vi.fn(),
}));
vi.mock('path', async () => {
  const actual = await vi.importActual<typeof import('path')>('path');
  return { ...actual, default: actual };
});

import { query } from '../db';
import { deleteFile, updateFileMetadata, moveFile } from './file.service';

const mockQuery = vi.mocked(query);

/** Dosya + sınıf sahibi mock'u */
function mockFileWithClass(opts: {
  fileId: string;
  classId: string;
  classTeacherId: string;
  storagePath?: string;
}) {
  mockQuery.mockResolvedValueOnce({
    rows: [{
      id: opts.fileId,
      class_id: opts.classId,
      teacher_id: opts.classTeacherId,
      storage_path: opts.storagePath ?? 'uploads/test.pdf',
      display_name: 'Test Dosya',
      file_extension: '.pdf',
      mime_type: null,
      size_bytes: '1024',
      category: 'proje',
      uploaded_at: new Date(),
      updated_at: new Date(),
    }],
    rowCount: 1,
  } as any);
}

/** teacher_class_subjects kontrolü mock'u */
function mockSubjectCheck(found: boolean) {
  mockQuery.mockResolvedValueOnce({
    rows: found ? [{ id: 'tcs-1' }] : [],
    rowCount: found ? 1 : 0,
  } as any);
}

/** DELETE sonrası dönen boş sonuç */
function mockDeleteResult() {
  mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 } as any);
}

/** updateFileMetadata/moveFile için dönen dosya satırı */
function mockUpdatedFileRow(classId = 'class-1') {
  mockQuery.mockResolvedValueOnce({
    rows: [{
      id: 'file-1',
      class_id: classId,
      display_name: 'Güncellendi',
      storage_path: 'uploads/test.pdf',
      file_extension: '.pdf',
      mime_type: null,
      size_bytes: '1024',
      category: 'proje',
      folder_id: null,
      uploaded_at: new Date(),
      updated_at: new Date(),
    }],
    rowCount: 1,
  } as any);
}

describe('file.service — ortak öğretmen yetki kontrolü', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ── deleteFile ──────────────────────────────────────────────────────────

  describe('deleteFile', () => {
    it('sınıf sahibi öğretmen dosyayı silebilir', async () => {
      mockFileWithClass({ fileId: 'file-1', classId: 'class-1', classTeacherId: 'teacher-1' });
      mockDeleteResult();

      await expect(deleteFile('file-1', 'teacher-1')).resolves.toBeUndefined();
    });

    it('teacher_class_subjects ile atanmış ortak öğretmen dosyayı silebilir', async () => {
      mockFileWithClass({ fileId: 'file-1', classId: 'class-1', classTeacherId: 'teacher-owner' });
      mockSubjectCheck(true);
      mockDeleteResult();

      await expect(deleteFile('file-1', 'teacher-shared')).resolves.toBeUndefined();
    });

    it('yetkisiz öğretmen FORBIDDEN hatası alır', async () => {
      mockFileWithClass({ fileId: 'file-1', classId: 'class-1', classTeacherId: 'teacher-owner' });
      mockSubjectCheck(false);

      await expect(deleteFile('file-1', 'teacher-other')).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });

    it('dosya bulunamazsa NOT_FOUND hatası alır', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

      await expect(deleteFile('missing-file', 'teacher-1')).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });
  });

  // ── updateFileMetadata ──────────────────────────────────────────────────

  describe('updateFileMetadata', () => {
    it('sınıf sahibi öğretmen metadata güncelleyebilir', async () => {
      mockFileWithClass({ fileId: 'file-1', classId: 'class-1', classTeacherId: 'teacher-1' });
      mockUpdatedFileRow();

      const result = await updateFileMetadata('file-1', 'teacher-1', 'Yeni Ad');
      expect(result.displayName).toBe('Güncellendi');
    });

    it('teacher_class_subjects ile atanmış ortak öğretmen metadata güncelleyebilir', async () => {
      mockFileWithClass({ fileId: 'file-1', classId: 'class-1', classTeacherId: 'teacher-owner' });
      mockSubjectCheck(true);
      mockUpdatedFileRow();

      const result = await updateFileMetadata('file-1', 'teacher-shared', 'Yeni Ad');
      expect(result).toBeDefined();
    });

    it('yetkisiz öğretmen metadata güncelleyemez — FORBIDDEN', async () => {
      mockFileWithClass({ fileId: 'file-1', classId: 'class-1', classTeacherId: 'teacher-owner' });
      mockSubjectCheck(false);

      await expect(updateFileMetadata('file-1', 'teacher-other', 'Yeni Ad')).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });
  });

  // ── moveFile ────────────────────────────────────────────────────────────

  describe('moveFile', () => {
    it('sınıf sahibi öğretmen dosyayı taşıyabilir (root\'a)', async () => {
      mockFileWithClass({ fileId: 'file-1', classId: 'class-1', classTeacherId: 'teacher-1' });
      mockUpdatedFileRow();

      const result = await moveFile('file-1', 'teacher-1', null);
      expect(result).toBeDefined();
    });

    it('teacher_class_subjects ile atanmış ortak öğretmen dosyayı taşıyabilir', async () => {
      mockFileWithClass({ fileId: 'file-1', classId: 'class-1', classTeacherId: 'teacher-owner' });
      mockSubjectCheck(true);
      mockUpdatedFileRow();

      const result = await moveFile('file-1', 'teacher-shared', null);
      expect(result).toBeDefined();
    });

    it('yetkisiz öğretmen dosyayı taşıyamaz — FORBIDDEN', async () => {
      mockFileWithClass({ fileId: 'file-1', classId: 'class-1', classTeacherId: 'teacher-owner' });
      mockSubjectCheck(false);

      await expect(moveFile('file-1', 'teacher-other', null)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });
  });
});
