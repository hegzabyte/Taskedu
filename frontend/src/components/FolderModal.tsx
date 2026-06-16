import React, { useState, useEffect } from 'react';

export interface FolderModalProps {
  isOpen: boolean;
  mode: 'create' | 'rename';
  initialName?: string;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
}

const FolderModal: React.FC<FolderModalProps> = ({
  isOpen,
  mode,
  initialName = '',
  onSave,
  onClose,
}) => {
  const [folderName, setFolderName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Update folderName when initialName changes (for rename mode)
  useEffect(() => {
    setFolderName(initialName);
    setError(null);
  }, [initialName, isOpen]);

  if (!isOpen) return null;

  async function handleSave() {
    const trimmedName = folderName.trim();

    if (!trimmedName) {
      setError('Klasör adı boş olamaz.');
      return;
    }

    if (trimmedName.length > 200) {
      setError('Klasör adı en fazla 200 karakter olabilir.');
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      await onSave(trimmedName);
      setFolderName('');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Kaydetme sırasında bir hata oluştu.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

  function handleClose() {
    if (!isLoading) {
      setFolderName('');
      setError(null);
      onClose();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !isLoading) {
      handleSave();
    } else if (e.key === 'Escape' && !isLoading) {
      handleClose();
    }
  }

  const title = mode === 'create' ? 'Yeni Klasör' : 'Klasörü Yeniden Adlandır';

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
      onClick={handleClose}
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
          {title}
        </h2>

        {/* Folder Name Input */}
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
            Klasör Adı <span style={{ color: '#e53e3e' }}>*</span>
          </label>
          <input
            type="text"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            placeholder="Klasör adını girin..."
            maxLength={200}
            autoFocus
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '6px',
              border: error && !folderName.trim() ? '1px solid #fc8181' : '1px solid #cbd5e0',
              fontSize: '14px',
              color: '#2d3748',
              boxSizing: 'border-box',
              backgroundColor: isLoading ? '#f7fafc' : '#ffffff',
            }}
          />
          <div
            style={{
              fontSize: '11px',
              color: '#a0aec0',
              marginTop: '4px',
              textAlign: 'right',
            }}
          >
            {folderName.length}/200
          </div>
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
            onClick={handleClose}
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
            disabled={isLoading || !folderName.trim()}
            style={{
              padding: '9px 18px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: isLoading || !folderName.trim() ? '#a0aec0' : '#3182ce',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 500,
              cursor: isLoading || !folderName.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            {isLoading ? 'Kaydediliyor...' : mode === 'create' ? 'Oluştur' : 'Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FolderModal;
