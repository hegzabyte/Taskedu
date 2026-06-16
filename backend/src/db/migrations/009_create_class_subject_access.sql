-- Migration 009: class_subject_access tablosu oluşturma
-- Hangi sınıfın hangi derse erişimi olduğunu ve Sınıf_Klasörü referansını saklar

CREATE TABLE IF NOT EXISTS class_subject_access (
  class_id        UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id      UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  class_folder_id UUID NOT NULL REFERENCES folders(id),  -- Sınıf_Klasörü
  granted_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (class_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_class_subject_access_class_id ON class_subject_access(class_id);
CREATE INDEX IF NOT EXISTS idx_class_subject_access_subject_id ON class_subject_access(subject_id);
