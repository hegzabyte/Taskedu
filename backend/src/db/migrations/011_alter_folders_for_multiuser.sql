-- Migration 011: folders tablosunu çok kullanıcılı sisteme uyarla
-- class_id alanını NULL'a izin verecek şekilde günceller (Ders_Klasörü için)
-- Ders_Klasörü herhangi bir sınıfa bağlı değildir; subject tablosuna bağlıdır

-- class_id NOT NULL kısıtını kaldır (Ders_Klasörü için class_id = NULL olabilir)
ALTER TABLE folders
  ALTER COLUMN class_id DROP NOT NULL;

-- Eski UNIQUE kısıtını kaldır (NULL değerler eşit sayılmaz, yeni kısıt gerekiyor)
ALTER TABLE folders
  DROP CONSTRAINT IF EXISTS folders_class_id_parent_id_name_key;

-- Yeni kısıt: class_id IS NOT NULL olan klasörler için (eski davranışı korur)
CREATE UNIQUE INDEX IF NOT EXISTS idx_folders_unique_with_class
  ON folders (class_id, parent_id, name)
  WHERE class_id IS NOT NULL;

-- Yeni kısıt: class_id IS NULL olan kök ders klasörleri için (parent_id IS NULL + name)
CREATE UNIQUE INDEX IF NOT EXISTS idx_folders_unique_subject_root
  ON folders (name)
  WHERE class_id IS NULL AND parent_id IS NULL;
