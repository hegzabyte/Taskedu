import React, { useState } from 'react';
import type { FileRecord, FileCategory } from '../types';
import { FILE_CATEGORIES } from '../constants';

export interface FileEditModalProps {
  file: FileRecord;
  onSave: (displayName: string, category: FileCategory) => Promise<void>;
  onClose: () => void;
}

const FileEditModal: React.FC<FileEditModalProps> = ({ file, onSave, onClose }) => {
  const [displayName, setDisplayName] = useState(file.displayName);
  const [category, setCategory] = useState<FileCategory>(file.category);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSave() {
    if (!displayName.trim()) {
      setError('Dosya adı boş olamaz.');
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      await onSave(displayName.trim(), category);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Kaydetme sırasında bir hata oluştu.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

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
      onClick={isLoading ? undefined : onClose}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '10px',
          padding: '28px',
          maxWidth: '440px',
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
          Dosyayı Düzenle
        </h2>

        {/* Display Name */}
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
            Dosya Adı <span style={{ color: '#e53e3e' }}>*</span>
          </label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            disabled={isLoading}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: error && !displayName.trim() ? '1px solid #fc8181' : '1px solid #cbd5e0',
              fontSize: '14px',
              color: '#2d3748',
              boxSizing: 'border-box',
              backgroundColor: isLoading ? '#f7fafc' : '#ffffff',
            }}
          />
        </div>

        {/* Category */}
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
            Ödev Kategorisi <span style={{ color: '#e53e3e' }}>*</span>
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as FileCategory)}
            disabled={isLoading}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid #cbd5e0',
              fontSize: '14px',
              color: '#2d3748',
              backgroundColor: isLoading ? '#f7fafc' : '#ffffff',
              cursor: isLoading ? 'not-allowed' : 'pointer',
            }}
          >
            {FILE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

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
            disabled={isLoading}
            style={{
              padding: '9px 18px',
              borderRadius: '6px',
              border: '1px solid #d0d0d0',
              backgroundColor: '#ffffff',
              color: '#4a5568',
              fontSize: '14px',
              fontWeight: 500,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              opacity: isLoading ? 0.6 : 1,
            }}
          >
            İptal
          </button>
          <button
            onClick={handleSave}
            disabled={isLoading}
            style={{
              padding: '9px 18px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: isLoading ? '#a0aec0' : '#3182ce',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 500,
              cursor: isLoading ? 'not-allowed' : 'pointer',
            }}
          >
            {isLoading ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FileEditModal;
