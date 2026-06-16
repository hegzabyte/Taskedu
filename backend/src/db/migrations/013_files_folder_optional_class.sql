-- Migration 013: files tablosunda class_id NULL'a izin ver
-- Öğrenci yüklemeleri doğrudan folder_id'ye bağlı olacak,
-- class_id folder'dan türetilebilir.

ALTER TABLE files ALTER COLUMN class_id DROP NOT NULL;
