-- Migration 004: folders tablosu oluşturma
-- Sınıflar içinde klasör hiyerarşisi desteği sağlar

CREATE TABLE IF NOT EXISTS folders (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id       UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  parent_id      UUID REFERENCES folders(id) ON DELETE CASCADE,
  name           VARCHAR(200) NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(class_id, parent_id, name)
);

CREATE INDEX IF NOT EXISTS idx_folders_class_id ON folders(class_id);
CREATE INDEX IF NOT EXISTS idx_folders_parent_id ON folders(parent_id);
