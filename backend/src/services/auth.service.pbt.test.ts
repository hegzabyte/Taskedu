/**
 * auth.service.ts — Property-Based Testler
 * Feature: kullanici-kayit-sistemi
 *
 * Özellik 7:  Hatalı giriş kimlik bilgileri  → INVALID_CREDENTIALS / 401
 * Özellik 12: JWT doğrulama zorunluluğu       → TOKEN_INVALID veya TOKEN_MISSING / 401
 *
 * Validates: Requirements 3.2, 7.3, 7.4
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import request from 'supertest';
import app from '../index';

// ─── Property 7: DB mock ────────────────────────────────────────────────────
// DB modülünü mock'la; gerçek veritabanı bağlantısı gerektirmesin
vi.mock('../db', () => ({
  query: vi.fn(),
}));

import { query } from '../db';
import { login } from './auth.service';
import { ERROR_CODES } from '../constants';

const mockQuery = vi.mocked(query);

// ─────────────────────────────────────────────────────────────────────────────
// Özellik 7: Hatalı giriş kimlik bilgileri
// ─────────────────────────────────────────────────────────────────────────────

describe('Özellik 7: Hatalı giriş kimlik bilgileri', () => {
  // Feature: kullanici-kayit-sistemi, Property 7: Hatalı giriş kimlik bilgileri

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it(
    'herhangi bir (username, password) çifti için kullanıcı bulunamazsa INVALID_CREDENTIALS döner',
    async () => {
      // DB her zaman boş sonuç dönsün (kullanıcı yok)
      mockQuery.mockResolvedValue({ rows: [], rowCount: 0 } as any);

      /**
       * Validates: Gereksinim 3.2
       *
       * Herhangi bir kullanıcı adı / şifre çifti için, DB'de eşleşen kullanıcı
       * yoksa login() fonksiyonu INVALID_CREDENTIALS kodu ile hata fırlatmalı.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.tuple(
            fc.string({ minLength: 0, maxLength: 100 }),
            fc.string({ minLength: 0, maxLength: 100 }),
          ),
          async ([username, password]) => {
            // Her iterasyonda DB yine boş dönsün
            mockQuery.mockResolvedValue({ rows: [], rowCount: 0 } as any);

            try {
              await login(username, password);
              // login başarıyla dönmemeli — hata fırlatmalı
              return false;
            } catch (err) {
              const error = err as Error & { code?: string };
              return error.code === ERROR_CODES.INVALID_CREDENTIALS;
            }
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

});

// ─────────────────────────────────────────────────────────────────────────────
// Özellik 12: JWT doğrulama zorunluluğu
// ─────────────────────────────────────────────────────────────────────────────

describe('Özellik 12: JWT doğrulama zorunluluğu — korumalı endpoint', () => {
  // Feature: kullanici-kayit-sistemi, Property 12: JWT doğrulama zorunluluğu

  it(
    'rastgele token string ile korumalı endpoint 401 döner (TOKEN_INVALID veya TOKEN_MISSING)',
    async () => {
      /**
       * Validates: Gereksinimler 7.3, 7.4
       *
       * Herhangi bir geçersiz/rastgele token string'i Authorization header'ında
       * "Bearer <token>" formatında gönderildiğinde, korumalı endpoint 401
       * dönmeli ve hata kodu TOKEN_INVALID veya TOKEN_EXPIRED olmalı.
       */
      await fc.assert(
        fc.asyncProperty(
          // Gerçek JWT formatına benzemeyen rastgele string'ler
          fc.string({ minLength: 1, maxLength: 300 }).filter(
            s =>
              // Boşluk ve özel kontrol karakterleri içermesin (HTTP header uyumluluğu için)
              !/[\r\n\x00]/.test(s),
          ),
          async (randomToken) => {
            const res = await request(app)
              .get('/api/classes/00000000-0000-0000-0000-000000000001/folders')
              .set('Authorization', `Bearer ${randomToken}`);

            // 401 dönmeli
            if (res.status !== 401) return false;

            // Hata kodu TOKEN_INVALID veya TOKEN_EXPIRED olmalı
            const code: string = res.body?.code ?? '';
            return (
              code === ERROR_CODES.TOKEN_INVALID || code === ERROR_CODES.TOKEN_EXPIRED
            );
          },
        ),
        { numRuns: 100, verbose: false },
      );
    },
  );

  it(
    'Authorization header tamamen eksikse korumalı endpoint TOKEN_MISSING ile 401 döner',
    async () => {
      /**
       * Validates: Gereksinim 7.3
       *
       * Authorization header'ı hiç gönderilmediğinde TOKEN_MISSING / 401 dönmeli.
       * Bu deterministik bir test — fast-check ile wrapped olsa da tek sonuç mümkün.
       */
      await fc.assert(
        fc.asyncProperty(
          // classId olarak rastgele UUID benzeri string'ler de dahil klasik UUID
          fc.constant('00000000-0000-0000-0000-000000000001'),
          async (classId) => {
            const res = await request(app)
              .get(`/api/classes/${classId}/folders`);
              // Authorization header gönderilmiyor

            return res.status === 401 && res.body?.code === ERROR_CODES.TOKEN_MISSING;
          },
        ),
        { numRuns: 10, verbose: false },
      );
    },
  );

  it(
    '"Bearer " prefix\'i ile boş token gönderilirse 401 döner',
    async () => {
      /**
       * Validates: Gereksinim 7.3
       *
       * "Bearer " prefix'i olduğu halde token kısmı boşsa TOKEN_MISSING / 401 dönmeli.
       */
      await fc.assert(
        fc.asyncProperty(
          fc.constant('Bearer '),
          async (authHeader) => {
            const res = await request(app)
              .get('/api/classes/00000000-0000-0000-0000-000000000001/folders')
              .set('Authorization', authHeader);

            return (
              res.status === 401 &&
              (res.body?.code === ERROR_CODES.TOKEN_MISSING ||
                res.body?.code === ERROR_CODES.TOKEN_INVALID)
            );
          },
        ),
        { numRuns: 10, verbose: false },
      );
    },
  );
});
