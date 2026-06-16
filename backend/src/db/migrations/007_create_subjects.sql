-- Migration 007: subjects tablosu oluşturma
-- Dersleri saklar (Matematik, Türkçe, Atölye vb.)

CREATE TABLE IF NOT EXISTS subjects (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(200) UNIQUE NOT NULL,  -- "Matematik", "Atölye"
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subjects_name ON subjects(name);
