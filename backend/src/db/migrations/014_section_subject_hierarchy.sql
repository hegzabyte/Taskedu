-- Migration 014: Şube > Ders > Öğrenci klasör hiyerarşisi
-- Sınıflar (şubeler) paylaşımlı olabilir; öğretmen-şube-ders ilişkisi ayrı tabloda tutulur.

-- classes: şube kök klasörü, teacher_id opsiyonel (paylaşımlı şube)
ALTER TABLE classes ADD COLUMN IF NOT EXISTS section_folder_id UUID REFERENCES folders(id);
ALTER TABLE classes ALTER COLUMN teacher_id DROP NOT NULL;

ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_teacher_id_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_classes_name_branch
  ON classes (name, COALESCE(branch, ''));

-- Öğretmen + şube + ders → ders klasörü (şube altında)
CREATE TABLE IF NOT EXISTS teacher_class_subjects (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_id           UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id         UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  subject_folder_id  UUID NOT NULL REFERENCES folders(id),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (teacher_id, class_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_tcs_teacher_id ON teacher_class_subjects(teacher_id);
CREATE INDEX IF NOT EXISTS idx_tcs_class_id ON teacher_class_subjects(class_id);
CREATE INDEX IF NOT EXISTS idx_tcs_subject_folder_id ON teacher_class_subjects(subject_folder_id);

-- Öğrenci + ders kaydı → gizli öğrenci klasörü (ders klasörü altında)
CREATE TABLE IF NOT EXISTS student_subject_folders (
  student_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  teacher_class_subject_id UUID NOT NULL REFERENCES teacher_class_subjects(id) ON DELETE CASCADE,
  student_folder_id        UUID NOT NULL REFERENCES folders(id),
  enrolled_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (student_id, teacher_class_subject_id)
);

CREATE INDEX IF NOT EXISTS idx_ssf_student_id ON student_subject_folders(student_id);
CREATE INDEX IF NOT EXISTS idx_ssf_student_folder_id ON student_subject_folders(student_folder_id);
