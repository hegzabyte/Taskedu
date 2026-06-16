import React, { useEffect, useState } from 'react';
import type { FileRecord } from '../types';
import { getFileDownloadUrl } from '../lib/filePreview';

interface OfficePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  file: FileRecord;
}

const OfficePreviewModal: React.FC<OfficePreviewModalProps> = ({ isOpen, onClose, file }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);
    setBlobUrl(null);

    const url = getFileDownloadUrl(file.id);
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch(() => {
        setError('Dosya yüklenemedi.');
      })
      .finally(() => setLoading(false));

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, file.id]);

  if (!isOpen) return null;

  const ext = file.fileExtension.toLowerCase();
  const isPptOrXls = ext === '.pptx' || ext === '.ppt' || ext === '.xlsx' || ext === '.xls';

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.85)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '92vw',
          height: '90vh',
          backgroundColor: '#1a1a1a',
          borderRadius: '8px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <span style={{ color: '#fff', fontWeight: 600, fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '80%' }}>
            📝 {file.displayName}{file.fileExtension}
          </span>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '24px', cursor: 'pointer', lineHeight: 1, padding: '0 8px' }}
          >
            ×
          </button>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'hidden', borderRadius: '4px', backgroundColor: '#fff' }}>
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#718096', fontSize: '14px' }}>
              Yükleniyor...
            </div>
          )}
          {error && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '12px', padding: '24px' }}>
              <span style={{ color: '#c53030', fontSize: '14px' }}>⚠ {error}</span>
            </div>
          )}
          {!loading && !error && blobUrl && (
            isPptOrXls ? (
              /* PPT/XLS: tarayıcı doğrudan gösteremez, Google Docs Viewer içinde aç */
              <iframe
                src={`https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(getFileDownloadUrl(file.id, false))}`}
                title={file.displayName}
                style={{ width: '100%', height: '100%', border: 'none' }}
              />
            ) : (
              /* DOCX: blob URL ile tarayıcıda göster */
              <iframe
                src={blobUrl}
                title={file.displayName}
                style={{ width: '100%', height: '100%', border: 'none' }}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
};

export default OfficePreviewModal;
