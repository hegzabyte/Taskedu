/**
 * CodeViewer — Satır numaralı, syntax-aware kod/metin görüntüleyici.
 * Harici kütüphane gerektirmez; basit pre/span tabanlı render.
 * 1 MB üzeri dosyalar için uyarı gösterir (boyut sınırı backend'de de korunur).
 */

import React, { useEffect, useState } from 'react';
import type { FileRecord } from '../types';
import { API_BASE_URL, CODE_EXTENSIONS, MAX_CODE_PREVIEW_BYTES } from '../constants';

const TOKEN_KEY = 'token';
function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

/**
 * Uzantıya göre dil etiketi döner (görüntüleme amaçlı).
 */
function detectLanguage(ext: string): string {
  const map: Record<string, string> = {
    '.js': 'JavaScript',
    '.ts': 'TypeScript',
    '.py': 'Python',
    '.java': 'Java',
    '.c': 'C',
    '.cpp': 'C++',
    '.cs': 'C#',
    '.html': 'HTML',
    '.css': 'CSS',
    '.json': 'JSON',
    '.xml': 'XML',
    '.txt': 'Metin',
    '.ino': 'Arduino',
  };
  return map[ext.toLowerCase()] ?? ext.replace('.', '').toUpperCase();
}

export interface CodeViewerProps {
  file: FileRecord;
  onClose: () => void;
}

const CodeViewer: React.FC<CodeViewerProps> = ({ file, onClose }) => {
  const [content, setContent] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const isCodeFile = CODE_EXTENSIONS.has(file.fileExtension.toLowerCase()) || file.fileExtension === '.txt';

  useEffect(() => {
    if (file.sizeBytes > MAX_CODE_PREVIEW_BYTES) {
      setLoadError('Dosya önizleme için çok büyük, lütfen indirin.');
      setIsLoading(false);
      return;
    }

    if (!isCodeFile) {
      setLoadError('Bu dosya türü kod görüntüleyici ile önizlenemiyor.');
      setIsLoading(false);
      return;
    }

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
        setLoadError(err instanceof Error ? err.message : 'Dosya içeriği yüklenirken hata oluştu.');
      })
      .finally(() => setIsLoading(false));
  }, [file, isCodeFile]);

  const lang = detectLanguage(file.fileExtension);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1100,
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: '#1e1e1e',
          borderRadius: '10px',
          width: '90%',
          maxWidth: '900px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 16px 56px rgba(0,0,0,0.5)',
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
            padding: '10px 16px',
            backgroundColor: '#2d2d2d',
            borderBottom: '1px solid #3d3d3d',
            flexShrink: 0,
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span
              style={{
                fontSize: '13px',
                fontWeight: 600,
                color: '#e2e8f0',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {file.displayName}
            </span>
            <span
              style={{
                fontSize: '11px',
                backgroundColor: '#4a5568',
                color: '#e2e8f0',
                padding: '2px 7px',
                borderRadius: '4px',
                fontWeight: 500,
                flexShrink: 0,
              }}
            >
              {lang}
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Kapat"
            style={{
              background: 'none',
              border: 'none',
              color: '#a0aec0',
              fontSize: '18px',
              cursor: 'pointer',
              padding: '0 4px',
              lineHeight: 1,
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', overflowX: 'auto', padding: '16px' }}>
          {isLoading && (
            <div style={{ color: '#a0aec0', fontSize: '14px' }}>Yükleniyor...</div>
          )}
          {loadError && (
            <div
              style={{
                color: '#fc8181',
                fontSize: '14px',
                padding: '12px',
                backgroundColor: '#2d1b1b',
                borderRadius: '6px',
              }}
            >
              ⚠ {loadError}
            </div>
          )}
          {!isLoading && !loadError && content !== null && (
            <table
              style={{
                borderCollapse: 'collapse',
                width: '100%',
                fontFamily: "'Courier New', Courier, monospace",
                fontSize: '13px',
                lineHeight: 1.65,
              }}
            >
              <tbody>
                {content.split('\n').map((line, i) => (
                  <tr key={i}>
                    {/* Satır numarası */}
                    <td
                      style={{
                        color: '#555',
                        textAlign: 'right',
                        paddingRight: '16px',
                        paddingLeft: '4px',
                        userSelect: 'none',
                        minWidth: '40px',
                        verticalAlign: 'top',
                        borderRight: '1px solid #333',
                      }}
                    >
                      {i + 1}
                    </td>
                    {/* Satır içeriği */}
                    <td
                      style={{
                        color: '#e2e8f0',
                        paddingLeft: '16px',
                        whiteSpace: 'pre',
                        verticalAlign: 'top',
                      }}
                    >
                      {line || ' '}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default CodeViewer;
