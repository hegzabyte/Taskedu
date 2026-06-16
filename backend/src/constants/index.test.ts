/**
 * Sabitler ve tipler için temel testler
 * Gereksinimler: 2.3, 2.4
 */
import { describe, it, expect } from 'vitest';
import {
  SUPPORTED_EXTENSIONS,
  CODE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
  MAX_CODE_PREVIEW_BYTES,
} from './index';

describe('SUPPORTED_EXTENSIONS', () => {
  it('metin/döküman uzantılarını içermeli', () => {
    expect(SUPPORTED_EXTENSIONS.has('.txt')).toBe(true);
    expect(SUPPORTED_EXTENSIONS.has('.pdf')).toBe(true);
  });

  it('görsel uzantılarını içermeli', () => {
    expect(SUPPORTED_EXTENSIONS.has('.jpg')).toBe(true);
    expect(SUPPORTED_EXTENSIONS.has('.jpeg')).toBe(true);
    expect(SUPPORTED_EXTENSIONS.has('.png')).toBe(true);
  });

  it('video uzantılarını içermeli', () => {
    expect(SUPPORTED_EXTENSIONS.has('.mp4')).toBe(true);
    expect(SUPPORTED_EXTENSIONS.has('.avi')).toBe(true);
    expect(SUPPORTED_EXTENSIONS.has('.mov')).toBe(true);
  });

  it('kod uzantılarını içermeli', () => {
    const codeExts = ['.js', '.ts', '.py', '.java', '.c', '.cpp', '.cs', '.html', '.css', '.json', '.xml'];
    for (const ext of codeExts) {
      expect(SUPPORTED_EXTENSIONS.has(ext)).toBe(true);
    }
  });

  it('desteklenmeyen uzantıları içermemeli', () => {
    expect(SUPPORTED_EXTENSIONS.has('.exe')).toBe(false);
    expect(SUPPORTED_EXTENSIONS.has('.zip')).toBe(false);
    expect(SUPPORTED_EXTENSIONS.has('.xlsx')).toBe(false);
  });

  it('docx ve mp3 uzantılarını içermeli', () => {
    expect(SUPPORTED_EXTENSIONS.has('.docx')).toBe(true);
    expect(SUPPORTED_EXTENSIONS.has('.mp3')).toBe(true);
  });

  it('gereksinim 2.3 — en az 18 uzantı desteklenmeli', () => {
    expect(SUPPORTED_EXTENSIONS.size).toBeGreaterThanOrEqual(18);
  });
});

describe('CODE_EXTENSIONS', () => {
  it('tüm kod uzantılarını içermeli', () => {
    const expected = ['.js', '.ts', '.py', '.java', '.c', '.cpp', '.cs', '.html', '.css', '.json', '.xml'];
    for (const ext of expected) {
      expect(CODE_EXTENSIONS.has(ext)).toBe(true);
    }
  });

  it('kod olmayan uzantıları içermemeli', () => {
    expect(CODE_EXTENSIONS.has('.mp4')).toBe(false);
    expect(CODE_EXTENSIONS.has('.pdf')).toBe(false);
    expect(CODE_EXTENSIONS.has('.jpg')).toBe(false);
  });

  it('CODE_EXTENSIONS, SUPPORTED_EXTENSIONS\'in alt kümesi olmalı', () => {
    for (const ext of CODE_EXTENSIONS) {
      expect(SUPPORTED_EXTENSIONS.has(ext)).toBe(true);
    }
  });
});

describe('VIDEO_EXTENSIONS', () => {
  it('.mp4, .avi, .mov içermeli', () => {
    expect(VIDEO_EXTENSIONS.has('.mp4')).toBe(true);
    expect(VIDEO_EXTENSIONS.has('.avi')).toBe(true);
    expect(VIDEO_EXTENSIONS.has('.mov')).toBe(true);
  });

  it('VIDEO_EXTENSIONS, SUPPORTED_EXTENSIONS\'in alt kümesi olmalı', () => {
    for (const ext of VIDEO_EXTENSIONS) {
      expect(SUPPORTED_EXTENSIONS.has(ext)).toBe(true);
    }
  });
});

describe('Boyut sabitleri', () => {
  it('MAX_FILE_SIZE_BYTES 500 MB olmalı — Gereksinim 2.4', () => {
    expect(MAX_FILE_SIZE_BYTES).toBe(500 * 1024 * 1024);
  });

  it('MAX_CODE_PREVIEW_BYTES 1 MB olmalı — Gereksinim 5.4', () => {
    expect(MAX_CODE_PREVIEW_BYTES).toBe(1 * 1024 * 1024);
  });
});
