-- Migration 002: classes tablosu oluşturma
-- Öğretmenlerin sınıf bilgilerini saklar

CREATE TABLE IF NOT EXISTS classes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  name       VARCHAR(200) NOT NULL,
  branch     VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (teacher_id, name)   -- aynı öğretmen aynı isimde iki sınıf açamaz
);

CREATE INDEX IF NOT EXISTS idx_classes_teacher_id ON classes(teacher_id);
