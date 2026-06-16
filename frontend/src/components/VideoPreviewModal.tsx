import React, { useEffect, useState } from 'react';

interface VideoPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoUrl: string;
  fileName: string;
}

const VideoPreviewModal: React.FC<VideoPreviewModalProps> = ({
  isOpen,
  onClose,
  videoUrl,
  fileName,
}) => {
  const [videoUrlWithToken, setVideoUrlWithToken] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      const token = localStorage.getItem('token');
      const url = token ? `${videoUrl}?token=${encodeURIComponent(token)}` : videoUrl;
      setVideoUrlWithToken(url);
    }
  }, [isOpen, videoUrl]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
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
          maxWidth: '90vw',
          maxHeight: '90vh',
          backgroundColor: '#1a1a1a',
          borderRadius: '8px',
          padding: '16px',
          position: 'relative',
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
        {videoUrlWithToken && (
          <video
            src={videoUrlWithToken}
            controls
            autoPlay
            style={{
              maxWidth: '85vw',
              maxHeight: '80vh',
              display: 'block',
              backgroundColor: '#000',
            }}
          />
        )}
      </div>
    </div>
  );
};

export default VideoPreviewModal;
