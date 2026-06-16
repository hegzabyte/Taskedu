import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { get } from '../lib/api';
import { API_BASE_URL } from '../constants';
import type { FileRecord } from '../types';
import { getFilePreviewType, openFileDownload } from '../lib/filePreview';
import CodeViewer from '../components/CodeViewer';
import ImagePreviewModal from '../components/ImagePreviewModal';
import VideoPreviewModal from '../components/VideoPreviewModal';
import PdfPreviewModal from '../components/PdfPreviewModal';
import AudioPreviewModal from '../components/AudioPreviewModal';
import OfficePreviewModal from '../components/OfficePreviewModal';

interface TeacherSection {
  classId: string;
  sectionName: string;
  sectionFolderId: string | null;
}

interface TeacherSubject {
  subjectId: string;
  subjectName: string;
  subjectFolderId: string;
}

interface StudentFolder {
  studentId: string;
  studentName: string;
  studentFolderId: string;
}

type ViewLevel = 'sections' | 'subjects' | 'students' | 'files';

type PreviewModal =
  | { type: 'codeView'; file: FileRecord }
  | { type: 'imagePreview'; file: FileRecord }
  | { type: 'videoPreview'; file: FileRecord }
  | { type: 'pdfPreview'; file: FileRecord }
  | { type: 'audioPreview'; file: FileRecord }
  | { type: 'officePreview'; file: FileRecord };

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(ext: string): string {
  const e = ext.toLowerCase().replace(/^\./, '');
  if (['jpg','jpeg','png','gif','bmp','webp'].includes(e)) return '🖼️';
  if (['mp4','avi','mov'].includes(e)) return '🎬';
  if (['mp3','wav','ogg','m4a'].includes(e)) return '🎵';
  if (e === 'pdf') return '📄';
  if (['js','ts','py','java','c','cpp','cs','html','css','json','xml','ino'].includes(e)) return '💻';
  if (['docx','doc','xls','xlsx','ppt','pptx'].includes(e)) return '📝';
  if (e === 'txt') return '📃';
  return '📎';
}

const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth();

  const [sections, setSections] = useState<TeacherSection[]>([]);
  const [subjects, setSubjects] = useState<TeacherSubject[]>([]);
  const [students, setStudents] = useState<StudentFolder[]>([]);
  const [files, setFiles] = useState<FileRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [contentLoading, setContentLoading] = useState(false);

  const [level, setLevel] = useState<ViewLevel>('sections');
  const [selectedSection, setSelectedSection] = useState<TeacherSection | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<TeacherSubject | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentFolder | null>(null);

  const [previewModal, setPreviewModal] = useState<PreviewModal | null>(null);

  useEffect(() => {
    get<TeacherSection[]>('/teacher/sections')
      .then(setSections)
      .catch(() => setSections([]))
      .finally(() => setLoading(false));
  }, []);

  const loadSubjects = useCallback(async (section: TeacherSection) => {
    setContentLoading(true);
    try {
      const list = await get<TeacherSubject[]>(`/teacher/sections/${section.classId}/subjects`);
      setSubjects(list);
    } catch {
      setSubjects([]);
    } finally {
      setContentLoading(false);
    }
  }, []);

  const loadStudents = useCallback(async (subject: TeacherSubject) => {
    setContentLoading(true);
    try {
      const list = await get<StudentFolder[]>(`/teacher/subjects/${subject.subjectFolderId}/students`);
      setStudents(list);
    } catch {
      setStudents([]);
    } finally {
      setContentLoading(false);
    }
  }, []);

  const loadFiles = useCallback(async (student: StudentFolder) => {
    setContentLoading(true);
    try {
      const list = await get<FileRecord[]>(`/folders/${student.studentFolderId}/files`);
      setFiles(list);
    } catch {
      setFiles([]);
    } finally {
      setContentLoading(false);
    }
  }, []);

  const handleSelectSection = (section: TeacherSection) => {
    setSelectedSection(section);
    setSelectedSubject(null);
    setSelectedStudent(null);
    setLevel('subjects');
    loadSubjects(section);
  };

  const handleSelectSubject = (subject: TeacherSubject) => {
    setSelectedSubject(subject);
    setSelectedStudent(null);
    setLevel('students');
    loadStudents(subject);
  };

  const handleSelectStudent = (student: StudentFolder) => {
    setSelectedStudent(student);
    setLevel('files');
    loadFiles(student);
  };

  const goBack = () => {
    if (level === 'files') {
      setLevel('students');
      setSelectedStudent(null);
    } else if (level === 'students') {
      setLevel('subjects');
      setSelectedSubject(null);
    } else if (level === 'subjects') {
      setLevel('sections');
      setSelectedSection(null);
    }
  };

  function handlePreview(file: FileRecord) {
    const type = getFilePreviewType(file);
    switch (type) {
      case 'image': setPreviewModal({ type: 'imagePreview', file }); break;
      case 'video': setPreviewModal({ type: 'videoPreview', file }); break;
      case 'audio': setPreviewModal({ type: 'audioPreview', file }); break;
      case 'pdf':   setPreviewModal({ type: 'pdfPreview', file });   break;
      case 'code':  setPreviewModal({ type: 'codeView', file });     break;
      case 'office': setPreviewModal({ type: 'officePreview', file }); break;
      case 'text':  setPreviewModal({ type: 'codeView', file });     break;
      default: openFileDownload(file); break;
    }
  }

  const breadcrumb = [
    selectedSection?.sectionName,
    selectedSubject?.subjectName,
    selectedStudent?.studentName,
  ].filter(Boolean).join(' › ');

  const displayName = user?.fullName ?? 'Öğretmen';

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f7fafc', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <header style={{ backgroundColor: '#fff', borderBottom: '1px solid #e2e8f0', padding: '0 24px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
        <span style={{ fontWeight: 700, fontSize: '18px', color: '#2d3748' }}>📚 Öğretmen Paneli</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <span style={{ fontSize: '14px', color: '#4a5568' }}>{displayName}</span>
          <button onClick={logout} style={{ padding: '7px 16px', borderRadius: '6px', border: '1px solid #cbd5e0', backgroundColor: '#fff', color: '#4a5568', fontSize: '14px', cursor: 'pointer' }}>
            Çıkış Yap
          </button>
        </div>
      </header>

      <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
        <h1 style={{ margin: '0 0 8px', fontSize: '24px', fontWeight: 700, color: '#1a202c' }}>
          Hoş geldiniz, {displayName} 👋
        </h1>
        <p style={{ margin: '0 0 24px', color: '#718096', fontSize: '15px' }}>
          Şube → Ders → Öğrenci klasörlerine göz atın ve ödevleri indirin.
        </p>

        {level !== 'sections' && (
          <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button onClick={goBack} style={{ padding: '6px 14px', borderRadius: '6px', border: '1px solid #cbd5e0', backgroundColor: '#fff', cursor: 'pointer', fontSize: '13px' }}>
              ← Geri
            </button>
            <span style={{ fontSize: '14px', color: '#4a5568' }}>{breadcrumb}</span>
          </div>
        )}

        {loading ? (
          <p style={{ color: '#718096' }}>Yükleniyor...</p>
        ) : contentLoading ? (
          <p style={{ color: '#718096' }}>Yükleniyor...</p>
        ) : level === 'sections' ? (
          sections.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: '#a0aec0' }}>
              <div style={{ fontSize: '48px', marginBottom: '12px' }}>🏫</div>
              <p>Henüz şube atanmamış. Kayıt sırasında şube ve ders seçtiyseniz burada görünür.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
              {sections.map((s) => (
                <button
                  key={s.classId}
                  onClick={() => handleSelectSection(s)}
                  style={{ padding: '20px', borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#fff', cursor: 'pointer', textAlign: 'left', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}
                >
                  <div style={{ fontSize: '28px', marginBottom: '8px' }}>📁</div>
                  <div style={{ fontWeight: 600, fontSize: '16px', color: '#2d3748' }}>{s.sectionName}</div>
                  <div style={{ fontSize: '12px', color: '#718096', marginTop: '4px' }}>Şube klasörü</div>
                </button>
              ))}
            </div>
          )
        ) : level === 'subjects' ? (
          subjects.length === 0 ? (
            <p style={{ color: '#718096' }}>Bu şubede ders klasörünüz yok.</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '12px' }}>
              {subjects.map((s) => (
                <button
                  key={s.subjectFolderId}
                  onClick={() => handleSelectSubject(s)}
                  style={{ padding: '18px', borderRadius: '10px', border: '1px solid #bee3f8', backgroundColor: '#fff', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ fontSize: '24px', marginBottom: '6px' }}>📖</div>
                  <div style={{ fontWeight: 600, color: '#2b6cb0' }}>{s.subjectName}</div>
                </button>
              ))}
            </div>
          )
        ) : level === 'students' ? (
          students.length === 0 ? (
            <p style={{ color: '#718096' }}>Bu derste henüz kayıtlı öğrenci yok.</p>
          ) : (
            <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
              {students.map((st) => (
                <button
                  key={st.studentFolderId}
                  onClick={() => handleSelectStudent(st)}
                  style={{ display: 'block', width: '100%', padding: '14px 18px', textAlign: 'left', border: 'none', borderBottom: '1px solid #f0f0f0', backgroundColor: '#fff', cursor: 'pointer', fontSize: '14px' }}
                >
                  👤 {st.studentName}
                </button>
              ))}
            </div>
          )
        ) : (
          /* Dosya listesi */
          <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
            <div style={{ padding: '12px 18px', backgroundColor: '#f7fafc', borderBottom: '1px solid #e2e8f0', fontWeight: 600, color: '#4a5568' }}>
              {selectedStudent?.studentName} — Yüklenen Dosyalar
            </div>
            {files.length === 0 ? (
              <p style={{ padding: '24px', color: '#a0aec0', textAlign: 'center' }}>Henüz dosya yüklenmemiş.</p>
            ) : (
              <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {files.map((file) => {
                  const previewType = getFilePreviewType(file);
                  const canPreview = previewType !== 'download';
                  return (
                    <div
                      key={file.id}
                      onDoubleClick={() => handlePreview(file)}
                      title="Görüntülemek için çift tıklayın veya Görüntüle butonunu kullanın"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        cursor: 'default',
                        backgroundColor: '#fff',
                        transition: 'background-color 0.15s',
                      }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.backgroundColor = '#f7fafc'; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.backgroundColor = '#fff'; }}
                    >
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
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                        {canPreview && (
                          <button
                            onClick={() => handlePreview(file)}
                            style={{ padding: '5px 12px', borderRadius: '5px', border: '1px solid #bee3f8', backgroundColor: '#ebf8ff', color: '#2b6cb0', fontSize: '12px', cursor: 'pointer', fontWeight: 500, whiteSpace: 'nowrap' }}
                          >
                            Görüntüle
                          </button>
                        )}
                        <button
                          onClick={() => openFileDownload(file)}
                          style={{ padding: '5px 12px', borderRadius: '5px', border: '1px solid #c6f6d5', backgroundColor: '#f0fff4', color: '#276749', fontSize: '12px', cursor: 'pointer', fontWeight: 500, whiteSpace: 'nowrap' }}
                        >
                          İndir
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Preview Modals */}
      {previewModal?.type === 'codeView' && (
        <CodeViewer file={previewModal.file} onClose={() => setPreviewModal(null)} />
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
      {previewModal?.type === 'officePreview' && (
        <OfficePreviewModal
          isOpen={true}
          onClose={() => setPreviewModal(null)}
          file={previewModal.file}
        />
      )}
    </div>
  );
};

export default DashboardPage;
