-- Migration 012: classes tablosundaki teacher_id foreign key'ini
-- teachers tablosundan users tablosuna taşı.
-- Yeni öğretmenler users tablosuna kaydediliyor.

-- Mevcut foreign key kısıtını kaldır
ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_teacher_id_fkey;

-- Yeni foreign key'i users tablosuna bağla
ALTER TABLE classes
  ADD CONSTRAINT classes_teacher_id_fkey
  FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE;
