-- Migration 010: student_enrollments tablosu oluşturma
-- Öğrenci-sınıf kayıt ilişkisini ve Öğrenci_Klasörü referansını saklar

CREATE TABLE IF NOT EXISTS student_enrollments (
  student_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_id          UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_folder_id UUID NOT NULL REFERENCES folders(id),  -- Öğrenci_Klasörü
  enrolled_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (student_id, class_id)
);

CREATE INDEX IF NOT EXISTS idx_student_enrollments_student_id ON student_enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_student_enrollments_class_id ON student_enrollments(class_id);
