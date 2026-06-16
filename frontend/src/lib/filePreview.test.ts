/**
 * openFileDownload birim testleri
 * Requirement 9: İndir butonu kayıt yeri seçici
 *
 * showSaveFilePicker var/yok/abort senaryolarını test eder.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { openFileDownload } from './filePreview';
import type { FileRecord } from '../types';

// localStorage mock
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, val: string) => { store[key] = val; },
    clear: () => { store = {}; },
  };
})();
Object.defineProperty(global, 'localStorage', { value: localStorageMock });

// fetch mock
global.fetch = vi.fn();

// URL mock
global.URL.createObjectURL = vi.fn().mockReturnValue('blob:fake-url');
global.URL.revokeObjectURL = vi.fn();

function makeFile(ext = '.pdf'): FileRecord {
  return {
    id: 'file-123',
    classId: 'class-1',
    displayName: 'OdevDosyasi',
    storagePath: 'uploads/test.pdf',
    fileExtension: ext,
    mimeType: 'application/pdf',
    sizeBytes: 2048,
    category: 'proje',
    folderId: null,
    uploadedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

describe('openFileDownload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.clear();
    localStorageMock.setItem('token', 'test-token');
    // DOM'dan showSaveFilePicker'ı sil (her test için temiz başlangıç)
    delete (window as any).showSaveFilePicker;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ── showSaveFilePicker destekleniyor ─────────────────────────────────────

  it('showSaveFilePicker varsa kullanıcıya kayıt yeri sorar ve dosyayı kaydeder', async () => {
    const mockWritable = {
      pipeTo: vi.fn().mockResolvedValue(undefined),
    };
    const mockHandle = {
      createWritable: vi.fn().mockResolvedValue(mockWritable),
    };
    const mockPicker = vi.fn().mockResolvedValue(mockHandle);
    (window as any).showSaveFilePicker = mockPicker;

    const mockBody = { pipeTo: vi.fn().mockResolvedValue(undefined) };
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      body: mockBody,
    } as any);

    const file = makeFile();
    await openFileDownload(file);

    expect(mockPicker).toHaveBeenCalledWith({ suggestedName: 'OdevDosyasi.pdf' });
    expect(mockHandle.createWritable).toHaveBeenCalled();
    expect(mockBody.pipeTo).toHaveBeenCalledWith(mockWritable);
  });

  it('showSaveFilePicker — kullanıcı iptal ederse (AbortError) indirme başlamaz', async () => {
    const abortError = new Error('User cancelled');
    abortError.name = 'AbortError';
    (window as any).showSaveFilePicker = vi.fn().mockRejectedValue(abortError);

    const file = makeFile();
    await openFileDownload(file);

    // fetch çağrılmamış olmalı (indirme başlamadı)
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('showSaveFilePicker başarısız olursa (AbortError değil) blob fallback kullanır', async () => {
    const otherError = new Error('Permission denied');
    otherError.name = 'NotAllowedError';
    (window as any).showSaveFilePicker = vi.fn().mockRejectedValue(otherError);

    const mockBlob = new Blob(['test'], { type: 'application/pdf' });
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      blob: vi.fn().mockResolvedValue(mockBlob),
    } as any);

    // anchor click mock
    const mockClick = vi.fn();
    const mockAnchor = { href: '', download: '', click: mockClick, style: {} };
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'a') return mockAnchor as any;
      return document.createElement(tag);
    });
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => mockAnchor as any);
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => mockAnchor as any);

    await openFileDownload(makeFile());

    expect(mockClick).toHaveBeenCalled();
    expect(mockAnchor.download).toBe('OdevDosyasi.pdf');
  });

  // ── showSaveFilePicker desteklenmiyor (fallback) ──────────────────────────

  it('showSaveFilePicker yoksa blob fallback kullanır', async () => {
    // showSaveFilePicker yok (beforeEach'te silindi)
    const mockBlob = new Blob(['test'], { type: 'application/pdf' });
    vi.mocked(global.fetch).mockResolvedValue({
      ok: true,
      blob: vi.fn().mockResolvedValue(mockBlob),
    } as any);

    const mockClick = vi.fn();
    const mockAnchor = { href: '', download: '', click: mockClick, style: {} };
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'a') return mockAnchor as any;
      return document.createElement(tag);
    });
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => mockAnchor as any);
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => mockAnchor as any);

    await openFileDownload(makeFile('.docx'));

    expect(mockClick).toHaveBeenCalled();
    expect(mockAnchor.download).toBe('OdevDosyasi.docx');
  });

  it('fetch başarısız olursa window.open fallback kullanır', async () => {
    vi.mocked(global.fetch).mockResolvedValue({ ok: false, status: 500 } as any);
    const mockOpen = vi.fn();
    vi.stubGlobal('open', mockOpen);

    await openFileDownload(makeFile());

    expect(mockOpen).toHaveBeenCalled();
  });

  it('suggestedName displayName + fileExtension formatında oluşturulur', async () => {
    const mockPicker = vi.fn().mockRejectedValue(Object.assign(new Error(), { name: 'AbortError' }));
    (window as any).showSaveFilePicker = mockPicker;

    const file = makeFile('.ino');
    file.displayName = 'ArduinoProjem';
    await openFileDownload(file);

    expect(mockPicker).toHaveBeenCalledWith({ suggestedName: 'ArduinoProjem.ino' });
  });
});
