import React, { useEffect, useState } from 'react';

interface AudioPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  audioUrl: string;
  fileName: string;
}

const AudioPreviewModal: React.FC<AudioPreviewModalProps> = ({
  isOpen,
  onClose,
  audioUrl,
  fileName,
}) => {
  const [audioUrlWithToken, setAudioUrlWithToken] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      const token = localStorage.getItem('token');
      const url = token ? `${audioUrl}?token=${encodeURIComponent(token)}` : audioUrl;
      setAudioUrlWithToken(url);
    }
  }, [isOpen, audioUrl]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(520px, 92vw)',
          backgroundColor: '#1a1a1a',
          borderRadius: '10px',
          padding: '24px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '20px',
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: '16px',
              fontWeight: 600,
              color: '#fff',
              maxWidth: '380px',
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
        {audioUrlWithToken && (
          <audio
            src={audioUrlWithToken}
            controls
            autoPlay
            style={{ width: '100%' }}
          />
        )}
      </div>
    </div>
  );
};

export default AudioPreviewModal;
