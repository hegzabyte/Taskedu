/**
 * Dosya erişim yetkilendirme servisi testleri
 */

import { canTeacherAccessFile, canStudentAccessFile } from './fileAccess.service';
import { query } from '../db';

jest.mock('../db', () => ({
  query: jest.fn(),
}));

const mockQuery = query as jest.MockedFunction<typeof query>;

describe('fileAccess.service', () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it('öğretmeni sınıf sahibi olarak tanır', async () => {
    const allowed = await canTeacherAccessFile('teacher-1', {
      folder_id: null,
      teacher_id: 'teacher-1',
    });
    expect(allowed).toBe(true);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('paylaşımlı sınıfta öğretmeni ders klasörü hiyerarşisiyle tanır', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ id: 'student-folder' }, { id: 'subject-folder' }],
        rowCount: 2,
      } as never)
      .mockResolvedValueOnce({
        rows: [{ subject_folder_id: 'subject-folder' }],
        rowCount: 1,
      } as never);

    const allowed = await canTeacherAccessFile('teacher-1', {
      folder_id: 'student-folder',
      teacher_id: null,
    });

    expect(allowed).toBe(true);
  });

  it('öğrenciyi student_subject_folders ile tanır', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: 'student-folder' }],
      rowCount: 1,
    } as never);

    const allowed = await canStudentAccessFile('student-1', {
      folder_id: 'student-folder',
      teacher_id: null,
    });

    expect(allowed).toBe(true);
  });

  it('yetkisiz öğretmeni reddeder', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ id: 'other-folder' }],
        rowCount: 1,
      } as never)
      .mockResolvedValueOnce({
        rows: [{ subject_folder_id: 'subject-folder' }],
        rowCount: 1,
      } as never)
      .mockResolvedValueOnce({
        rows: [],
        rowCount: 0,
      } as never);

    const allowed = await canTeacherAccessFile('teacher-1', {
      folder_id: 'other-folder',
      teacher_id: null,
    });

    expect(allowed).toBe(false);
  });
});
