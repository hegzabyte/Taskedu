/**
 * VideoPlayer — HTML5 <video> sarmalayıcı bileşeni.
 * Oynat/duraklat, ileri-geri sarma, ses kontrolü ve tam ekran destekler.
 * Desteklenmeyen format durumunda kullanıcıya mesaj gösterir.
 */

import React from 'react';
import type { FileRecord } from '../types';
import { API_BASE_URL } from '../constants';

const TOKEN_KEY = 'token';
function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export interface VideoPlayerProps {
  file: FileRecord;
  onClose: () => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ file, onClose }) => {
  const token = getToken();
  // İndirme endpoint'ini token ile kullan
  const videoSrc = `${API_BASE_URL}/files/${file.id}/download${token ? `?token=${encodeURIComponent(token)}` : ''}`;

  // MIME type tarayıcı uyumluluk kontrolü için
  const mimeMap: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo',
  };
  const mimeType = mimeMap[file.fileExtension.toLowerCase()] ?? 'video/mp4';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.88)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1100,
      }}
      onClick={onClose}
    >
      <div
        style={{ position: 'relative', width: '92%', maxWidth: '960px' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Başlık + kapat */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '10px',
          }}
        >
          <span
            style={{
              color: '#e2e8f0',
              fontSize: '14px',
              fontWeight: 600,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              maxWidth: 'calc(100% - 40px)',
            }}
          >
            {file.displayName}
          </span>
          <button
            onClick={onClose}
            aria-label="Kapat"
            style={{
              background: 'none',
              border: 'none',
              color: '#a0aec0',
              fontSize: '22px',
              cursor: 'pointer',
              lineHeight: 1,
              padding: '0 4px',
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Video element */}
        <video
          controls
          autoPlay
          style={{
            width: '100%',
            borderRadius: '8px',
            display: 'block',
            backgroundColor: '#000',
            maxHeight: '75vh',
          }}
        >
          <source src={videoSrc} type={mimeType} />
          Bu video formatı tarayıcınızda desteklenmiyor, lütfen dosyayı indirin.
        </video>
      </div>
    </div>
  );
};

export default VideoPlayer;
