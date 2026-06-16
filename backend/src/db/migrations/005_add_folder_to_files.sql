-- Migration 005: files tablosuna folder desteği ekleme
-- Dosyaların klasörlere bağlanabilmesini sağlar

ALTER TABLE files 
ADD COLUMN IF NOT EXISTS folder_id UUID REFERENCES folders(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_files_folder_id ON files(folder_id);
