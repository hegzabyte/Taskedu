-- Migration 006: users tablosu oluşturma
-- Öğretmen ve öğrencileri tek tabloda birleştirir (çok kullanıcılı sistem)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      VARCHAR(100) UNIQUE NOT NULL,  -- lowercase normalize edilmiş
  password_hash VARCHAR(255) NOT NULL,
  full_name     VARCHAR(200) NOT NULL,
  role          VARCHAR(20) NOT NULL CHECK (role IN ('teacher', 'student')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- Mevcut öğretmeni teachers tablosundan users tablosuna kopyala
INSERT INTO users (id, username, password_hash, full_name, role, created_at)
SELECT id, username, password_hash, full_name, 'teacher', created_at
FROM teachers
ON CONFLICT (username) DO NOTHING;
