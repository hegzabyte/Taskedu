import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import type { FileRecord, FileCategory, BreadcrumbSegment } from '../types';
import { useClasses } from '../hooks/useClasses';
import { useFiles } from '../hooks/useFiles';
import FileList from '../components/FileList';
import FileUploadModal from '../components/FileUploadModal';
import FileEditModal from '../components/FileEditModal';
import ConfirmDialog from '../components/ConfirmDialog';
import CodeViewer from '../components/CodeViewer';
import VideoPlayer from '../components/VideoPlayer';
import ImagePreviewModal from '../components/ImagePreviewModal';
import VideoPreviewModal from '../components/VideoPreviewModal';
import PdfPreviewModal from '../components/PdfPreviewModal';
import AudioPreviewModal from '../components/AudioPreviewModal';
import OfficePreviewModal from '../components/OfficePreviewModal';
import { TextEditorEdit, TextEditorCreate } from '../components/TextEditor';
import FolderTree from '../components/FolderTree';
import Breadcrumb from '../components/Breadcrumb';
import FolderModal from '../components/FolderModal';
import { createFolder, renameFolder, deleteFolder, getBreadcrumbPath } from '../api/folder.api';
import { API_BASE_URL } from '../constants';
import { getFilePreviewType, openFileDownload, getFileDownloadUrl } from '../lib/filePreview';

const TOKEN_KEY = 'token';
function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

// ---------------------------------------------------------------------------
// ClassPage
// ---------------------------------------------------------------------------
type ActiveModal =
  | { type: 'upload' }
  | { type: 'edit'; file: FileRecord }
  | { type: 'delete'; file: FileRecord }
  | { type: 'codeView'; file: FileRecord }
  | { type: 'videoPlay'; file: FileRecord }
  | { type: 'textEdit'; file: FileRecord }
  | { type: 'newTxt' }
  | { type: 'imagePreview'; file: FileRecord }
  | { type: 'videoPreview'; file: FileRecord }
  | { type: 'pdfPreview'; file: FileRecord }
  | { type: 'audioPreview'; file: FileRecord }
  | { type: 'officePreview'; file: FileRecord }
  | { type: 'folderCreate'; parentId: string | null }
  | { type: 'folderRename'; folderId: string; currentName: string }
  | { type: 'folderDelete'; folderId: string; folderName: string };

const ClassPage: React.FC = () => {
  const { classId } = useParams<{ classId: string }>();
  const navigate = useNavigate();

  const { classes, isLoading: classesLoading } = useClasses();
  const { files, isLoading: filesLoading, error: filesError, fetchFiles, uploadFile, updateFileMetadata, deleteFile } = useFiles();

  const [activeModal, setActiveModal] = useState<ActiveModal | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumbPath, setBreadcrumbPath] = useState<BreadcrumbSegment[]>([]);
  const [folderRefreshKey, setFolderRefreshKey] = useState(0);

  const currentClass = classes.find((c) => c.id === classId);

  useEffect(() => {
    if (classId) {
      fetchFiles(classId);
    }
  }, [classId, fetchFiles]);

  // Fetch breadcrumb path when currentFolderId changes
  useEffect(() => {
    async function loadBreadcrumb() {
      if (currentFolderId) {
        try {
          const path = await getBreadcrumbPath(currentFolderId);
          setBreadcrumbPath(path);
        } catch (err) {
          console.error('Failed to load breadcrumb:', err);
          setBreadcrumbPath([]);
        }
      } else {
        setBreadcrumbPath([]);
      }
    }
    loadBreadcrumb();
  }, [currentFolderId]);

  // ------------------------------------------------------------------
  // Folder Handlers
  // ------------------------------------------------------------------
  function handleFolderSelect(folderId: string | null) {
    setCurrentFolderId(folderId);
  }

  function handleFolderCreate(parentId: string | null) {
    setActiveModal({ type: 'folderCreate', parentId });
  }

  function handleFolderRename(folderId: string, currentName: string) {
    setActiveModal({ type: 'folderRename', folderId, currentName });
  }

  function handleFolderDelete(folderId: string, folderName: string) {
    setActiveModal({ type: 'folderDelete', folderId, folderName });
  }

  async function handleSaveFolderCreate(name: string) {
    if (!classId) return;
    const modal = activeModal;
    if (modal?.type !== 'folderCreate') return;

    await createFolder(classId, name, modal.parentId || undefined);
    setFolderRefreshKey(prev => prev + 1);
    setActiveModal(null);
  }

  async function handleSaveFolderRename(name: string) {
    const modal = activeModal;
    if (modal?.type !== 'folderRename') return;

    await renameFolder(modal.folderId, name);
    setFolderRefreshKey(prev => prev + 1);
    setActiveModal(null);
  }

  async function handleConfirmFolderDelete() {
    const modal = activeModal;
    if (modal?.type !== 'folderDelete') return;

    try {
      await deleteFolder(modal.folderId);
      setFolderRefreshKey(prev => prev + 1);
      // If we deleted the current folder, go back to root
      if (currentFolderId === modal.folderId) {
        setCurrentFolderId(null);
      }
      if (classId) fetchFiles(classId);
      setActiveModal(null);
    } catch (err) {
      setDeleteError('Klasör silinirken bir hata oluştu.');
      setActiveModal(null);
    }
  }

  function handleBreadcrumbNavigate(folderId: string | null) {
    setCurrentFolderId(folderId);
  }

  // ------------------------------------------------------------------
  // Handlers
  // ------------------------------------------------------------------
  function handleDoubleClick(file: FileRecord) {
    switch (getFilePreviewType(file)) {
      case 'image':
        setActiveModal({ type: 'imagePreview', file });
        break;
      case 'video':
        setActiveModal({ type: 'videoPreview', file });
        break;
      case 'audio':
        setActiveModal({ type: 'audioPreview', file });
        break;
      case 'pdf':
        setActiveModal({ type: 'pdfPreview', file });
        break;
      case 'code':
        setActiveModal({ type: 'codeView', file });
        break;
      case 'text':
        setActiveModal({ type: 'textEdit', file });
        break;
      case 'office':
        setActiveModal({ type: 'officePreview', file });
        break;
      default:
        openFileDownload(file);
        break;
    }
  }

  function handleView(file: FileRecord) {
    const previewType = getFilePreviewType(file);
    if (previewType === 'text') {
      setActiveModal({ type: 'textEdit', file });
    } else if (previewType === 'code') {
      setActiveModal({ type: 'codeView', file });
    } else if (previewType === 'video') {
      setActiveModal({ type: 'videoPlay', file });
    } else if (previewType === 'image') {
      setActiveModal({ type: 'imagePreview', file });
    } else if (previewType === 'audio') {
      setActiveModal({ type: 'audioPreview', file });
    } else if (previewType === 'pdf') {
      setActiveModal({ type: 'pdfPreview', file });
    } else if (previewType === 'office') {
      setActiveModal({ type: 'officePreview', file });
    } else {
      openFileDownload(file);
    }
  }

  function handleEdit(file: FileRecord) {
    setActiveModal({ type: 'edit', file });
  }

  function handleDelete(file: FileRecord) {
    setDeleteError(null);
    setActiveModal({ type: 'delete', file });
  }

  async function handleConfirmDelete() {
    if (activeModal?.type !== 'delete') return;
    const fileId = activeModal.file.id;
    try {
      await deleteFile(fileId);
      setActiveModal(null);
    } catch {
      setDeleteError('Dosya silinirken bir hata oluştu.');
      setActiveModal(null);
    }
  }

  async function handleSaveEdit(displayName: string, category: FileCategory) {
    if (activeModal?.type !== 'edit') return;
    await updateFileMetadata(activeModal.file.id, displayName, category);
    setActiveModal(null);
  }

  function handleUploaded(_file: FileRecord) {
    setActiveModal(null);
  }

  async function handleSaveTxtContent(fileId: string, content: string) {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/files/${fileId}/content`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ content }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error ?? `HTTP ${res.status}`);
    }
    if (classId) fetchFiles(classId);
  }

  async function handleCreateTxt(fileName: string, content: string) {
    if (!classId) return;
    const blob = new Blob([content], { type: 'text/plain' });
    const file = new File([blob], `${fileName}.txt`, { type: 'text/plain' });
    const formData = new FormData();
    formData.append('file', file);
    formData.append('category', 'performans');
    formData.append('displayName', fileName);
    // Add folderId if present
    if (currentFolderId) {
      formData.append('folderId', currentFolderId);
    }
    await uploadFile(classId, formData, () => {});
    setActiveModal(null);
  }

  // ------------------------------------------------------------------
  // Render helpers
  // ------------------------------------------------------------------
  if (!classesLoading && !currentClass) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          backgroundColor: '#f7fafc',
        }}
      >
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>🏫</div>
        <h2 style={{ color: '#4a5568', marginBottom: '8px' }}>Sınıf bulunamadı</h2>
        <button
          onClick={() => navigate('/dashboard')}
          style={{
            marginTop: '16px',
            padding: '9px 20px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: '#3182ce',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          ← Sınıflarıma Dön
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#f7fafc',
        padding: '24px',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '28px',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              onClick={() => navigate('/dashboard')}
              style={{
                background: 'none',
                border: '1px solid #cbd5e0',
                borderRadius: '6px',
                padding: '7px 14px',
                fontSize: '14px',
                color: '#4a5568',
                cursor: 'pointer',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              ← Sınıflarım
            </button>
            <h1
              style={{
                margin: 0,
                fontSize: '22px',
                fontWeight: 700,
                color: '#1a1a1a',
              }}
            >
              {classesLoading ? 'Yükleniyor...' : (currentClass?.name ?? '')}
            </h1>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              onClick={() => setActiveModal({ type: 'newTxt' })}
              style={{
                padding: '9px 18px',
                borderRadius: '6px',
                border: '1px solid #68d391',
                backgroundColor: '#f0fff4',
                color: '#276749',
                fontSize: '14px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              + Yeni TXT
            </button>
            <button
              onClick={() => setActiveModal({ type: 'upload' })}
              style={{
                padding: '9px 18px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: '#3182ce',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 500,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              + Dosya Yükle
            </button>
          </div>
        </div>

        {/* Delete error banner */}
        {deleteError && (
          <div
            style={{
              backgroundColor: '#fff5f5',
              border: '1px solid #fed7d7',
              borderRadius: '6px',
              padding: '10px 14px',
              marginBottom: '16px',
              fontSize: '13px',
              color: '#c53030',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            {deleteError}
            <button
              onClick={() => setDeleteError(null)}
              style={{
                background: 'none',
                border: 'none',
                color: '#c53030',
                cursor: 'pointer',
                fontSize: '16px',
                lineHeight: 1,
              }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Main content */}
        <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '20px' }}>
          {/* Left sidebar - Folder Tree */}
          <div>
            {classId && (
              <FolderTree
                key={folderRefreshKey}
                classId={classId}
                currentFolderId={currentFolderId}
                onFolderSelect={handleFolderSelect}
                onFolderCreate={handleFolderCreate}
                onFolderRename={handleFolderRename}
                onFolderDelete={handleFolderDelete}
              />
            )}
          </div>

          {/* Right content - Breadcrumb and Files */}
          <div>
            {/* Breadcrumb */}
            {currentFolderId !== null && (
              <div style={{ marginBottom: '16px' }}>
                <Breadcrumb
                  path={breadcrumbPath}
                  onNavigate={handleBreadcrumbNavigate}
                />
              </div>
            )}

            {/* Files */}
            {filesLoading ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '60px',
                  color: '#a0aec0',
                  fontSize: '15px',
                }}
              >
                Dosyalar yükleniyor...
              </div>
            ) : filesError ? (
              <div
                style={{
                  backgroundColor: '#fff5f5',
                  border: '1px solid #fed7d7',
                  borderRadius: '8px',
                  padding: '20px',
                  textAlign: 'center',
                  color: '#c53030',
                  fontSize: '14px',
                }}
              >
                {filesError}
              </div>
            ) : (
              <FileList
                files={files.filter(f => (f.folderId ?? null) === currentFolderId)}
                onView={handleView}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onDoubleClick={handleDoubleClick}
              />
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      {activeModal?.type === 'upload' && classId && (
        <FileUploadModal
          classId={classId}
          folderId={currentFolderId}
          onClose={() => setActiveModal(null)}
          onUploaded={handleUploaded}
          onUpload={uploadFile}
        />
      )}

      {activeModal?.type === 'edit' && (
        <FileEditModal
          file={activeModal.file}
          onSave={handleSaveEdit}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'delete' && (
        <ConfirmDialog
          title="Dosyayı Sil"
          message={`"${activeModal.file.displayName}" dosyasını kalıcı olarak silmek istediğinize emin misiniz?`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'codeView' && (
        <CodeViewer
          file={activeModal.file}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'videoPlay' && (
        <VideoPlayer
          file={activeModal.file}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'textEdit' && (
        <TextEditorEdit
          file={activeModal.file}
          onSave={handleSaveTxtContent}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'newTxt' && classId && (
        <TextEditorCreate
          classId={classId}
          onCreated={handleCreateTxt}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'imagePreview' && (
        <ImagePreviewModal
          isOpen={true}
          onClose={() => setActiveModal(null)}
          imageUrl={`${API_BASE_URL}/files/${activeModal.file.id}/download`}
          fileName={activeModal.file.displayName}
        />
      )}

      {activeModal?.type === 'videoPreview' && (
        <VideoPreviewModal
          isOpen={true}
          onClose={() => setActiveModal(null)}
          videoUrl={`${API_BASE_URL}/files/${activeModal.file.id}/download`}
          fileName={activeModal.file.displayName}
        />
      )}

      {activeModal?.type === 'pdfPreview' && (
        <PdfPreviewModal
          isOpen={true}
          onClose={() => setActiveModal(null)}
          pdfUrl={`${API_BASE_URL}/files/${activeModal.file.id}/download`}
          fileName={activeModal.file.displayName}
        />
      )}

      {activeModal?.type === 'audioPreview' && (
        <AudioPreviewModal
          isOpen={true}
          onClose={() => setActiveModal(null)}
          audioUrl={`${API_BASE_URL}/files/${activeModal.file.id}/download`}
          fileName={activeModal.file.displayName}
        />
      )}

      {activeModal?.type === 'officePreview' && (
        <OfficePreviewModal
          isOpen={true}
          onClose={() => setActiveModal(null)}
          file={activeModal.file}
        />
      )}

      {/* Folder Modals */}
      {activeModal?.type === 'folderCreate' && (
        <FolderModal
          isOpen={true}
          mode="create"
          onSave={handleSaveFolderCreate}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'folderRename' && (
        <FolderModal
          isOpen={true}
          mode="rename"
          initialName={activeModal.currentName}
          onSave={handleSaveFolderRename}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'folderDelete' && (
        <ConfirmDialog
          title="Klasörü Sil"
          message={`"${activeModal.folderName}" klasörünü ve içindeki tüm dosya ve alt klasörleri kalıcı olarak silmek istediğinize emin misiniz?`}
          onConfirm={handleConfirmFolderDelete}
          onCancel={() => setActiveModal(null)}
        />
      )}
    </div>
  );
};

export default ClassPage;
