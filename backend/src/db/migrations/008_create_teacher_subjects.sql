-- Migration 008: teacher_subjects tablosu oluşturma
-- Öğretmen-ders atama ilişkisini ve Ders_Klasörü referansını saklar

CREATE TABLE IF NOT EXISTS teacher_subjects (
  teacher_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id  UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  folder_id   UUID NOT NULL REFERENCES folders(id),  -- Ders_Klasörü
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (teacher_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_teacher_subjects_teacher_id ON teacher_subjects(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_subjects_subject_id ON teacher_subjects(subject_id);
CREATE INDEX IF NOT EXISTS idx_teacher_subjects_folder_id ON teacher_subjects(folder_id);
