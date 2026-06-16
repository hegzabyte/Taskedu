/**
 * filePreview.service.ts property-based tests
 * Feature: arduino-ino-desteği
 *
 * Uses a real test database (same DB as migrations tests).
 * Requires DB to be running and migrations to have been applied.
 */

import dotenv from 'dotenv';
import path from 'path';

// Load .env before any DB connections are made
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import fs from 'fs';
import os from 'os';
import { describe, it, beforeAll, afterAll } from 'vitest';
import fc from 'fast-check';
import { query, runMigrations, closePool } from '../db';
import { getFileContent } from './filePreview.service';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function createTestTeacher(): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO teachers (username, full_name, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [
      `testteacher_fp_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      'Test Teacher FilePreview',
      '$2b$10$testhashdoesnotmatterforfilepreviewtest',
    ]
  );
  return result.rows[0].id;
}

async function createTestClass(teacherId: string): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO classes (teacher_id, name)
     VALUES ($1, $2)
     RETURNING id`,
    [teacherId, `Test Class FP ${Date.now()}`]
  );
  return result.rows[0].id;
}

async function deleteTestTeacher(teacherId: string): Promise<void> {
  await query('DELETE FROM teachers WHERE id = $1', [teacherId]);
}

/**
 * Creates a temporary .ino file on disk with the given content,
 * inserts a corresponding files DB record, and returns the file id
 * and the temp file path for cleanup.
 */
async function createTempInoRecord(
  classId: string,
  content: string
): Promise<{ fileId: string; tempPath: string }> {
  const tempPath = path.join(os.tmpdir(), `test_${Date.now()}_${Math.random().toString(36).slice(2)}.ino`);
  const contentBuffer = Buffer.from(content, 'utf-8');

  // Write content to disk
  fs.writeFileSync(tempPath, contentBuffer);

  const sizeBytes = contentBuffer.length;
  const result = await query<{ id: string }>(
    `INSERT INTO files (class_id, display_name, storage_path, file_extension, mime_type, size_bytes, category)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [classId, 'test.ino', tempPath, '.ino', 'text/x-arduino', sizeBytes, 'proje']
  );

  return { fileId: result.rows[0].id, tempPath };
}

async function cleanupFileRecord(fileId: string, tempPath: string): Promise<void> {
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

describe('FilePreview Service – Property-Based Tests', () => {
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
  // Feature: arduino-ino-desteği, Property 5: UTF-8 Kodlama Round Trip
  // Validates: Requirements 2.5, 4.2
  // -------------------------------------------------------------------------
  describe('Property 5: UTF-8 Kodlama Round Trip', () => {
    it(
      'should preserve UTF-8 content exactly when writing to disk and reading back via filePreview service for any .ino file content',
      async () => {
        /**
         * **Validates: Requirements 2.5, 4.2**
         *
         * For any .ino file content containing UTF-8 characters (including
         * non-ASCII characters), writing the content to disk and reading it
         * back via the File_Preview_Service SHALL preserve the exact content
         * without data loss or encoding corruption.
         */

        // Use unicodeString to generate content with all kinds of UTF-8 characters,
        // including non-ASCII (Turkish, Arabic, CJK, emoji, etc.).
        // We keep content under 1 MB to avoid triggering PREVIEW_TOO_LARGE.
        const contentArb = fc.unicodeString({ minLength: 1, maxLength: 5000 });

        const createdRecords: Array<{ fileId: string; tempPath: string }> = [];

        try {
          await fc.assert(
            fc.asyncProperty(contentArb, async (content) => {
              const record = await createTempInoRecord(classId, content);
              createdRecords.push(record);

              let result;
              try {
                result = await getFileContent(record.fileId, teacherId);
              } finally {
                // Clean up immediately after each iteration
                await cleanupFileRecord(record.fileId, record.tempPath);
                createdRecords.pop();
              }

              // Property: content read back must be byte-for-byte identical
              if (result.content !== content) {
                throw new Error(
                  `UTF-8 round trip failed: expected length ${content.length}, got ${result.content.length}.\n` +
                  `First differing character at index ${[...content].findIndex((c, i) => c !== [...result.content][i])}`
                );
              }

              // Also verify metadata
              if (result.fileExtension !== '.ino') {
                throw new Error(`Expected fileExtension '.ino', got '${result.fileExtension}'`);
              }
              if (result.mimeType !== 'text/x-arduino') {
                throw new Error(`Expected mimeType 'text/x-arduino', got '${result.mimeType}'`);
              }
            }),
            { numRuns: 100 }
          );
        } finally {
          // Cleanup any records that weren't cleaned up due to unexpected errors
          for (const record of createdRecords) {
            await cleanupFileRecord(record.fileId, record.tempPath);
          }
        }
      },
      120_000
    );
  });
});
