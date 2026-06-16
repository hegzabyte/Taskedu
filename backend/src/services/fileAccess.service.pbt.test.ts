/**
 * fileAccess.service.ts — Property-Based Testler
 * Feature: ogrenci-ogretmen-dosya-goruntuleyici
 *
 * Property 1: Öğrenci erişim izni — 200 dönüşü
 * Property 2: Öğrenci erişim reddi — 403 dönüşü
 * Property 3: canStudentAccessFile — ata klasör erişimi
 *
 * DB sorguları mock'lanır — gerçek veritabanı bağlantısı gerektirmez.
 * Minimum 100 iterasyon per property.
 */

import { describe, it, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';

// DB modülünü mock'la
vi.mock('../db', () => ({
  query: vi.fn(),
}));

import { query } from '../db';
import { canStudentAccessFile } from './fileAccess.service';

const mockQuery = vi.mocked(query);

// ─── UUID benzeri arbitrary ──────────────────────────────────────────────────

/**
 * UUID v4 formatında string üretir.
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

// ─── Mock yardımcıları ───────────────────────────────────────────────────────

/**
 * canStudentAccessFile için DB mock sırası (güncellenmiş):
 *   1. getFolderAncestorIds → ancestor CTE sorgusu
 *   2. student_subject_folders sorgusu (öğrenciye özgü alt klasörler)
 *   3. student_enrollments sorgusu (eğer 2 eşleşme vermezse)
 *   4. teacher_class_subjects JOIN student_subject_folders → subject klasörleri (eğer 2+3 eşleşme vermezse)
 *   5. teacher_class_subjects JOIN student_enrollments → subject klasörleri (eğer 2+3+4 eşleşme vermezse)
 */
function setupStudentAccessMocks(opts: {
  ancestorIds: string[];
  subjectFolderIds: string[];
  enrollmentFolderIds?: string[];
  tcsSubjectFolderIds?: string[];
  enrollmentSubjectFolderIds?: string[];
}) {
  // 1. getFolderAncestorIds → ancestors CTE
  mockQuery.mockResolvedValueOnce({
    rows: opts.ancestorIds.map((id) => ({ id })),
    rowCount: opts.ancestorIds.length,
  } as any);

  // 2. student_subject_folders sorgusu
  mockQuery.mockResolvedValueOnce({
    rows: opts.subjectFolderIds.map((id) => ({ student_folder_id: id })),
    rowCount: opts.subjectFolderIds.length,
  } as any);

  // Eğer 2. sorgu eşleşme verdiyse geri kalanlar çağrılmaz
  if (opts.subjectFolderIds.some(id => opts.ancestorIds.includes(id))) return;

  // 3. student_enrollments sorgusu
  if (opts.enrollmentFolderIds !== undefined) {
    mockQuery.mockResolvedValueOnce({
      rows: opts.enrollmentFolderIds.map((id) => ({ student_folder_id: id })),
      rowCount: opts.enrollmentFolderIds.length,
    } as any);
    if (opts.enrollmentFolderIds.some(id => opts.ancestorIds.includes(id))) return;
  } else {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
  }

  // 4. teacher_class_subjects JOIN student_subject_folders (subject klasörleri)
  if (opts.tcsSubjectFolderIds !== undefined) {
    mockQuery.mockResolvedValueOnce({
      rows: opts.tcsSubjectFolderIds.map((id) => ({ subject_folder_id: id })),
      rowCount: opts.tcsSubjectFolderIds.length,
    } as any);
    if (opts.tcsSubjectFolderIds.some(id => opts.ancestorIds.includes(id))) return;
  } else {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
  }

  // 5. teacher_class_subjects JOIN student_enrollments (enrollment subject klasörleri)
  if (opts.enrollmentSubjectFolderIds !== undefined) {
    mockQuery.mockResolvedValueOnce({
      rows: opts.enrollmentSubjectFolderIds.map((id) => ({ subject_folder_id: id })),
      rowCount: opts.enrollmentSubjectFolderIds.length,
    } as any);
  } else {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Property 1: Öğrenci erişim izni — 200 dönüşü
// ─────────────────────────────────────────────────────────────────────────────

describe('Property 1: Öğrenci erişim izni — canStudentAccessFile true döner', () => {
  // Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property 1: Öğrenci erişim izni — 200 dönüşü

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it(
    'student_subject_folders ile eşleşen folder_id için canStudentAccessFile true döner',
    async () => {
      /**
       * Validates: Requirements 1.1, 1.4
       *
       * Herhangi bir öğrenci ve herhangi bir dosya için, dosyanın folder_id'si
       * öğrencinin yetkili klasör hiyerarşisindeyse (student_subject_folders),
       * canStudentAccessFile true döndürmeli.
       *
       * Senaryo:
       *   - Öğrencinin subject folder'ı: authorizedFolderId
       *   - Dosyanın folder_id: childFolderId
       *   - childFolderId'nin atası: authorizedFolderId (hiyerarşi içinde)
       *   - Beklenen: true
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb, uuidArb)
            .filter(
              ([student, authorizedFolder, childFolder]) =>
                student !== authorizedFolder &&
                student !== childFolder &&
                authorizedFolder !== childFolder,
            ),
          async ([studentId, authorizedFolderId, childFolderId]) => {
            vi.clearAllMocks();

            // childFolderId'nin ataları: kendisi + authorizedFolderId
            setupStudentAccessMocks({
              ancestorIds: [childFolderId, authorizedFolderId],
              subjectFolderIds: [authorizedFolderId],
              // subject folders eşleşti → enrollment sorgusu çağrılmaz
            });

            const result = await canStudentAccessFile(studentId, {
              folder_id: childFolderId,
              teacher_id: null,
            });

            return result === true;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'student_enrollments ile eşleşen folder_id için canStudentAccessFile true döner',
    async () => {
      /**
       * Validates: Requirements 1.1, 1.4
       *
       * student_subject_folders eşleşme vermezse, student_enrollments
       * içindeki klasörle eşleşen folder_id için true döndürülmeli.
       *
       * Senaryo:
       *   - Öğrencinin subject folders: [] (boş)
       *   - Öğrencinin enrollment folder'ı: enrollmentFolderId
       *   - Dosyanın folder_id: childFolderId
       *   - childFolderId'nin ataları içinde enrollmentFolderId var
       *   - Beklenen: true
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb, uuidArb)
            .filter(
              ([student, enrollmentFolder, childFolder]) =>
                student !== enrollmentFolder &&
                student !== childFolder &&
                enrollmentFolder !== childFolder,
            ),
          async ([studentId, enrollmentFolderId, childFolderId]) => {
            vi.clearAllMocks();

            // childFolderId'nin ataları: kendisi + enrollmentFolderId
            setupStudentAccessMocks({
              ancestorIds: [childFolderId, enrollmentFolderId],
              subjectFolderIds: [], // eşleşme yok → enrollment sorgusu çağrılır
              enrollmentFolderIds: [enrollmentFolderId],
            });

            const result = await canStudentAccessFile(studentId, {
              folder_id: childFolderId,
              teacher_id: null,
            });

            return result === true;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'folder_id doğrudan atanmış klasörün kendisiyse true döner (eşit durum)',
    async () => {
      /**
       * Validates: Requirements 1.1, 1.4
       *
       * folder_id, öğrencinin student_folder_id'sine tam olarak eşitse
       * (alt klasör değil, kendisi), yine de true döndürülmeli.
       *
       * Senaryo:
       *   - Dosyanın folder_id == öğrencinin authorized folder_id
       *   - Ancestors: sadece authorizedFolderId kendisi
       *   - Beklenen: true
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb)
            .filter(([student, folder]) => student !== folder),
          async ([studentId, authorizedFolderId]) => {
            vi.clearAllMocks();

            // folder kendi atasıdır (sadece kendisi)
            setupStudentAccessMocks({
              ancestorIds: [authorizedFolderId],
              subjectFolderIds: [authorizedFolderId],
            });

            const result = await canStudentAccessFile(studentId, {
              folder_id: authorizedFolderId,
              teacher_id: null,
            });

            return result === true;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Property 2: Öğrenci erişim reddi — 403 dönüşü
// ─────────────────────────────────────────────────────────────────────────────

describe('Property 2: Öğrenci erişim reddi — canStudentAccessFile false döner', () => {
  // Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property 2: Öğrenci erişim reddi — 403 dönüşü

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it(
    'folder_id null olduğunda canStudentAccessFile her zaman false döner',
    async () => {
      /**
       * Validates: Requirements 1.3
       *
       * Dosyanın folder_id'si null ise öğrenci erişimi reddedilmeli.
       * canStudentAccessFile, folder_id yoksa doğrudan false döndürür.
       */
      await fc.assert(
        fc.asyncProperty(
          uuidArb,
          async (studentId) => {
            vi.clearAllMocks();

            // folder_id null — DB sorgularına gerek yok
            const result = await canStudentAccessFile(studentId, {
              folder_id: null,
              teacher_id: null,
            });

            return result === false;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Öğrencinin yetkili klasör hiyerarşisi dışındaki folder_id için false döner',
    async () => {
      /**
       * Validates: Requirements 1.3
       *
       * Dosyanın folder_id'si öğrencinin yetkili klasör hiyerarşisinde değilse
       * (ne subject_folders ne de enrollments eşleşmiyorsa) false döndürülmeli.
       *
       * Senaryo:
       *   - Öğrencinin authorized folder: authorizedFolderId
       *   - Dosyanın folder_id: foreignFolderId
       *   - foreignFolderId'nin ataları: sadece kendisi (authorizedFolderId yok)
       *   - Beklenen: false
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb, uuidArb)
            .filter(
              ([student, authorizedFolder, foreignFolder]) =>
                student !== authorizedFolder &&
                student !== foreignFolder &&
                authorizedFolder !== foreignFolder,
            ),
          async ([studentId, authorizedFolderId, foreignFolderId]) => {
            vi.clearAllMocks();

            // foreignFolderId'nin ataları: sadece kendisi (authorizedFolderId yok)
            setupStudentAccessMocks({
              ancestorIds: [foreignFolderId],
              subjectFolderIds: [authorizedFolderId],
              enrollmentFolderIds: [authorizedFolderId],
            });

            const result = await canStudentAccessFile(studentId, {
              folder_id: foreignFolderId,
              teacher_id: null,
            });

            return result === false;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Hiçbir enrollment ve subject folder kaydı olmayan öğrenci için her zaman false döner',
    async () => {
      /**
       * Validates: Requirements 1.3
       *
       * Öğrencinin hiç yetkili klasörü yoksa (ne subject_folders ne enrollment),
       * canStudentAccessFile false döndürmeli.
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb)
            .filter(([student, folder]) => student !== folder),
          async ([studentId, someFolderId]) => {
            vi.clearAllMocks();

            setupStudentAccessMocks({
              ancestorIds: [someFolderId],
              subjectFolderIds: [], // boş
              enrollmentFolderIds: [], // boş
            });

            const result = await canStudentAccessFile(studentId, {
              folder_id: someFolderId,
              teacher_id: null,
            });

            return result === false;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Farklı öğrencinin (B) folder hiyerarşisi dışındaki dosyaya erişim her zaman false döner',
    async () => {
      /**
       * Validates: Requirements 1.3
       *
       * Öğrenci B, Öğrenci A'nın klasörüne erişmeye çalışırsa false döndürülmeli.
       * (Çapraz öğrenci erişim reddi)
       *
       * Senaryo:
       *   - studentB'nin authorized folder: folderB
       *   - Dosyanın folder_id: folderA (studentA'nın klasörü)
       *   - folderA'nın ataları: sadece folderA (folderB yok)
       *   - Beklenen: false
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb, uuidArb, uuidArb)
            .filter(
              ([sA, sB, fA, fB]) =>
                sA !== sB &&
                fA !== fB &&
                sA !== fA &&
                sA !== fB &&
                sB !== fA &&
                sB !== fB,
            ),
          async ([_studentA, studentB, folderA, folderB]) => {
            vi.clearAllMocks();

            // folderA'nın ataları: sadece kendisi
            setupStudentAccessMocks({
              ancestorIds: [folderA],
              subjectFolderIds: [folderB], // studentB'nin folder'ı
              enrollmentFolderIds: [folderB], // studentB'nin folder'ı
            });

            const result = await canStudentAccessFile(studentB, {
              folder_id: folderA,
              teacher_id: null,
            });

            return result === false;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// Property 3: canStudentAccessFile — ata klasör erişimi
// ─────────────────────────────────────────────────────────────────────────────

describe('Property 3: canStudentAccessFile — ata klasör erişimi', () => {
  // Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property 3: canStudentAccessFile — ata klasör erişimi

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it(
    'Atanan klasörün kendisine erişim true döner; tamamen farklı klasöre erişim false döner',
    async () => {
      /**
       * Validates: Requirements 1.4
       *
       * Öğrenciye atanmış student_folder_id'ye tam olarak eşit veya
       * onun soyundan gelen folder_id → true.
       * Tamamen farklı bir folder_id → false.
       *
       * Her iterasyonda iki durum test edilir:
       *   1. Eşit (assigned): folder_id === student_folder_id → true
       *   2. Farklı (foreign): folder_id !== herhangi bir assigned folder → false
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb, uuidArb)
            .filter(
              ([student, assignedFolder, foreignFolder]) =>
                student !== assignedFolder &&
                student !== foreignFolder &&
                assignedFolder !== foreignFolder,
            ),
          async ([studentId, assignedFolderId, foreignFolderId]) => {
            // ── Durum 1: folder_id === assignedFolderId (eşit) ──
            vi.clearAllMocks();

            setupStudentAccessMocks({
              ancestorIds: [assignedFolderId], // sadece kendisi
              subjectFolderIds: [assignedFolderId],
            });

            const resultEqual = await canStudentAccessFile(studentId, {
              folder_id: assignedFolderId,
              teacher_id: null,
            });

            // ── Durum 2: folder_id === foreignFolderId (farklı) ──
            vi.clearAllMocks();

            setupStudentAccessMocks({
              ancestorIds: [foreignFolderId], // sadece kendisi (assignedFolderId yok)
              subjectFolderIds: [assignedFolderId],
              enrollmentFolderIds: [assignedFolderId],
            });

            const resultForeign = await canStudentAccessFile(studentId, {
              folder_id: foreignFolderId,
              teacher_id: null,
            });

            return resultEqual === true && resultForeign === false;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Atanan klasörün torun klasörlerine (3 seviye derin hiyerarşi) erişim true döner',
    async () => {
      /**
       * Validates: Requirements 1.4
       *
       * Öğrenciye atanmış student_folder_id'nin N seviye altındaki bir torun klasöre
       * erişim true döndürülmeli. Ancestor hiyerarşisi CTE ile hesaplanır;
       * mock, bunu simüle eder.
       *
       * Senaryo: root ← child ← grandchild (3 seviye)
       * root = assignedFolderId, dosya = grandchildFolderId
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb, uuidArb, uuidArb)
            .filter(
              ([student, root, child, grandchild]) =>
                new Set([student, root, child, grandchild]).size === 4,
            ),
          async ([studentId, rootFolderId, childFolderId, grandchildFolderId]) => {
            vi.clearAllMocks();

            // grandchildFolderId'nin ataları (CTE): grandchild, child, root
            setupStudentAccessMocks({
              ancestorIds: [grandchildFolderId, childFolderId, rootFolderId],
              subjectFolderIds: [rootFolderId],
            });

            const result = await canStudentAccessFile(studentId, {
              folder_id: grandchildFolderId,
              teacher_id: null,
            });

            return result === true;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Birden fazla atanmış klasörden biri hiyerarşide varsa true döner; hiçbiri yoksa false',
    async () => {
      /**
       * Validates: Requirements 1.4
       *
       * Öğrencinin birden fazla student_folder_id atanmış olabilir (çok dersli öğrenci).
       * Bunlardan biri bile dosyanın folder_id hiyerarşisindeyse true döndürülmeli.
       * Hiçbiri yoksa false döndürülmeli.
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb, uuidArb, uuidArb)
            .filter(
              ([student, f1, f2, target]) =>
                new Set([student, f1, f2, target]).size === 4,
            ),
          async ([studentId, folder1, folder2, targetFolderId]) => {
            // ── Durum 1: targetFolder, folder1'in alt hiyerarşisinde ──
            vi.clearAllMocks();

            setupStudentAccessMocks({
              ancestorIds: [targetFolderId, folder1], // folder1 var
              subjectFolderIds: [folder1, folder2],
            });

            const resultMatch = await canStudentAccessFile(studentId, {
              folder_id: targetFolderId,
              teacher_id: null,
            });

            // ── Durum 2: targetFolder hiçbirinin hiyerarşisinde değil ──
            vi.clearAllMocks();

            setupStudentAccessMocks({
              ancestorIds: [targetFolderId], // ne folder1 ne folder2
              subjectFolderIds: [folder1, folder2],
              enrollmentFolderIds: [folder1, folder2],
            });

            const resultNoMatch = await canStudentAccessFile(studentId, {
              folder_id: targetFolderId,
              teacher_id: null,
            });

            return resultMatch === true && resultNoMatch === false;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'enrollment ve subject_folders her ikisinde de yetki yoksa false döner (kombinasyon reddi)',
    async () => {
      /**
       * Validates: Requirements 1.4
       *
       * canStudentAccessFile hem student_subject_folders hem de student_enrollments
       * tablolarını kontrol eder. İkisi de eşleşme vermezse false dönmeli.
       * Bu test, her iki tablonun kontrol edildiğini doğrular.
       */
      await fc.assert(
        fc.asyncProperty(
          fc
            .tuple(uuidArb, uuidArb, uuidArb)
            .filter(
              ([student, authorized, target]) =>
                student !== authorized &&
                student !== target &&
                authorized !== target,
            ),
          async ([studentId, authorizedFolderId, targetFolderId]) => {
            vi.clearAllMocks();

            // targetFolderId hiyerarşisinde authorizedFolderId YOK
            setupStudentAccessMocks({
              ancestorIds: [targetFolderId],
              subjectFolderIds: [authorizedFolderId],  // subject: eşleşme yok
              enrollmentFolderIds: [authorizedFolderId], // enrollment: eşleşme yok
            });

            const result = await canStudentAccessFile(studentId, {
              folder_id: targetFolderId,
              teacher_id: null,
            });

            return result === false;
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );
});
