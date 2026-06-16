/**
 * auth.service.ts birim testleri
 * Gereksinimler: 8.1, 8.2, 8.3, 8.4
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcrypt';

// DB modülünü mock'la — gerçek DB bağlantısı gerektirmez
vi.mock('../db', () => ({
  query: vi.fn(),
}));

import { query } from '../db';
import {
  verifyPassword,
  generateToken,
  verifyToken,
  login,
  findTeacherByUsername,
} from './auth.service';
import { ERROR_CODES } from '../constants';

const mockQuery = vi.mocked(query);

describe('verifyPassword', () => {
  it('doğru şifre için true döner', async () => {
    const hash = await bcrypt.hash('parola123', 10);
    const result = await verifyPassword('parola123', hash);
    expect(result).toBe(true);
  });

  it('yanlış şifre için false döner', async () => {
    const hash = await bcrypt.hash('parola123', 10);
    const result = await verifyPassword('yanlis', hash);
    expect(result).toBe(false);
  });
});

describe('generateToken ve verifyToken', () => {
  it('üretilen token doğrulanabilir ve teacherId içerir', () => {
    const teacher = { id: 'teacher-uuid-123', username: 'ogretmen1' };
    const token = generateToken(teacher);
    const payload = verifyToken(token);
    expect(payload.teacherId).toBe('teacher-uuid-123');
    expect(payload.username).toBe('ogretmen1');
  });

  it('geçersiz token TOKEN_INVALID kodu ile hata fırlatır', () => {
    expect(() => verifyToken('gecersiz.token.degeri')).toThrow(
      expect.objectContaining({ code: ERROR_CODES.TOKEN_INVALID })
    );
  });

  it('süresi dolmuş token TOKEN_EXPIRED kodu ile hata fırlatır', async () => {
    // Geçmişte süresi dolmuş token üretmek için jsonwebtoken kullan
    const jwt = await import('jsonwebtoken');
    const expiredToken = jwt.sign(
      { teacherId: 'abc', username: 'ogretmen' },
      process.env.JWT_SECRET || 'dev-secret-change-in-production',
      { expiresIn: -1 } // hemen süresi dolmuş
    );
    expect(() => verifyToken(expiredToken)).toThrow(
      expect.objectContaining({ code: ERROR_CODES.TOKEN_EXPIRED })
    );
  });
});

describe('findTeacherByUsername', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('kullanıcı bulunursa döner', async () => {
    const fakeRow = {
      id: 'uuid-1',
      username: 'ogretmen1',
      full_name: 'Öğretmen Bir',
      password_hash: 'hash',
      created_at: new Date(),
    };
    mockQuery.mockResolvedValueOnce({ rows: [fakeRow], rowCount: 1 } as any);

    const result = await findTeacherByUsername('ogretmen1');
    expect(result).toEqual(fakeRow);
  });

  it('kullanıcı bulunamazsa null döner', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
    const result = await findTeacherByUsername('yok');
    expect(result).toBeNull();
  });
});

describe('login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('geçerli kimlik bilgileriyle token ve teacher döner', async () => {
    const passwordHash = await bcrypt.hash('sifre123', 10);
    const fakeRow = {
      id: 'uuid-1',
      username: 'ogretmen1',
      full_name: 'Öğretmen Bir',
      password_hash: passwordHash,
      created_at: new Date(),
    };
    mockQuery.mockResolvedValueOnce({ rows: [fakeRow], rowCount: 1 } as any);

    const result = await login('ogretmen1', 'sifre123');
    expect(result.token).toBeTruthy();
    expect(result.teacher.username).toBe('ogretmen1');
    expect(result.teacher.fullName).toBe('Öğretmen Bir');
  });

  it('kullanıcı bulunamazsa INVALID_CREDENTIALS fırlatır', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

    await expect(login('yok', 'sifre')).rejects.toMatchObject({
      code: ERROR_CODES.INVALID_CREDENTIALS,
    });
  });

  it('yanlış şifre ile INVALID_CREDENTIALS fırlatır', async () => {
    const passwordHash = await bcrypt.hash('dogru', 10);
    const fakeRow = {
      id: 'uuid-1',
      username: 'ogretmen1',
      full_name: 'Öğretmen Bir',
      password_hash: passwordHash,
      created_at: new Date(),
    };
    mockQuery.mockResolvedValueOnce({ rows: [fakeRow], rowCount: 1 } as any);

    await expect(login('ogretmen1', 'yanlis')).rejects.toMatchObject({
      code: ERROR_CODES.INVALID_CREDENTIALS,
    });
  });
});
