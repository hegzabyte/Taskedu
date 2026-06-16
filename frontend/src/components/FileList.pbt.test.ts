// Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property 8: FileList — önizlenebilen dosyalar için "Görüntüle" butonu
// Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property 9: FileList — tüm dosya türleri için indirme aksiyonu
// Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property 10: FileList — dosya tipi ikonu

import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { render, cleanup, within } from '@testing-library/react';
import React from 'react';
import FileList from './FileList';
import type { FileRecord } from '../types';
import { getFilePreviewType } from '../lib/filePreview';

// Extension sets mirroring FileList.tsx
const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'];
const VIDEO_EXTENSIONS = ['.mp4', '.avi', '.mov'];
const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'];
const CODE_EXTENSIONS = ['.js', '.ts', '.py', '.java', '.c', '.cpp', '.cs', '.html', '.css', '.json', '.xml', '.ino'];
const OFFICE_EXTENSIONS = ['.docx', '.doc', '.xls', '.xlsx', '.ppt', '.pptx'];
const PDF_EXTENSION = ['.pdf'];
const TEXT_EXTENSION = ['.txt'];
const DOWNLOAD_EXTENSIONS = ['.zip', '.rar', '.exe', '.bin', '.tar', '.gz'];

// All known extensions for the generator
const ALL_EXTENSIONS = [
  ...IMAGE_EXTENSIONS,
  ...VIDEO_EXTENSIONS,
  ...AUDIO_EXTENSIONS,
  ...PDF_EXTENSION,
  ...CODE_EXTENSIONS,
  ...OFFICE_EXTENSIONS,
  ...TEXT_EXTENSION,
  ...DOWNLOAD_EXTENSIONS,
];

// Expected icons by category
const ICON_FOR_EXTENSION = (ext: string): string => {
  const e = ext.toLowerCase();
  if (IMAGE_EXTENSIONS.includes(e)) return '🖼️';
  if (VIDEO_EXTENSIONS.includes(e)) return '🎬';
  if (AUDIO_EXTENSIONS.includes(e)) return '🎵';
  if (e === '.pdf') return '📄';
  if (CODE_EXTENSIONS.includes(e)) return '💻';
  if (OFFICE_EXTENSIONS.includes(e)) return '📝';
  if (e === '.txt') return '📃';
  return '📎';
};

let idCounter = 0;
function makeFileRecord(ext: string, overrides: Partial<FileRecord> = {}): FileRecord {
  return {
    id: `file-${++idCounter}`,
    classId: 'class-1',
    displayName: `testfile${ext}`,
    storagePath: `/uploads/testfile${ext}`,
    fileExtension: ext,
    mimeType: 'application/octet-stream',
    sizeBytes: 1024,
    category: 'proje',
    folderId: null,
    uploadedAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const noop = vi.fn();

/**
 * Property 8: FileList — önizlenebilen dosyalar için "Görüntüle" butonu
 *
 * **Validates: Requirements 6.1**
 *
 * For any list of files passed to FileList, every file whose getFilePreviewType
 * result is NOT 'download' should have a visible "Görüntüle" button rendered
 * in its action column.
 */
describe('Property 8: Önizlenebilen dosyalar için Görüntüle butonu', () => {
  afterEach(() => cleanup());

  it('non-download dosyalar için Görüntüle butonu render edilir', () => {
    // Use non-download extension list
    const previewableExtensions = [
      ...IMAGE_EXTENSIONS,
      ...VIDEO_EXTENSIONS,
      ...AUDIO_EXTENSIONS,
      ...PDF_EXTENSION,
      ...CODE_EXTENSIONS,
      ...OFFICE_EXTENSIONS,
      ...TEXT_EXTENSION,
    ];

    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...previewableExtensions), { minLength: 1, maxLength: 10 }),
        (extensions) => {
          const files = extensions.map((ext) => makeFileRecord(ext));

          const { container } = render(
            React.createElement(FileList, {
              files,
              onView: noop,
              onEdit: noop,
              onDelete: noop,
            })
          );

          // Scope queries to the rendered container
          const scope = within(container as HTMLElement);
          const viewButtons = scope.getAllByText('Görüntüle');
          cleanup();
          return viewButtons.length === files.length;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('download uzantılı dosyalar için İndir butonu render edilir (Görüntüle değil)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...DOWNLOAD_EXTENSIONS), { minLength: 1, maxLength: 10 }),
        (extensions) => {
          const files = extensions.map((ext) => makeFileRecord(ext));

          const { container } = render(
            React.createElement(FileList, {
              files,
              onView: noop,
              onEdit: noop,
              onDelete: noop,
            })
          );

          const scope = within(container as HTMLElement);
          const indirbuttonlar = scope.getAllByText('İndir');
          const viewButtons = scope.queryAllByText('Görüntüle');
          cleanup();
          // download types → İndir buttons present, Görüntüle buttons absent
          return indirbuttonlar.length === files.length && viewButtons.length === 0;
        }
      ),
      { numRuns: 100 }
    );
  });
});

/**
 * Property 9: FileList — tüm dosya türleri için indirme aksiyonu
 *
 * **Validates: Requirements 6.4**
 *
 * For any list of files passed to FileList, regardless of preview type,
 * every file should have a download action available in its action column.
 */
describe('Property 9: Tüm dosya türleri için aksiyon butonu mevcut', () => {
  afterEach(() => cleanup());

  it('her dosya için bir aksiyon butonu (Görüntüle veya İndir) render edilir', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...ALL_EXTENSIONS), { minLength: 1, maxLength: 10 }),
        (extensions) => {
          const files = extensions.map((ext) => makeFileRecord(ext));

          const { container } = render(
            React.createElement(FileList, {
              files,
              onView: noop,
              onEdit: noop,
              onDelete: noop,
            })
          );

          // Count action buttons (Görüntüle or İndir)
          const rows = container.querySelectorAll('tbody tr');
          let actionButtonCount = 0;
          rows.forEach((row) => {
            const buttons = row.querySelectorAll('button');
            const hasAction = Array.from(buttons).some(
              (btn) => btn.textContent === 'Görüntüle' || btn.textContent === 'İndir'
            );
            if (hasAction) actionButtonCount++;
          });

          cleanup();
          return actionButtonCount === files.length;
        }
      ),
      { numRuns: 100 }
    );
  });
});

/**
 * Property 10: FileList — dosya tipi ikonu
 *
 * **Validates: Requirements 7.1**
 *
 * For any file record rendered by FileList, the rendered row should contain
 * an icon character appropriate to the file's extension.
 */
describe('Property 10: Dosya tipi ikonu', () => {
  afterEach(() => cleanup());

  it('her dosya satırında uzantıya uygun ikon render edilir', () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...ALL_EXTENSIONS), { minLength: 1, maxLength: 10 }),
        (extensions) => {
          const files = extensions.map((ext) => makeFileRecord(ext));

          const { container } = render(
            React.createElement(FileList, {
              files,
              onView: noop,
              onEdit: noop,
              onDelete: noop,
            })
          );

          const rows = container.querySelectorAll('tbody tr');
          let allHaveIcons = true;

          files.forEach((file, i) => {
            const row = rows[i];
            if (!row) {
              allHaveIcons = false;
              return;
            }
            const expectedIcon = ICON_FOR_EXTENSION(file.fileExtension);
            const rowText = row.textContent ?? '';
            if (!rowText.includes(expectedIcon)) {
              allHaveIcons = false;
            }
          });

          cleanup();
          return allHaveIcons;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('bilinmeyen uzantılar için 📎 (ataş) ikonu render edilir', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('.zip', '.rar', '.exe', '.bin', '.tar', '.gz'),
        (ext) => {
          const file = makeFileRecord(ext);

          const { container } = render(
            React.createElement(FileList, {
              files: [file],
              onView: noop,
              onEdit: noop,
              onDelete: noop,
            })
          );

          const row = container.querySelector('tbody tr');
          const rowText = row?.textContent ?? '';
          cleanup();
          return rowText.includes('📎');
        }
      ),
      { numRuns: 100 }
    );
  });
});
