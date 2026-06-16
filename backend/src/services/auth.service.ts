/**
 * Kimlik Doğrulama Servisi
 * bcrypt ile şifre doğrulama, JWT üretme/doğrulama, kullanıcı arama
 */

import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { query } from '../db';
import { Teacher, User, UserRole, JwtPayload, AuthResult } from '../types';
import { ERROR_CODES, JWT_EXPIRES_IN, BCRYPT_SALT_ROUNDS } from '../constants';
import { buildUsernameFromName, normalizeLoginIdentifier, parseNameParts } from '../utils/username.util';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

// Geriye dönük uyumluluk için eski Teacher satır tipi (teachers tablosu)
interface TeacherRow {
  id: string;
  username: string;
  full_name: string;
  password_hash: string;
  created_at: Date;
}

// Yeni users tablosu satır tipi
export interface UserRow {
  id: string;
  username: string;
  full_name: string;
  password_hash: string;
  role: UserRole;
  created_at: Date;
}

/**
 * Kullanıcıyı users tablosundan username ile bulur (password_hash dahil)
 * Requirement 7.5: lowercase normalizasyon uygulanır
 */
export async function findUserByUsername(username: string): Promise<UserRow | null> {
  const result = await query<UserRow>(
    'SELECT id, username, full_name, password_hash, role, created_at FROM users WHERE username = $1',
    [normalizeLoginIdentifier(username)]
  );
  return result.rows[0] ?? null;
}

/**
 * Giriş alanı: kullanıcı adı (yusuf.durgun) veya ad soyad (Yusuf Durgun)
 */
export async function findUserForLogin(identifier: string): Promise<UserRow | null> {
  const trimmed = identifier.trim();
  if (!trimmed) return null;

  const byUsername = await findUserByUsername(trimmed);
  if (byUsername) return byUsername;

  const byFullName = await query<UserRow>(
    `SELECT id, username, full_name, password_hash, role, created_at
     FROM users WHERE LOWER(TRIM(full_name)) = LOWER($1)`,
    [trimmed]
  );
  if (byFullName.rows[0]) return byFullName.rows[0];

  const nameParts = parseNameParts(trimmed);
  if (nameParts) {
    const generated = buildUsernameFromName(nameParts.first, nameParts.last);
    const byGenerated = await findUserByUsername(generated);
    if (byGenerated) return byGenerated;

    const byPrefix = await query<UserRow>(
      `SELECT id, username, full_name, password_hash, role, created_at
       FROM users WHERE username = $1 OR username LIKE $2
       ORDER BY username
       LIMIT 2`,
      [generated, `${generated}%`]
    );
    if (byPrefix.rows.length === 1) return byPrefix.rows[0];
  }

  return null;
}

/**
 * Kullanıcıyı teachers tablosundan username ile bulur (password_hash dahil)
 * Geriye dönük uyumluluk için korunur
 */
export async function findTeacherByUsername(username: string): Promise<TeacherRow | null> {
  const result = await query<TeacherRow>(
    'SELECT id, username, full_name, password_hash, created_at FROM teachers WHERE username = $1',
    [username]
  );
  return result.rows[0] ?? null;
}

/**
 * Kullanıcıyı teachers tablosundan id ile bulur (password_hash hariç)
 * Geriye dönük uyumluluk için korunur
 */
export async function findTeacherById(id: string): Promise<Teacher | null> {
  const result = await query<Omit<TeacherRow, 'password_hash'>>(
    'SELECT id, username, full_name, created_at FROM teachers WHERE id = $1',
    [id]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    createdAt: row.created_at,
  };
}

/**
 * Girilen düz metin şifresini hash ile karşılaştırır
 */
export async function verifyPassword(plainPassword: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainPassword, hash);
}

/**
 * Şifreyi bcrypt ile hash'ler
 * Requirement 7.1: min. 10 salt round
 */
export async function hashPassword(password: string): Promise<string> {
  const saltRounds = Math.max(BCRYPT_SALT_ROUNDS, 10);
  return bcrypt.hash(password, saltRounds);
}

/**
 * JWT üretir — iki aşırı yükleme:
 *   1. Öğretmen için (geriye dönük uyumluluk): generateToken(teacher)
 *   2. Kullanıcı için (yeni format): generateToken({ userId, role, username })
 */
export function generateToken(
  subject:
    | { id: string; username: string }
    | { userId: string; role: UserRole; username: string }
): string {
  let payload: Omit<JwtPayload, 'iat' | 'exp'>;

  if ('userId' in subject) {
    // Yeni format: { userId, role, username }
    payload = {
      userId: subject.userId,
      username: subject.username,
      role: subject.role,
      teacherId: subject.userId, // geriye dönük uyumluluk
    };
  } else {
    // Eski format: { id, username } — öğretmen
    payload = {
      teacherId: subject.id,
      userId: subject.id, // yeni alan da doldur
      username: subject.username,
      role: 'teacher' as UserRole, // varsayılan olarak teacher
    };
  }

  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN } as jwt.SignOptions);
}

/**
 * JWT'yi doğrular ve payload döner
 * Hata türüne göre uygun ERROR_CODE ile fırlatır
 */
export function verifyToken(token: string): JwtPayload {
  try {
    return jwt.verify(token, JWT_SECRET) as JwtPayload;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      const error = new Error('Token süresi dolmuş') as Error & { code: string };
      error.code = ERROR_CODES.TOKEN_EXPIRED;
      throw error;
    }
    const error = new Error('Token geçersiz') as Error & { code: string };
    error.code = ERROR_CODES.TOKEN_INVALID;
    throw error;
  }
}

/**
 * Kullanıcı adı ve şifre doğrulayarak giriş yapar
 * users tablosunu sorgular, AuthResult döner
 * Geriye dönük uyumluluk: yanıtta teacher alanı da bulunur
 * Requirement 3.1, 3.2, 7.5
 */
export async function login(
  username: string,
  password: string
): Promise<{ token: string; teacher: Teacher; user: User }> {
  const row = await findUserForLogin(username);
  if (!row) {
    const error = new Error('Kullanıcı adı veya şifre hatalı') as Error & { code: string };
    error.code = ERROR_CODES.INVALID_CREDENTIALS;
    throw error;
  }

  const passwordValid = await verifyPassword(password, row.password_hash);
  if (!passwordValid) {
    const error = new Error('Kullanıcı adı veya şifre hatalı') as Error & { code: string };
    error.code = ERROR_CODES.INVALID_CREDENTIALS;
    throw error;
  }

  const user: User = {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    createdAt: row.created_at,
  };

  // Geriye dönük uyumluluk için teacher nesnesi
  const teacher: Teacher = {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    createdAt: row.created_at,
  };

  const token = generateToken({
    userId: row.id,
    role: row.role,
    username: row.username,
  });

  return { token, teacher, user };
}
