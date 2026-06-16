import React, { useRef, useState } from 'react';
import type { FileRecord, FileCategory } from '../types';
import {
  SUPPORTED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
  FILE_CATEGORIES,
} from '../constants';

export interface FileUploadModalProps {
  classId: string;
  folderId?: string | null;
  onClose: () => void;
  onUploaded: (file: FileRecord) => void;
  onUpload: (
    classId: string,
    formData: FormData,
    onProgress: (percent: number) => void
  ) => Promise<FileRecord>;
}

const FileUploadModal: React.FC<FileUploadModalProps> = ({
  classId,
  folderId,
  onClose,
  onUploaded,
  onUpload,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [category, setCategory] = useState<FileCategory | ''>('');
  const [displayName, setDisplayName] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  function validateFile(file: File): string | null {
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext)) {
      return `Bu dosya formatı desteklenmiyor. Desteklenen uzantılar: ${Array.from(
        SUPPORTED_EXTENSIONS
      ).join(', ')}`;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return 'Dosya boyutu 500 MB sınırını aşıyor.';
    }
    return null;
  }

  function handleFileSelect(file: File) {
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      setSelectedFile(null);
      return;
    }
    setError(null);
    setSelectedFile(file);
    if (!displayName) {
      setDisplayName(file.name.replace(/\.[^.]+$/, ''));
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  }

  async function handleUpload() {
    if (!selectedFile) {
      setError('Lütfen bir dosya seçin.');
      return;
    }
    if (!category) {
      setError('Lütfen bir ödev kategorisi seçin.');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('category', category);
    if (displayName.trim()) {
      formData.append('displayName', displayName.trim());
    }
    // Add folderId if present
    if (folderId) {
      formData.append('folderId', folderId);
    }

    setIsUploading(true);
    setProgress(0);
    setError(null);

    try {
      const fileRecord = await onUpload(classId, formData, (percent) => {
        setProgress(percent);
      });
      onUploaded(fileRecord);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Yükleme sırasında bir hata oluştu.';
      setError(message);
      setProgress(null);
    } finally {
      setIsUploading(false);
    }
  }

  const acceptAttr = Array.from(SUPPORTED_EXTENSIONS).join(',');

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={isUploading ? undefined : onClose}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '10px',
          padding: '28px',
          maxWidth: '480px',
          width: '92%',
          boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          style={{
            margin: '0 0 20px 0',
            fontSize: '20px',
            fontWeight: 600,
            color: '#1a1a1a',
          }}
        >
          Dosya Yükle
        </h2>

        {/* Drag & Drop Area */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !isUploading && fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${isDragging ? '#3182ce' : '#cbd5e0'}`,
            borderRadius: '8px',
            padding: '32px 16px',
            textAlign: 'center',
            cursor: isUploading ? 'not-allowed' : 'pointer',
            backgroundColor: isDragging ? '#ebf8ff' : '#f7fafc',
            marginBottom: '16px',
            transition: 'all 0.2s',
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={acceptAttr}
            style={{ display: 'none' }}
            onChange={handleInputChange}
            disabled={isUploading}
          />
          {selectedFile ? (
            <div>
              <div
                style={{
                  fontSize: '14px',
                  fontWeight: 600,
                  color: '#2d3748',
                  marginBottom: '4px',
                }}
              >
                {selectedFile.name}
              </div>
              <div style={{ fontSize: '12px', color: '#718096' }}>
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
              </div>
            </div>
          ) : (
            <div>
              <div
                style={{ fontSize: '32px', marginBottom: '8px', color: '#a0aec0' }}
              >
                📂
              </div>
              <div style={{ fontSize: '14px', color: '#4a5568', marginBottom: '4px' }}>
                Dosyayı buraya sürükleyin veya tıklayarak seçin
              </div>
              <div style={{ fontSize: '12px', color: '#a0aec0' }}>
                Maks. 500 MB
              </div>
            </div>
          )}
        </div>

        {/* Category */}
        <div style={{ marginBottom: '16px' }}>
          <label
            style={{
              display: 'block',
              fontSize: '13px',
              fontWeight: 600,
              color: '#4a5568',
              marginBottom: '6px',
            }}
          >
            Ödev Kategorisi <span style={{ color: '#e53e3e' }}>*</span>
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as FileCategory | '')}
            disabled={isUploading}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid #cbd5e0',
              fontSize: '14px',
              color: category ? '#2d3748' : '#a0aec0',
              backgroundColor: '#ffffff',
              cursor: isUploading ? 'not-allowed' : 'pointer',
            }}
          >
            <option value="">Kategori seçin...</option>
            {FILE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {/* Display Name */}
        <div style={{ marginBottom: '20px' }}>
          <label
            style={{
              display: 'block',
              fontSize: '13px',
              fontWeight: 600,
              color: '#4a5568',
              marginBottom: '6px',
            }}
          >
            Görüntüleme Adı{' '}
            <span style={{ fontWeight: 400, color: '#a0aec0' }}>(opsiyonel)</span>
          </label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            disabled={isUploading}
            placeholder="Boş bırakılırsa dosya adı kullanılır"
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid #cbd5e0',
              fontSize: '14px',
              color: '#2d3748',
              boxSizing: 'border-box',
              backgroundColor: isUploading ? '#f7fafc' : '#ffffff',
            }}
          />
        </div>

        {/* Progress Bar */}
        {progress !== null && (
          <div style={{ marginBottom: '16px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: '4px',
              }}
            >
              <span style={{ fontSize: '12px', color: '#4a5568' }}>Yükleniyor...</span>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#3182ce' }}>
                {progress}%
              </span>
            </div>
            <div
              style={{
                width: '100%',
                height: '8px',
                backgroundColor: '#e2e8f0',
                borderRadius: '4px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${progress}%`,
                  height: '100%',
                  backgroundColor: '#3182ce',
                  borderRadius: '4px',
                  transition: 'width 0.2s',
                }}
              />
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div
            style={{
              backgroundColor: '#fff5f5',
              border: '1px solid #fed7d7',
              borderRadius: '6px',
              padding: '10px 12px',
              marginBottom: '16px',
              fontSize: '13px',
              color: '#c53030',
            }}
          >
            {error}
          </div>
        )}

        {/* Buttons */}
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            disabled={isUploading}
            style={{
              padding: '9px 18px',
              borderRadius: '6px',
              border: '1px solid #d0d0d0',
              backgroundColor: '#ffffff',
              color: '#4a5568',
              fontSize: '14px',
              fontWeight: 500,
              cursor: isUploading ? 'not-allowed' : 'pointer',
              opacity: isUploading ? 0.6 : 1,
            }}
          >
            İptal
          </button>
          <button
            onClick={handleUpload}
            disabled={isUploading || !selectedFile || !category}
            style={{
              padding: '9px 18px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor:
                isUploading || !selectedFile || !category ? '#a0aec0' : '#3182ce',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 500,
              cursor:
                isUploading || !selectedFile || !category ? 'not-allowed' : 'pointer',
            }}
          >
            {isUploading ? 'Yükleniyor...' : 'Yükle'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FileUploadModal;
