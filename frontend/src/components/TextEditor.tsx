/**
 * TextEditor — TXT dosyası oluşturma ve düzenleme bileşeni.
 * Yeni TXT: ad alanı + boş editör
 * Mevcut TXT: dosya içeriği düzenlenebilir formda yüklenir
 */

import React, { useEffect, useState } from 'react';
import type { FileRecord } from '../types';
import { API_BASE_URL } from '../constants';

const TOKEN_KEY = 'token';
function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

// ─── Mevcut TXT düzenleme modu ───────────────────────────────────────────────

export interface TextEditorEditProps {
  /** Düzenlenecek mevcut TXT dosyası */
  file: FileRecord;
  /** Kaydetme callback'i — güncellenmiş FileRecord döner */
  onSave: (fileId: string, content: string) => Promise<void>;
  onClose: () => void;
}

export const TextEditorEdit: React.FC<TextEditorEditProps> = ({ file, onSave, onClose }) => {
  const [content, setContent] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Mevcut içeriği yükle
  useEffect(() => {
    const token = getToken();
    fetch(`${API_BASE_URL}/files/${file.id}/content`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error ?? `HTTP ${res.status}`);
        }
        return res.json() as Promise<{ content: string }>;
      })
      .then((data) => setContent(data.content))
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : 'İçerik yüklenemedi.');
      })
      .finally(() => setIsLoading(false));
  }, [file.id]);

  async function handleSave() {
    setSaveError(null);
    setIsSaving(true);
    try {
      await onSave(file.id, content);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Kaydedilemedi.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <EditorShell
      title={file.displayName}
      isLoading={isLoading}
      loadError={loadError}
      isSaving={isSaving}
      saveError={saveError}
      content={content}
      onContentChange={setContent}
      onSave={handleSave}
      onClose={onClose}
    />
  );
};

// ─── Yeni TXT oluşturma modu ─────────────────────────────────────────────────

export interface TextEditorCreateProps {
  classId: string;
  /** Dosya uzantısı — varsayılan '.txt', .ino için '.ino' geçilebilir */
  extension?: string;
  /** Başarılı kayıtta yükleme işlemi — FormData ile backend'e POST atar */
  onCreated: (fileName: string, content: string) => Promise<void>;
  onClose: () => void;
}

export const TextEditorCreate: React.FC<TextEditorCreateProps> = ({
  extension = '.txt',
  onCreated,
  onClose,
}) => {
  const [fileName, setFileName] = useState('');
  const [content, setContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  async function handleSave() {
    const trimmed = fileName.trim();
    if (!trimmed) {
      setNameError('Dosya adı boş olamaz');
      return;
    }
    setNameError(null);
    setSaveError(null);
    setIsSaving(true);
    try {
      await onCreated(trimmed, content);
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Kaydedilemedi.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1100,
      }}
      onClick={isSaving ? undefined : onClose}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '10px',
          width: '90%',
          maxWidth: '700px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 16px 48px rgba(0,0,0,0.25)',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 18px',
            borderBottom: '1px solid #e2e8f0',
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: '16px', fontWeight: 600, color: '#1a1a1a' }}>
            Yeni {extension.toUpperCase().replace('.', '')} Dosyası
          </span>
          <button
            onClick={onClose}
            disabled={isSaving}
            aria-label="Kapat"
            style={{
              background: 'none',
              border: 'none',
              color: '#a0aec0',
              fontSize: '18px',
              cursor: 'pointer',
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        </div>

        {/* Dosya adı */}
        <div style={{ padding: '14px 18px 0', flexShrink: 0 }}>
          <label
            htmlFor="txt-filename"
            style={{ fontSize: '13px', fontWeight: 600, color: '#4a5568', display: 'block', marginBottom: '5px' }}
          >
            Dosya Adı <span style={{ color: '#e53e3e' }}>*</span>
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <input
              id="txt-filename"
              type="text"
              value={fileName}
              onChange={(e) => { setFileName(e.target.value); setNameError(null); }}
              disabled={isSaving}
              placeholder="örn. notlar"
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: '6px',
                border: nameError ? '1px solid #fc8181' : '1px solid #cbd5e0',
                fontSize: '14px',
                outline: 'none',
              }}
            />
            <span style={{ fontSize: '13px', color: '#718096' }}>{extension}</span>
          </div>
          {nameError && (
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#e53e3e' }}>{nameError}</p>
          )}
        </div>

        {/* Editör */}
        <div style={{ flex: 1, padding: '12px 18px', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <label
            style={{ fontSize: '13px', fontWeight: 600, color: '#4a5568', display: 'block', marginBottom: '5px' }}
          >
            İçerik
          </label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={isSaving}
            placeholder="Dosya içeriğini buraya yazın..."
            style={{
              flex: 1,
              width: '100%',
              padding: '10px 12px',
              border: '1px solid #cbd5e0',
              borderRadius: '6px',
              fontSize: '14px',
              fontFamily: "'Courier New', Courier, monospace",
              lineHeight: 1.6,
              resize: 'none',
              outline: 'none',
              boxSizing: 'border-box',
              minHeight: '260px',
            }}
          />
        </div>

        {/* Hata */}
        {saveError && (
          <div style={{ padding: '0 18px', flexShrink: 0 }}>
            <div
              style={{
                backgroundColor: '#fff5f5',
                border: '1px solid #fed7d7',
                borderRadius: '6px',
                padding: '8px 12px',
                fontSize: '13px',
                color: '#c53030',
                marginBottom: '8px',
              }}
            >
              {saveError}
            </div>
          </div>
        )}

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '10px',
            padding: '12px 18px',
            borderTop: '1px solid #e2e8f0',
            flexShrink: 0,
          }}
        >
          <button
            onClick={onClose}
            disabled={isSaving}
            style={{
              padding: '9px 18px',
              borderRadius: '6px',
              border: '1px solid #cbd5e0',
              backgroundColor: '#ffffff',
              color: '#4a5568',
              fontSize: '14px',
              fontWeight: 500,
              cursor: isSaving ? 'not-allowed' : 'pointer',
              opacity: isSaving ? 0.6 : 1,
            }}
          >
            İptal
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            style={{
              padding: '9px 18px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: isSaving ? '#a0aec0' : '#3182ce',
              color: '#ffffff',
              fontSize: '14px',
              fontWeight: 500,
              cursor: isSaving ? 'not-allowed' : 'pointer',
            }}
          >
            {isSaving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── Ortak editör kabuğu (mevcut TXT modu için) ───────────────────────────────

interface EditorShellProps {
  title: string;
  isLoading: boolean;
  loadError: string | null;
  isSaving: boolean;
  saveError: string | null;
  content: string;
  onContentChange: (v: string) => void;
  onSave: () => void;
  onClose: () => void;
}

const EditorShell: React.FC<EditorShellProps> = ({
  title,
  isLoading,
  loadError,
  isSaving,
  saveError,
  content,
  onContentChange,
  onSave,
  onClose,
}) => (
  <div
    style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(0,0,0,0.55)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1100,
    }}
    onClick={isSaving ? undefined : onClose}
  >
    <div
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '10px',
        width: '90%',
        maxWidth: '700px',
        maxHeight: '88vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 16px 48px rgba(0,0,0,0.25)',
        overflow: 'hidden',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 18px',
          borderBottom: '1px solid #e2e8f0',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontSize: '15px',
            fontWeight: 600,
            color: '#1a1a1a',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {title}
        </span>
        <button
          onClick={onClose}
          disabled={isSaving}
          aria-label="Kapat"
          style={{
            background: 'none',
            border: 'none',
            color: '#a0aec0',
            fontSize: '18px',
            cursor: 'pointer',
            lineHeight: 1,
          }}
        >
          ✕
        </button>
      </div>

      {/* Body */}
      <div
        style={{
          flex: 1,
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
        }}
      >
        {isLoading && (
          <div style={{ color: '#718096', fontSize: '14px' }}>Yükleniyor...</div>
        )}
        {loadError && (
          <div
            style={{
              backgroundColor: '#fff5f5',
              border: '1px solid #fed7d7',
              borderRadius: '6px',
              padding: '10px 12px',
              fontSize: '13px',
              color: '#c53030',
            }}
          >
            {loadError}
          </div>
        )}
        {!isLoading && !loadError && (
          <textarea
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            disabled={isSaving}
            style={{
              flex: 1,
              width: '100%',
              padding: '10px 12px',
              border: '1px solid #cbd5e0',
              borderRadius: '6px',
              fontSize: '14px',
              fontFamily: "'Courier New', Courier, monospace",
              lineHeight: 1.6,
              resize: 'none',
              outline: 'none',
              boxSizing: 'border-box',
              minHeight: '280px',
            }}
          />
        )}
      </div>

      {saveError && (
        <div style={{ padding: '0 18px', flexShrink: 0 }}>
          <div
            style={{
              backgroundColor: '#fff5f5',
              border: '1px solid #fed7d7',
              borderRadius: '6px',
              padding: '8px 12px',
              fontSize: '13px',
              color: '#c53030',
              marginBottom: '8px',
            }}
          >
            {saveError}
          </div>
        </div>
      )}

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '10px',
          padding: '12px 18px',
          borderTop: '1px solid #e2e8f0',
          flexShrink: 0,
        }}
      >
        <button
          onClick={onClose}
          disabled={isSaving}
          style={{
            padding: '9px 18px',
            borderRadius: '6px',
            border: '1px solid #cbd5e0',
            backgroundColor: '#ffffff',
            color: '#4a5568',
            fontSize: '14px',
            fontWeight: 500,
            cursor: isSaving ? 'not-allowed' : 'pointer',
            opacity: isSaving ? 0.6 : 1,
          }}
        >
          İptal
        </button>
        <button
          onClick={onSave}
          disabled={isSaving || isLoading || !!loadError}
          style={{
            padding: '9px 18px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: isSaving || isLoading || loadError ? '#a0aec0' : '#3182ce',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 500,
            cursor: isSaving || isLoading || loadError ? 'not-allowed' : 'pointer',
          }}
        >
          {isSaving ? 'Kaydediliyor...' : 'Kaydet'}
        </button>
      </div>
    </div>
  </div>
);

export default TextEditorEdit;
