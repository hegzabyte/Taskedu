/**
 * Arduino .ino Dosya Workflow - Entegrasyon Testi
 * Feature: arduino-ino-desteği
 *
 * Task 11.1: End-to-end .ino workflow testi
 * Validates: Requirements 1.2, 2.2, 3.1, 3.2
 *
 * Tests the complete .ino file lifecycle:
 *   1. Upload .ino file (simulate by inserting DB record + writing to disk)
 *   2. View content via filePreview.service.ts (getFileContent)
 *   3. Edit content via textEditor.service.ts (updateFileContent)
 *   4. Read back and verify updated content is stored correctly
 *
 * Uses a real test database. Requires DB to be running and migrations applied.
 */

import dotenv from 'dotenv';
import path from 'path';

// Load .env before any DB connections are made
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import fs from 'fs';
import os from 'os';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { query, runMigrations, closePool } from '../db';
import { getFileContent } from './filePreview.service';
import { updateFileContent } from './textEditor.service';
import { CODE_EXTENSIONS, SUPPORTED_EXTENSIONS } from '../constants';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function createTestTeacher(): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO teachers (username, full_name, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [
      `testteacher_ino_integ_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      'Test Teacher INO Integration',
      '$2b$10$testhashdoesnotmatterforintegrationtest',
    ]
  );
  return result.rows[0].id;
}

async function createTestClass(teacherId: string): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO classes (teacher_id, name)
     VALUES ($1, $2)
     RETURNING id`,
    [teacherId, `Test Class INO Integ ${Date.now()}`]
  );
  return result.rows[0].id;
}

async function deleteTestTeacher(teacherId: string): Promise<void> {
  // Cascade removes classes → files
  await query('DELETE FROM teachers WHERE id = $1', [teacherId]);
}

/**
 * Simulates a .ino file upload:
 * - Writes content to a temp file on disk
 * - Inserts a files DB record with the given category
 * Returns the file ID and temp path for cleanup.
 */
async function simulateInoUpload(
  classId: string,
  displayName: string,
  content: string,
  category: 'performans' | 'proje'
): Promise<{ fileId: string; tempPath: string }> {
  const tempPath = path.join(
    os.tmpdir(),
    `ino_integ_${Date.now()}_${Math.random().toString(36).slice(2)}.ino`
  );
  const contentBuffer = Buffer.from(content, 'utf-8');
  fs.writeFileSync(tempPath, contentBuffer);

  const result = await query<{ id: string }>(
    `INSERT INTO files (class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      classId,
      displayName,
      tempPath,
      '.ino',
      'text/x-arduino',
      contentBuffer.length,
      category,
    ]
  );

  return { fileId: result.rows[0].id, tempPath };
}

async function cleanupFile(fileId: string, tempPath: string): Promise<void> {
  await query('DELETE FROM files WHERE id = $1', [fileId]).catch(() => {});
  try {
    if (fs.existsSync(tempPath)) {
      fs.unlinkSync(tempPath);
    }
  } catch {
    // ignore cleanup errors
  }
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('Arduino .ino Entegrasyon Testi – Tam Yaşam Döngüsü', () => {
  let teacherId: string;
  let classId: string;

  beforeAll(async () => {
    await runMigrations();
    teacherId = await createTestTeacher();
    classId = await createTestClass(teacherId);
  });

  afterAll(async () => {
    await deleteTestTeacher(teacherId);
    await closePool();
  });

  // -------------------------------------------------------------------------
  // Requirement 1.1 / 2.1 – .ino is in the accepted extension sets
  // -------------------------------------------------------------------------
  describe('Sabitler Kontrolü', () => {
    it('.ino uzantısı SUPPORTED_EXTENSIONS setinde bulunmalı (Gereksinim 1.1)', () => {
      expect(SUPPORTED_EXTENSIONS.has('.ino')).toBe(true);
    });

    it('.ino uzantısı CODE_EXTENSIONS setinde bulunmalı (Gereksinim 2.1)', () => {
      expect(CODE_EXTENSIONS.has('.ino')).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // 11.1 End-to-end workflow: upload → view → edit → save
  // Validates: Requirements 1.2, 2.2, 3.1, 3.2
  // -------------------------------------------------------------------------
  describe('11.1 End-to-End .ino Workflow: Yükle → Görüntüle → Düzenle → Kaydet', () => {
    it(
      '"proje" kategorisi ile .ino dosyası yükle, içeriğini görüntüle, düzenle ve kaydet; her adımda içerik bütünlüğünü doğrula',
      async () => {
        /**
         * **Validates: Requirements 1.2, 2.2, 3.1, 3.2**
         *
         * Tam .ino yaşam döngüsü testi:
         * Adım 1: .ino dosyasını geçerli Arduino kodu içeriğiyle yükle
         * Adım 2: filePreview.service üzerinden içeriği oku ve doğrula
         * Adım 3: textEditor.service üzerinden içeriği düzenle
         * Adım 4: Tekrar oku ve güncellenen içeriğin doğru saklandığını doğrula
         */

        const initialContent = [
          '// Arduino Blink Örneği',
          'void setup() {',
          '  pinMode(LED_BUILTIN, OUTPUT);',
          '}',
          '',
          'void loop() {',
          '  digitalWrite(LED_BUILTIN, HIGH);',
          '  delay(1000);',
          '  digitalWrite(LED_BUILTIN, LOW);',
          '  delay(1000);',
          '}',
        ].join('\n');

        const { fileId, tempPath } = await simulateInoUpload(
          classId,
          'blink.ino',
          initialContent,
          'proje'
        );

        try {
          // ------------------------------------------------------------------
          // Adım 1: Yükleme sonrası DB kaydını doğrula (Gereksinim 1.2)
          // ------------------------------------------------------------------
          const dbRecord = await query<{
            id: string;
            file_extension: string;
            mime_type: string;
            category: string;
            size_bytes: string;
          }>(
            'SELECT id, file_extension, mime_type, category, size_bytes FROM files WHERE id = $1',
            [fileId]
          );

          expect(dbRecord.rows.length).toBe(1);
          const row = dbRecord.rows[0];
          expect(row.file_extension).toBe('.ino');
          expect(row.mime_type).toBe('text/x-arduino');
          expect(row.category).toBe('proje');
          expect(Number(row.size_bytes)).toBe(Buffer.from(initialContent, 'utf-8').length);

          // Disk üzerindeki dosyanın varlığını doğrula
          expect(fs.existsSync(tempPath)).toBe(true);

          // ------------------------------------------------------------------
          // Adım 2: filePreview.service üzerinden içeriği görüntüle (Gereksinim 2.2)
          // ------------------------------------------------------------------
          const previewResult = await getFileContent(fileId, teacherId);

          expect(previewResult.content).toBe(initialContent);
          expect(previewResult.fileExtension).toBe('.ino');
          expect(previewResult.mimeType).toBe('text/x-arduino');
          expect(previewResult.displayName).toBe('blink.ino');
          expect(typeof previewResult.content).toBe('string');

          // ------------------------------------------------------------------
          // Adım 3: textEditor.service üzerinden içeriği düzenle (Gereksinim 3.1, 3.2)
          // ------------------------------------------------------------------
          const updatedContent = [
            '// Arduino Blink - Hızlandırılmış Versiyon',
            'const int LED_PIN = 13;',
            '',
            'void setup() {',
            '  pinMode(LED_PIN, OUTPUT);',
            '  Serial.begin(9600);',
            '  Serial.println("Hazir");',
            '}',
            '',
            'void loop() {',
            '  digitalWrite(LED_PIN, HIGH);',
            '  delay(500);',
            '  digitalWrite(LED_PIN, LOW);',
            '  delay(500);',
            '}',
          ].join('\n');

          const updateResult = await updateFileContent(fileId, teacherId, updatedContent);

          // Güncellenmiş kaydı doğrula
          expect(updateResult.fileExtension).toBe('.ino');
          expect(updateResult.sizeBytes).toBe(Buffer.from(updatedContent, 'utf-8').length);

          // ------------------------------------------------------------------
          // Adım 4: Güncellenen içeriği tekrar oku ve doğrula (Gereksinim 3.2)
          // ------------------------------------------------------------------
          const finalPreview = await getFileContent(fileId, teacherId);

          expect(finalPreview.content).toBe(updatedContent);
          expect(finalPreview.fileExtension).toBe('.ino');
          expect(finalPreview.content).not.toBe(initialContent);

          // Disk üzerindeki dosyanın güncellendiğini doğrula
          const diskContent = fs.readFileSync(tempPath, 'utf-8');
          expect(diskContent).toBe(updatedContent);
        } finally {
          await cleanupFile(fileId, tempPath);
        }
      },
      30_000
    );

    it(
      '"performans" kategorisi ile .ino dosyası yükle ve tam döngüyü tamamla',
      async () => {
        /**
         * **Validates: Requirements 1.2, 1.4, 2.2, 3.1**
         *
         * .ino dosyalarının "performans" kategorisinde de çalıştığını doğrular.
         */

        const initialContent = '// Performans testi\nvoid setup() {}\nvoid loop() {}';

        const { fileId, tempPath } = await simulateInoUpload(
          classId,
          'performans_test.ino',
          initialContent,
          'performans'
        );

        try {
          // Kategori doğrulama
          const dbRecord = await query<{ category: string }>(
            'SELECT category FROM files WHERE id = $1',
            [fileId]
          );
          expect(dbRecord.rows[0].category).toBe('performans');

          // İçerik okuma
          const previewResult = await getFileContent(fileId, teacherId);
          expect(previewResult.content).toBe(initialContent);

          // İçerik güncelleme
          const newContent = '// Güncellenmiş performans testi\nvoid setup() { Serial.begin(115200); }\nvoid loop() {}';
          await updateFileContent(fileId, teacherId, newContent);

          // Güncelleme doğrulama
          const finalPreview = await getFileContent(fileId, teacherId);
          expect(finalPreview.content).toBe(newContent);
        } finally {
          await cleanupFile(fileId, tempPath);
        }
      },
      30_000
    );

    it(
      'UTF-8 karakterler içeren .ino dosyası tam döngüyü başarıyla tamamlamalı',
      async () => {
        /**
         * **Validates: Requirements 2.5, 4.2**
         *
         * .ino dosyasının Türkçe ve özel karakterler içeren içeriğini
         * bozmadan sakladığını ve okuduğunu doğrular.
         */

        const initialContent = [
          '// Türkçe yorum satırı: Işık yanıp sönme örneği',
          '// Özel karakterler: ğüşıöç ĞÜŞIÖÇ',
          'void setup() {',
          '  // Başlangıç ayarları',
          '  pinMode(LED_BUILTIN, OUTPUT);',
          '}',
          '',
          'void loop() {',
          '  digitalWrite(LED_BUILTIN, HIGH); // Aç',
          '  delay(1000);',
          '  digitalWrite(LED_BUILTIN, LOW);  // Kapat',
          '  delay(1000);',
          '}',
        ].join('\n');

        const { fileId, tempPath } = await simulateInoUpload(
          classId,
          'turkish_blink.ino',
          initialContent,
          'proje'
        );

        try {
          const previewResult = await getFileContent(fileId, teacherId);
          expect(previewResult.content).toBe(initialContent);

          const updatedContent = initialContent + '\n// Güncellenmiş: ñ é ü ö ä â';
          await updateFileContent(fileId, teacherId, updatedContent);

          const finalPreview = await getFileContent(fileId, teacherId);
          expect(finalPreview.content).toBe(updatedContent);
        } finally {
          await cleanupFile(fileId, tempPath);
        }
      },
      30_000
    );

    it(
      'Boş içerikli .ino dosyası yükleme ve güncelleme döngüsü çalışmalı',
      async () => {
        /**
         * Edge case: boş içerikli dosya tüm adımlarda doğru işlenmeli.
         */

        const emptyContent = '';

        const { fileId, tempPath } = await simulateInoUpload(
          classId,
          'empty.ino',
          emptyContent,
          'proje'
        );

        try {
          const previewResult = await getFileContent(fileId, teacherId);
          expect(previewResult.content).toBe(emptyContent);
          expect(previewResult.sizeBytes).toBe(0);

          // Boş dosyaya içerik ekle
          const newContent = 'void setup() {}\nvoid loop() {}';
          const updateResult = await updateFileContent(fileId, teacherId, newContent);

          expect(updateResult.sizeBytes).toBe(Buffer.from(newContent, 'utf-8').length);

          const finalPreview = await getFileContent(fileId, teacherId);
          expect(finalPreview.content).toBe(newContent);
        } finally {
          await cleanupFile(fileId, tempPath);
        }
      },
      30_000
    );

    it(
      'textEditor.service desteklenmeyen uzantı için UNSUPPORTED_EXTENSION hatası fırlatmalı',
      async () => {
        /**
         * .ino dışı uzantılarda (örn. .pdf) textEditor servisinin
         * UNSUPPORTED_EXTENSION hatası fırlattığını doğrular.
         */

        // .pdf dosyası için geçici kayıt oluştur
        const tempPath = path.join(
          os.tmpdir(),
          `ino_integ_${Date.now()}_${Math.random().toString(36).slice(2)}.pdf`
        );
        fs.writeFileSync(tempPath, Buffer.from('PDF içeriği', 'utf-8'));

        const result = await query<{ id: string }>(
          `INSERT INTO files (class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [classId, 'test.pdf', tempPath, '.pdf', 'application/pdf', 11, 'proje']
        );
        const pdfFileId = result.rows[0].id;

        try {
          await expect(
            updateFileContent(pdfFileId, teacherId, 'yeni içerik')
          ).rejects.toMatchObject({ code: 'UNSUPPORTED_EXTENSION' });
        } finally {
          await cleanupFile(pdfFileId, tempPath);
        }
      },
      15_000
    );

    it(
      'Başka öğretmene ait .ino dosyasına erişim FORBIDDEN hatası döndürmeli',
      async () => {
        /**
         * Yetki kontrolü: farklı bir öğretmen başkasının dosyasını
         * okuyamaz veya düzenleyemez.
         */

        // Başka bir öğretmen oluştur
        const otherTeacherId = await query<{ id: string }>(
          `INSERT INTO teachers (username, full_name, password_hash)
           VALUES ($1, $2, $3)
           RETURNING id`,
          [
            `other_teacher_integ_${Date.now()}`,
            'Other Teacher',
            '$2b$10$testhashdoesnotmatter',
          ]
        ).then((r) => r.rows[0].id);

        const content = 'void setup() {}\nvoid loop() {}';
        const { fileId, tempPath } = await simulateInoUpload(
          classId,
          'private.ino',
          content,
          'proje'
        );

        try {
          // Okuma yetkisi kontrolü
          await expect(
            getFileContent(fileId, otherTeacherId)
          ).rejects.toMatchObject({ code: 'FORBIDDEN' });

          // Yazma yetkisi kontrolü
          await expect(
            updateFileContent(fileId, otherTeacherId, 'yeni içerik')
          ).rejects.toMatchObject({ code: 'FORBIDDEN' });
        } finally {
          await cleanupFile(fileId, tempPath);
          await query('DELETE FROM teachers WHERE id = $1', [otherTeacherId]).catch(() => {});
        }
      },
      15_000
    );

    it(
      'Var olmayan dosya ID için NOT_FOUND hatası döndürmeli',
      async () => {
        const nonExistentId = '00000000-0000-0000-0000-000000000000';

        await expect(
          getFileContent(nonExistentId, teacherId)
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });

        await expect(
          updateFileContent(nonExistentId, teacherId, 'içerik')
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      },
      15_000
    );
  });
});
