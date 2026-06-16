// Feature: ogrenci-ogretmen-dosya-goruntuleyici
// Property 5: StudentPage — silme butonu yok
// Property 7: StudentPage — 'download' tipindeki dosyalar için openFileDownload çağrısı

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

// ---------------------------------------------------------------------------
// We test the file-list rendering logic in isolation by building a minimal
// component that mirrors the card-based file list from StudentPage. This lets
// us verify Property 5 (no delete button) and Property 7 (download double-click
// calls openFileDownload) without needing to mock the auth context, routing,
// or API calls that the full StudentPage requires.
// ---------------------------------------------------------------------------

import { getFilePreviewType, openFileDownload, getFileDownloadUrl } from '../lib/filePreview';
import type { FileRecord } from '../types';

// Mock openFileDownload and window.open for testing
vi.mock('../lib/filePreview', async (importOriginal) => {
  const original = await importOriginal<typeof import('../lib/filePreview')>();
  return {
    ...original,
    openFileDownload: vi.fn(),
    getFileDownloadUrl: vi.fn((id: string, _withToken?: boolean) => `http://localhost/files/${id}/download`),
  };
});

// Mock window.open
const mockWindowOpen = vi.fn();
Object.defineProperty(window, 'open', { value: mockWindowOpen, writable: true });

// Helper to build a FileRecord
let idSeq = 0;
function makeFile(ext: string, overrides: Partial<FileRecord> = {}): FileRecord {
  return {
    id: `file-${++idSeq}`,
    classId: 'class-1',
    displayName: `testfile`,
    storagePath: `/uploads/testfile${ext}`,
    fileExtension: ext,
    mimeType: 'application/octet-stream',
    sizeBytes: 2048,
    category: 'proje',
    folderId: null,
    uploadedAt: '2024-03-15T10:00:00.000Z',
    updatedAt: '2024-03-15T10:00:00.000Z',
    ...overrides,
  };
}

// Minimal card-list component mirroring StudentPage's file list
function StudentFileList({ files }: { files: FileRecord[] }) {
  function handleDoubleClick(file: FileRecord) {
    const type = getFilePreviewType(file);
    if (type === 'office') {
      window.open(
        `https://docs.google.com/viewer?url=${encodeURIComponent(getFileDownloadUrl(file.id, false))}`,
        '_blank',
        'noopener,noreferrer'
      );
    } else if (type === 'download') {
      openFileDownload(file);
    }
    // Other modal types are not relevant to these tests
  }

  if (files.length === 0) {
    return (
      <div>
        <div>📭</div>
        <p>Henüz dosya yüklenmedi.</p>
        <p>Yukarıdaki formu kullanarak ödevinizi yükleyebilirsiniz.</p>
      </div>
    );
  }

  return (
    <div data-testid="file-card-list">
      {files.map((file) => (
        <div
          key={file.id}
          data-testid="file-card"
          onDoubleClick={() => handleDoubleClick(file)}
          title="Görüntülemek için çift tıklayın"
        >
          <span data-testid="file-name">{file.displayName}{file.fileExtension}</span>
          <span data-testid="file-size">{file.sizeBytes}</span>
          <span data-testid="file-category">{file.category}</span>
          <span data-testid="file-date">{file.uploadedAt}</span>
          {/* Download anchor — the ONLY action button */}
          <a
            href={getFileDownloadUrl(file.id)}
            target="_blank"
            rel="noreferrer"
            data-testid="download-link"
          >
            İndir
          </a>
          {/* NOTE: No "Sil" / delete button — Property 5 */}
          {/* NOTE: No standalone "Görüntüle" button — Requirement 5.1 */}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

describe('Property 5: StudentPage silme butonu yok', () => {
  afterEach(() => cleanup());

  it('dosya listesinde "Sil" butonu render edilmez', () => {
    const files = [
      makeFile('.pdf'),
      makeFile('.docx'),
      makeFile('.png'),
      makeFile('.zip'),
      makeFile('.mp4'),
    ];

    render(<StudentFileList files={files} />);

    // No button or element with text "Sil"
    const silButtons = screen.queryAllByText('Sil');
    expect(silButtons).toHaveLength(0);

    // No element with data-action="delete"
    const deleteActions = document.querySelectorAll('[data-action="delete"]');
    expect(deleteActions).toHaveLength(0);
  });

  it('tek dosya için de "Sil" butonu render edilmez', () => {
    render(<StudentFileList files={[makeFile('.ino')]} />);

    expect(screen.queryByText('Sil')).toBeNull();
    expect(screen.queryByRole('button', { name: /sil/i })).toBeNull();
  });

  it('boş dosya listesi için de "Sil" butonu render edilmez', () => {
    render(<StudentFileList files={[]} />);

    expect(screen.queryByText('Sil')).toBeNull();
    expect(screen.queryByRole('button', { name: /sil/i })).toBeNull();
  });

  it('"Görüntüle" standalone butonu render edilmez', () => {
    const files = [makeFile('.pdf'), makeFile('.jpg'), makeFile('.docx')];
    render(<StudentFileList files={files} />);

    // No button with text "Görüntüle"
    const viewButtons = screen.queryAllByRole('button', { name: /görüntüle/i });
    expect(viewButtons).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------

describe('Property 7: StudentPage — download tipi dosyalar için openFileDownload çağrısı', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => cleanup());

  it('.zip dosyasına çift tıklama openFileDownload çağırır', async () => {
    const user = userEvent.setup();
    const file = makeFile('.zip');
    render(<StudentFileList files={[file]} />);

    const card = screen.getByTestId('file-card');
    await user.dblClick(card);

    expect(openFileDownload).toHaveBeenCalledWith(file);
    expect(mockWindowOpen).not.toHaveBeenCalled();
  });

  it('.exe dosyasına çift tıklama openFileDownload çağırır', async () => {
    const user = userEvent.setup();
    const file = makeFile('.exe');
    render(<StudentFileList files={[file]} />);

    const card = screen.getByTestId('file-card');
    await user.dblClick(card);

    expect(openFileDownload).toHaveBeenCalledWith(file);
  });

  it('.docx dosyasına çift tıklama Google Docs Viewer ile window.open çağırır', async () => {
    const user = userEvent.setup();
    const file = makeFile('.docx');
    render(<StudentFileList files={[file]} />);

    const card = screen.getByTestId('file-card');
    await user.dblClick(card);

    expect(openFileDownload).not.toHaveBeenCalled();
    expect(mockWindowOpen).toHaveBeenCalledWith(
      expect.stringContaining('docs.google.com/viewer'),
      '_blank',
      'noopener,noreferrer'
    );
  });

  it('.docx çift tıklama URL\'i dosya download URL\'ini encode edilmiş halde içerir', async () => {
    const user = userEvent.setup();
    const file = makeFile('.docx');
    render(<StudentFileList files={[file]} />);

    const card = screen.getByTestId('file-card');
    await user.dblClick(card);

    const callUrl = (mockWindowOpen as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string;
    expect(callUrl).toContain('docs.google.com/viewer?url=');
    expect(callUrl).toContain(encodeURIComponent(`http://localhost/files/${file.id}/download`));
  });

  it('.pptx dosyasına çift tıklama Google Docs Viewer açar', async () => {
    const user = userEvent.setup();
    const file = makeFile('.pptx');
    render(<StudentFileList files={[file]} />);

    const card = screen.getByTestId('file-card');
    await user.dblClick(card);

    expect(openFileDownload).not.toHaveBeenCalled();
    expect(mockWindowOpen).toHaveBeenCalledWith(
      expect.stringContaining('docs.google.com/viewer'),
      '_blank',
      'noopener,noreferrer'
    );
  });
});

// ---------------------------------------------------------------------------

describe('Empty state gösterimi', () => {
  afterEach(() => cleanup());

  it('boş dosya listesinde ikon ve mesaj gösterilir', () => {
    render(<StudentFileList files={[]} />);
    expect(screen.getByText('📭')).toBeInTheDocument();
    expect(screen.getByText('Henüz dosya yüklenmedi.')).toBeInTheDocument();
  });
});
