// Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property 4: Office uzantıları → 'office' tipi
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { getFilePreviewType } from './filePreview';
import type { FileRecord } from '../types';

const OFFICE_EXTENSIONS = ['.docx', '.doc', '.xls', '.xlsx', '.ppt', '.pptx'];

// Non-office extensions used for negative check
const NON_OFFICE_EXTENSIONS = [
  '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp',
  '.mp3', '.wav', '.ogg', '.m4a',
  '.mp4', '.avi', '.mov',
  '.pdf',
  '.js', '.ts', '.py', '.java', '.c', '.cpp', '.cs', '.html', '.css', '.json', '.xml', '.ino',
  '.txt',
  '.zip', '.rar', '.7z', '.exe', '.bin',
];

function makeFileRecord(ext: string): FileRecord {
  return {
    id: 'test-id',
    classId: 'class-id',
    displayName: `testfile${ext}`,
    storagePath: `/uploads/testfile${ext}`,
    fileExtension: ext,
    mimeType: 'application/octet-stream',
    sizeBytes: 1024,
    category: 'proje',
    folderId: null,
    uploadedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

describe('Property 4: Office uzantıları → office tipi', () => {
  // **Validates: Requirements 2.2, 2.4**

  it('Property 4a: Her office uzantısı için getFilePreviewType "office" döndürür', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...OFFICE_EXTENSIONS),
        (ext) => {
          const file = makeFileRecord(ext);
          const result = getFilePreviewType(file);
          return result === 'office';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('Property 4b: Office uzantısı büyük/küçük harf varyasyonları da "office" döndürür', () => {
    // getFilePreviewType internally calls toLowerCase(), so uppercase variants should also map to 'office'
    fc.assert(
      fc.property(
        fc.constantFrom(...OFFICE_EXTENSIONS),
        fc.boolean(),
        (ext, upperCase) => {
          // Produce uppercase or mixed-case variants of the extension
          const variantExt = upperCase ? ext.toUpperCase() : ext.slice(0, 1) + ext.slice(1).toUpperCase();
          const file = makeFileRecord(variantExt);
          const result = getFilePreviewType(file);
          return result === 'office';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('Property 4c: Office olmayan uzantılar hiçbir zaman "office" döndürmez', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...NON_OFFICE_EXTENSIONS),
        (ext) => {
          const file = makeFileRecord(ext);
          const result = getFilePreviewType(file);
          return result !== 'office';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('Property 4d: Office uzantıları "download" döndürmez', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...OFFICE_EXTENSIONS),
        (ext) => {
          const file = makeFileRecord(ext);
          const result = getFilePreviewType(file);
          return result !== 'download';
        }
      ),
      { numRuns: 100 }
    );
  });
});
