/**
 * Frontend sabitler için temel testler
 */
import { describe, it, expect } from 'vitest';
import {
  SUPPORTED_EXTENSIONS,
  CODE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
  MAX_CODE_PREVIEW_BYTES,
  FILE_CATEGORIES,
} from './index';

describe('Frontend SUPPORTED_EXTENSIONS', () => {
  it('gerekli uzantıları içermeli', () => {
    expect(SUPPORTED_EXTENSIONS.has('.txt')).toBe(true);
    expect(SUPPORTED_EXTENSIONS.has('.pdf')).toBe(true);
    expect(SUPPORTED_EXTENSIONS.has('.mp4')).toBe(true);
    expect(SUPPORTED_EXTENSIONS.has('.js')).toBe(true);
  });
});

describe('Frontend CODE_EXTENSIONS', () => {
  it('kod uzantılarını içermeli ve SUPPORTED_EXTENSIONS alt kümesi olmalı', () => {
    for (const ext of CODE_EXTENSIONS) {
      expect(SUPPORTED_EXTENSIONS.has(ext)).toBe(true);
    }
  });
});

describe('Frontend VIDEO_EXTENSIONS', () => {
  it('video uzantılarını içermeli', () => {
    expect(VIDEO_EXTENSIONS.has('.mp4')).toBe(true);
    expect(VIDEO_EXTENSIONS.has('.avi')).toBe(true);
    expect(VIDEO_EXTENSIONS.has('.mov')).toBe(true);
  });
});

describe('Frontend boyut sabitleri', () => {
  it('MAX_FILE_SIZE_BYTES 500 MB olmalı', () => {
    expect(MAX_FILE_SIZE_BYTES).toBe(500 * 1024 * 1024);
  });

  it('MAX_CODE_PREVIEW_BYTES 1 MB olmalı', () => {
    expect(MAX_CODE_PREVIEW_BYTES).toBe(1 * 1024 * 1024);
  });
});

describe('FILE_CATEGORIES', () => {
  it('performans ve proje kategorilerini içermeli', () => {
    const values = FILE_CATEGORIES.map((c) => c.value);
    expect(values).toContain('performans');
    expect(values).toContain('proje');
  });
});
