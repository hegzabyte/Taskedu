import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Class } from '../types';
import ConfirmDialog from './ConfirmDialog';

export interface ClassCardProps {
  cls: Class;
  onUpdate: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const ClassCard: React.FC<ClassCardProps> = ({ cls, onUpdate, onDelete }) => {
  const navigate = useNavigate();
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(cls.name);
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const formattedDate = new Date(cls.createdAt).toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const handleCardClick = () => {
    if (!isEditing) {
      navigate(`/classes/${cls.id}`);
    }
  };

  const handleEditClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditName(cls.name);
    setEditError(null);
    setIsEditing(true);
  };

  const handleEditSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError('Sınıf adı boş olamaz');
      return;
    }
    setIsSaving(true);
    setEditError(null);
    try {
      await onUpdate(cls.id, trimmed);
      setIsEditing(false);
    } catch (err) {
      const code = (err as Error & { code?: string }).code;
      if (code === 'CLASS_NAME_CONFLICT') {
        setEditError('Bu isimde bir sınıf zaten mevcut');
      } else {
        setEditError(err instanceof Error ? err.message : 'Güncellenirken hata oluştu');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditCancel = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(false);
    setEditError(null);
    setEditName(cls.name);
  };

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowConfirm(true);
  };

  const handleConfirmDelete = async () => {
    setShowConfirm(false);
    await onDelete(cls.id);
  };

  const handleCancelDelete = () => {
    setShowConfirm(false);
  };

  return (
    <>
      <div
        onClick={handleCardClick}
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '10px',
          padding: '20px',
          cursor: isEditing ? 'default' : 'pointer',
          transition: 'box-shadow 0.2s, transform 0.1s',
          boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          minHeight: '140px',
        }}
        onMouseEnter={(e) => {
          if (!isEditing) {
            (e.currentTarget as HTMLDivElement).style.boxShadow =
              '0 4px 12px rgba(0,0,0,0.12)';
            (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)';
          }
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLDivElement).style.boxShadow =
            '0 1px 4px rgba(0,0,0,0.06)';
          (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
        }}
      >
        {/* Header: name or edit form */}
        {isEditing ? (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
          >
            <input
              autoFocus
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleEditSave(e as unknown as React.MouseEvent);
                if (e.key === 'Escape') handleEditCancel(e as unknown as React.MouseEvent);
              }}
              style={{
                padding: '6px 10px',
                borderRadius: '6px',
                border: editError ? '1px solid #e53e3e' : '1px solid #cbd5e0',
                fontSize: '15px',
                outline: 'none',
                width: '100%',
                boxSizing: 'border-box',
              }}
            />
            {editError && (
              <span style={{ fontSize: '12px', color: '#e53e3e' }}>{editError}</span>
            )}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handleEditSave}
                disabled={isSaving}
                style={{
                  padding: '5px 12px',
                  borderRadius: '5px',
                  border: 'none',
                  backgroundColor: '#3182ce',
                  color: '#fff',
                  fontSize: '13px',
                  cursor: isSaving ? 'not-allowed' : 'pointer',
                  fontWeight: 500,
                }}
              >
                {isSaving ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
              <button
                onClick={handleEditCancel}
                style={{
                  padding: '5px 12px',
                  borderRadius: '5px',
                  border: '1px solid #cbd5e0',
                  backgroundColor: '#fff',
                  color: '#333',
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                İptal
              </button>
            </div>
          </div>
        ) : (
          <h3
            style={{
              margin: 0,
              fontSize: '16px',
              fontWeight: 600,
              color: '#2d3748',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {cls.name}
          </h3>
        )}

        {/* Branch */}
        {cls.branch && (
          <span
            style={{
              fontSize: '13px',
              color: '#718096',
              display: 'inline-block',
            }}
          >
            {cls.branch}
          </span>
        )}

        {/* Spacer */}
        <div style={{ flex: 1 }} />

        {/* Footer: date and actions */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '8px',
          }}
        >
          <span style={{ fontSize: '12px', color: '#a0aec0' }}>{formattedDate}</span>

          {!isEditing && (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={handleEditClick}
                title="Düzenle"
                style={{
                  padding: '4px 10px',
                  borderRadius: '5px',
                  border: '1px solid #cbd5e0',
                  backgroundColor: '#fff',
                  color: '#4a5568',
                  fontSize: '12px',
                  cursor: 'pointer',
                  fontWeight: 500,
                }}
              >
                ✏️ Düzenle
              </button>
              <button
                onClick={handleDeleteClick}
                title="Sil"
                style={{
                  padding: '4px 10px',
                  borderRadius: '5px',
                  border: '1px solid #feb2b2',
                  backgroundColor: '#fff5f5',
                  color: '#c53030',
                  fontSize: '12px',
                  cursor: 'pointer',
                  fontWeight: 500,
                }}
              >
                🗑️ Sil
              </button>
            </div>
          )}
        </div>
      </div>

      {showConfirm && (
        <ConfirmDialog
          title="Sınıfı Sil"
          message={`"${cls.name}" sınıfını ve tüm dosyalarını kalıcı olarak silmek istediğinizden emin misiniz?`}
          onConfirm={handleConfirmDelete}
          onCancel={handleCancelDelete}
        />
      )}
    </>
  );
};

export default ClassCard;
