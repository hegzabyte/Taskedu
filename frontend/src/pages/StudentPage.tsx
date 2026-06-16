import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { get } from '../lib/api';
import { API_BASE_URL } from '../constants';
import type { FileRecord } from '../types';
import CodeViewer from '../components/CodeViewer';
import ImagePreviewModal from '../components/ImagePreviewModal';
import VideoPreviewModal from '../components/VideoPreviewModal';
import PdfPreviewModal from '../components/PdfPreviewModal';
import AudioPreviewModal from '../components/AudioPreviewModal';
import { TextEditorEdit } from '../components/TextEditor';
import { getFileDownloadUrl, getFilePreviewType, openFileDownload } from '../lib/filePreview';

interface StudentSubject {
  subjectName: string;
  subjectFolderId: string;
  studentFolderId: string;
  sectionName: string;
}

interface SectionInfo {
  sectionName: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getToken(): string | null {
  return localStorage.getItem('token');
}

function getFileIcon(ext: string): string {
  const e = ext.toLowerCase();
  const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp']);
  const VIDEO_EXTS = new Set(['.mp4', '.avi', '.mov']);
  const AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a']);
  const CODE_EXTS = new Set(['.js', '.ts', '.py', '.java', '.c', '.cpp', '.cs', '.html', '.css', '.json', '.xml', '.ino']);
  const OFFICE_EXTS = new Set(['.docx', '.doc', '.xls', '.xlsx', '.ppt', '.pptx']);
  if (IMAGE_EXTS.has(e)) return '🖼️';
  if (VIDEO_EXTS.has(e)) return '🎬';
  if (AUDIO_EXTS.has(e)) return '🎵';
  if (e === '.pdf') return '📄';
  if (CODE_EXTS.has(e)) return '💻';
  if (OFFICE_EXTS.has(e)) return '📝';
  if (e === '.txt') return '📃';
  return '📎';
}

type StudentPreviewModal =
  | { type: 'codeView'; file: FileRecord }
  | { type: 'textEdit'; file: FileRecord }
  | { type: 'imagePreview'; file: FileRecord }
  | { type: 'videoPreview'; file: FileRecord }
  | { type: 'pdfPreview'; file: FileRecord }
  | { type: 'audioPreview'; file: FileRecord };

const StudentPage: React.FC = () => {
  const { user, logout } = useAuth();

  const [section, setSection] = useState<SectionInfo | null>(null);
  const [subjects, setSubjects] = useState<StudentSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSubject, setSelectedSubject] = useState<StudentSubject | null>(null);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadCategory, setUploadCategory] = useState<'performans' | 'proje'>('performans');
  const [uploadDisplayName, setUploadDisplayName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [previewModal, setPreviewModal] = useState<StudentPreviewModal | null>(null);
  const [hoveredFileId, setHoveredFileId] = useState<string | null>(null);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [deleteConfirmFile, setDeleteConfirmFile] = useState<FileRecord | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadSubjects = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [sectionData, subjectList] = await Promise.all([
        get<SectionInfo>('/student/section').catch(() => null),
        get<StudentSubject[]>('/student/subjects'),
      ]);
      setSection(sectionData);
      setSubjects(subjectList);
      setSelectedSubject((prev) => {
        if (prev && subjectList.some((s) => s.subjectFolderId === prev.subjectFolderId)) {
          return prev;
        }
        return subjectList[0] ?? null;
      });
    } catch {
      if (!silent) setSubjects([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubjects();
    const interval = setInterval(() => loadSubjects(true), 15000);
    const onFocus = () => loadSubjects(true);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadSubjects]);

  const loadFiles = useCallback(async (subject: StudentSubject) => {
    setFilesLoading(true);
    try {
      const f = await get<FileRecord[]>(`/folders/${subject.subjectFolderId}/files`);
      setFiles(f);
    } catch {
      setFiles([]);
    } finally {
      setFilesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedSubject) {
      setUploadError(null);
      setUploadSuccess(false);
      loadFiles(selectedSubject);
    }
  }, [selectedSubject, loadFiles]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || !selectedSubject) return;
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(false);

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('category', uploadCategory);
    formData.append('displayName', uploadDisplayName || uploadFile.name);

    try {
      const token = getToken();
      const res = await fetch(`${API_BASE_URL}/folders/${selectedSubject.subjectFolderId}/files`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Yükleme başarısız' }));
        throw new Error(err.error || 'Yükleme başarısız');
      }
      setUploadSuccess(true);
      setUploadFile(null);
      setUploadDisplayName('');
      loadFiles(selectedSubject);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Hata oluştu');
    } finally {
      setUploading(false);
    }
  };

  // Task 6.3: handleFileDoubleClick with 'office' case added
  function handleFileDoubleClick(file: FileRecord) {
    switch (getFilePreviewType(file)) {
      case 'image':
        setPreviewModal({ type: 'imagePreview', file });
        break;
      case 'video':
        setPreviewModal({ type: 'videoPreview', file });
        break;
      case 'audio':
        setPreviewModal({ type: 'audioPreview', file });
        break;
      case 'pdf':
        setPreviewModal({ type: 'pdfPreview', file });
        break;
      case 'code':
        setPreviewModal({ type: 'codeView', file });
        break;
      case 'text':
        setPreviewModal({ type: 'textEdit', file });
        break;
      case 'office':
        // Google Docs Viewer kimlik doğrulama gerektiren URL'lere erişemez; direkt indir
        openFileDownload(file);
        break;
      default:
        openFileDownload(file);
        break;
    }
  }

  async function handleDeleteFile(file: FileRecord) {
    setDeletingFileId(file.id);
    setDeleteError(null);
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE_URL}/files/${file.id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok && res.status !== 204) {
        const err = await res.json().catch(() => ({ error: 'Silme başarısız' }));
        throw new Error(err.error || 'Silme başarısız');
      }
      if (selectedSubject) loadFiles(selectedSubject);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Hata oluştu');
    } finally {
      setDeletingFileId(null);
      setDeleteConfirmFile(null);
    }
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
    if (selectedSubject) loadFiles(selectedSubject);
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f7fafc', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <header style={{ backgroundColor: '#fff', borderBottom: '1px solid #e2e8f0', padding: '0 24px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
        <span style={{ fontWeight: 700, fontSize: '18px', color: '#2d3748' }}>
          📚 {section?.sectionName ?? 'Derslerim'}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {user && <span style={{ fontSize: '14px', color: '#4a5568' }}>{user.fullName}</span>}
          <button onClick={logout} style={{ padding: '7px 16px', borderRadius: '6px', border: '1px solid #cbd5e0', backgroundColor: '#fff', color: '#4a5568', fontSize: '14px', cursor: 'pointer' }}>
            Çıkış Yap
          </button>
        </div>
      </header>

      <main style={{ maxWidth: '1000px', margin: '0 auto', padding: '32px 24px' }}>
        <h1 style={{ margin: '0 0 8px', fontSize: '22px', fontWeight: 700, color: '#1a202c' }}>
          Hoş geldiniz, {user?.fullName ?? 'Öğrenci'} 👋
        </h1>
        {section && (
          <p style={{ margin: '0 0 24px', color: '#718096', fontSize: '15px' }}>
            Şubeniz: <strong>{section.sectionName}</strong>
          </p>
        )}

        {loading ? (
          <p style={{ color: '#718096' }}>Dersler yükleniyor...</p>
        ) : subjects.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: '#a0aec0' }}>
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>📂</div>
            <p style={{ fontSize: '16px', fontWeight: 500, color: '#718096' }}>Henüz ders klasörünüz yok.</p>
            <p style={{ fontSize: '14px' }}>Öğretmeniniz şubenize ders açtığında burada görünecek.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: '24px', alignItems: 'start' }}>
            <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
              <div style={{ padding: '12px 16px', backgroundColor: '#f7fafc', borderBottom: '1px solid #e2e8f0', fontSize: '12px', fontWeight: 600, color: '#718096', textTransform: 'uppercase' }}>
                {section?.sectionName ?? 'Dersler'}
              </div>
              {subjects.map((s) => (
                <button
                  key={s.subjectFolderId}
                  onClick={() => setSelectedSubject(s)}
                  style={{
                    display: 'block', width: '100%', padding: '10px 16px', textAlign: 'left',
                    border: 'none', borderBottom: '1px solid #f0f0f0', cursor: 'pointer',
                    backgroundColor: selectedSubject?.subjectFolderId === s.subjectFolderId ? '#ebf4ff' : '#fff',
                    color: selectedSubject?.subjectFolderId === s.subjectFolderId ? '#2b6cb0' : '#2d3748',
                    fontSize: '14px', fontWeight: selectedSubject?.subjectFolderId === s.subjectFolderId ? 600 : 400,
                  }}
                >
                  📖 {s.subjectName}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Upload form */}
              <div style={{ backgroundColor: '#fff', border: '1px solid #bee3f8', borderRadius: '10px', padding: '20px' }}>
                <h3 style={{ margin: '0 0 14px', fontSize: '15px', color: '#2b6cb0' }}>
                  📤 {selectedSubject?.subjectName ?? ''} — Ödev Yükle
                </h3>
                <form onSubmit={handleUpload}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <input type="file" onChange={(e) => { setUploadFile(e.target.files?.[0] ?? null); setUploadSuccess(false); }} disabled={uploading} />
                    <input type="text" placeholder="Dosya adı (opsiyonel)" value={uploadDisplayName} onChange={(e) => setUploadDisplayName(e.target.value)} style={{ padding: '8px 12px', border: '1px solid #cbd5e0', borderRadius: '6px', fontSize: '14px' }} disabled={uploading} />
                    <select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value as 'performans' | 'proje')} style={{ padding: '8px 12px', border: '1px solid #cbd5e0', borderRadius: '6px', fontSize: '14px' }} disabled={uploading}>
                      <option value="performans">Performans Ödevi</option>
                      <option value="proje">Proje Ödevi</option>
                    </select>
                    <button type="submit" disabled={!uploadFile || uploading} style={{ padding: '9px 20px', border: 'none', borderRadius: '6px', backgroundColor: !uploadFile || uploading ? '#90cdf4' : '#3182ce', color: '#fff', fontSize: '14px', fontWeight: 600, cursor: !uploadFile || uploading ? 'not-allowed' : 'pointer', alignSelf: 'flex-start' }}>
                      {uploading ? 'Yükleniyor...' : 'Yükle'}
                    </button>
                  </div>
                  {uploadError && <p style={{ margin: '8px 0 0', color: '#c53030', fontSize: '13px' }}>{uploadError}</p>}
                  {uploadSuccess && <p style={{ margin: '8px 0 0', color: '#276749', fontSize: '13px' }}>✓ Dosya başarıyla yüklendi.</p>}
                </form>
              </div>

              {/* File list — card-based layout (Task 6.4) */}
              <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
                <div style={{ padding: '12px 16px', backgroundColor: '#f7fafc', borderBottom: '1px solid #e2e8f0', fontSize: '13px', fontWeight: 600, color: '#4a5568' }}>
                  Yüklediğim Dosyalar {files.length > 0 && `(${files.length})`}
                </div>
                {deleteError && (
                  <div style={{ padding: '8px 16px', backgroundColor: '#fff5f5', borderBottom: '1px solid #fed7d7', fontSize: '13px', color: '#c53030' }}>
                    {deleteError}
                    <button onClick={() => setDeleteError(null)} style={{ marginLeft: '8px', background: 'none', border: 'none', color: '#c53030', cursor: 'pointer', fontSize: '14px' }}>✕</button>
                  </div>
                )}
                {filesLoading ? (
                  <p style={{ padding: '20px 16px', color: '#718096' }}>Yükleniyor...</p>
                ) : files.length === 0 ? (
                  /* Task 6.5: Empty state with icon and message */
                  <div style={{ padding: '40px 16px', textAlign: 'center', color: '#a0aec0' }}>
                    <div style={{ fontSize: '40px', marginBottom: '10px' }}>📭</div>
                    <p style={{ margin: 0, fontSize: '15px', fontWeight: 500, color: '#718096' }}>Henüz dosya yüklenmedi.</p>
                    <p style={{ margin: '6px 0 0', fontSize: '13px' }}>Yukarıdaki formu kullanarak ödevinizi yükleyebilirsiniz.</p>
                  </div>
                ) : (
                  /* Task 6.4: Card-based layout instead of table */
                  <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {files.map((file) => (
                      <div
                        key={file.id}
                        onDoubleClick={() => handleFileDoubleClick(file)}
                        onMouseEnter={() => setHoveredFileId(file.id)}
                        onMouseLeave={() => setHoveredFileId(null)}
                        title="Görüntülemek için çift tıklayın"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px 16px',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                          cursor: 'pointer',
                          backgroundColor: hoveredFileId === file.id ? '#f0f7ff' : '#fff',
                          transition: 'background-color 0.15s',
                        }}
                      >
                        {/* Task 6.6: File metadata — name, size, category badge, upload date */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                          <span style={{ fontSize: '22px', flexShrink: 0 }}>{getFileIcon(file.fileExtension)}</span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '14px', fontWeight: 600, color: '#2d3748', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {file.displayName}{file.fileExtension}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '3px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '12px', color: '#718096' }}>{formatBytes(file.sizeBytes)}</span>
                              <span style={{ padding: '1px 7px', borderRadius: '10px', fontSize: '11px', backgroundColor: '#ebf8ff', color: '#2b6cb0', fontWeight: 500 }}>
                                {file.category}
                              </span>
                              <span style={{ fontSize: '12px', color: '#a0aec0' }}>{formatDate(file.uploadedAt)}</span>
                            </div>
                          </div>
                        </div>
                        {/* İndir ve Sil butonları */}
                        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                          <a
                            href={getFileDownloadUrl(file.id)}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            style={{ padding: '5px 12px', borderRadius: '5px', backgroundColor: '#f7fafc', color: '#4a5568', fontSize: '12px', textDecoration: 'none', border: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}
                          >
                            İndir
                          </a>
                          <button
                            onClick={(e) => { e.stopPropagation(); setDeleteConfirmFile(file); }}
                            disabled={deletingFileId === file.id}
                            style={{ padding: '5px 10px', borderRadius: '5px', backgroundColor: '#fff5f5', color: '#c53030', fontSize: '12px', border: '1px solid #fed7d7', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          >
                            {deletingFileId === file.id ? '...' : 'Sil'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {deleteConfirmFile && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}>
          <div style={{ backgroundColor: '#fff', borderRadius: '10px', padding: '24px', maxWidth: '380px', width: '90%', boxShadow: '0 10px 40px rgba(0,0,0,0.2)' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: '16px', color: '#1a202c' }}>Dosyayı Sil</h3>
            <p style={{ margin: '0 0 20px', fontSize: '14px', color: '#4a5568' }}>
              <strong>{deleteConfirmFile.displayName}{deleteConfirmFile.fileExtension}</strong> dosyasını kalıcı olarak silmek istediğinize emin misiniz?
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button onClick={() => setDeleteConfirmFile(null)} style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #cbd5e0', backgroundColor: '#fff', color: '#4a5568', fontSize: '14px', cursor: 'pointer' }}>İptal</button>
              <button onClick={() => handleDeleteFile(deleteConfirmFile)} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: '#e53e3e', color: '#fff', fontSize: '14px', cursor: 'pointer' }}>Sil</button>
            </div>
          </div>
        </div>
      )}

      {previewModal?.type === 'codeView' && (
        <CodeViewer file={previewModal.file} onClose={() => setPreviewModal(null)} />
      )}

      {previewModal?.type === 'textEdit' && (
        <TextEditorEdit
          file={previewModal.file}
          onSave={handleSaveTxtContent}
          onClose={() => setPreviewModal(null)}
        />
      )}

      {previewModal?.type === 'imagePreview' && (
        <ImagePreviewModal
          isOpen={true}
          onClose={() => setPreviewModal(null)}
          imageUrl={`${API_BASE_URL}/files/${previewModal.file.id}/download`}
          fileName={previewModal.file.displayName}
        />
      )}

      {previewModal?.type === 'videoPreview' && (
        <VideoPreviewModal
          isOpen={true}
          onClose={() => setPreviewModal(null)}
          videoUrl={`${API_BASE_URL}/files/${previewModal.file.id}/download`}
          fileName={previewModal.file.displayName}
        />
      )}

      {previewModal?.type === 'pdfPreview' && (
        <PdfPreviewModal
          isOpen={true}
          onClose={() => setPreviewModal(null)}
          pdfUrl={`${API_BASE_URL}/files/${previewModal.file.id}/download`}
          fileName={previewModal.file.displayName}
        />
      )}

      {previewModal?.type === 'audioPreview' && (
        <AudioPreviewModal
          isOpen={true}
          onClose={() => setPreviewModal(null)}
          audioUrl={`${API_BASE_URL}/files/${previewModal.file.id}/download`}
          fileName={previewModal.file.displayName}
        />
      )}
    </div>
  );
};

export default StudentPage;
