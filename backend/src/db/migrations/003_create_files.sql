-- Migration 003: files tablosu oluşturma
-- Sınıflara ait dosya meta verilerini saklar

CREATE TABLE IF NOT EXISTS files (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id       UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  display_name   VARCHAR(255) NOT NULL,
  storage_path   TEXT NOT NULL,            -- disk/S3 yolu
  file_extension VARCHAR(20) NOT NULL,
  mime_type      VARCHAR(100),
  size_bytes     BIGINT NOT NULL,
  category       VARCHAR(50) NOT NULL
                 CHECK (category IN ('performans', 'proje')),
  uploaded_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_files_class_id ON files(class_id);
CREATE INDEX IF NOT EXISTS idx_files_uploaded_at ON files(uploaded_at);
CREATE INDEX IF NOT EXISTS idx_files_category ON files(category);
