import React, { useEffect, useState } from 'react';

interface PdfPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  pdfUrl: string;
  fileName: string;
}

const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  isOpen,
  onClose,
  pdfUrl,
  fileName,
}) => {
  const [pdfUrlWithToken, setPdfUrlWithToken] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      const token = localStorage.getItem('token');
      const url = token ? `${pdfUrl}?token=${encodeURIComponent(token)}` : pdfUrl;
      setPdfUrlWithToken(url);
    }
  }, [isOpen, pdfUrl]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.85)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '92vw',
          height: '90vh',
          backgroundColor: '#1a1a1a',
          borderRadius: '8px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: '16px',
              fontWeight: 600,
              color: '#fff',
              maxWidth: '500px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {fileName}
          </h3>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#fff',
              fontSize: '24px',
              cursor: 'pointer',
              padding: '0 8px',
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>
        {pdfUrlWithToken && (
          <iframe
            src={pdfUrlWithToken}
            title={fileName}
            style={{
              flex: 1,
              width: '100%',
              border: 'none',
              borderRadius: '4px',
              backgroundColor: '#fff',
            }}
          />
        )}
      </div>
    </div>
  );
};

export default PdfPreviewModal;
