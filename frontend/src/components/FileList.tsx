import React, { useState, useMemo } from 'react';
import type { FileRecord, FileListQuery, Folder } from '../types';
import { FILE_CATEGORIES, CODE_EXTENSIONS, VIDEO_EXTENSIONS } from '../constants';
import { getFilePreviewType, openFileDownload } from '../lib/filePreview';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp']);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.m4a']);
const OFFICE_EXTENSIONS = new Set(['.docx', '.doc', '.xls', '.xlsx', '.ppt', '.pptx']);

function getFileIcon(ext: string): string {
  const e = ext.toLowerCase();
  if (IMAGE_EXTENSIONS.has(e)) return '🖼️';
  if (VIDEO_EXTENSIONS.has(e)) return '🎬';
  if (AUDIO_EXTENSIONS.has(e)) return '🎵';
  if (e === '.pdf') return '📄';
  if (CODE_EXTENSIONS.has(e)) return '💻';
  if (OFFICE_EXTENSIONS.has(e)) return '📝';
  if (e === '.txt') return '📃';
  return '📎';
}

export interface FileListProps {
  files: FileRecord[];
  onView: (file: FileRecord) => void;
  onEdit: (file: FileRecord) => void;
  onDelete: (file: FileRecord) => void;
  onDoubleClick?: (file: FileRecord) => void;
  currentFolderId?: string | null;
  onMove?: (fileId: string, targetFolderId: string | null) => void;
  folders?: Folder[];
}

type SortField = FileListQuery['sortBy'];
type SortOrder = 'asc' | 'desc';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('tr-TR', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function getCategoryLabel(category: string): string {
  const found = FILE_CATEGORIES.find((c) => c.value === category);
  return found ? found.label : category;
}

function isPreviewable(file: FileRecord): boolean {
  return getFilePreviewType(file) !== 'download';
}

function getCategoryBadgeStyle(category: string): React.CSSProperties {
  if (category === 'performans') {
    return {
      backgroundColor: '#ebf8ff',
      color: '#2b6cb0',
      border: '1px solid #bee3f8',
    };
  }
  return {
    backgroundColor: '#f0fff4',
    color: '#276749',
    border: '1px solid #9ae6b4',
  };
}

const FileList: React.FC<FileListProps> = ({ 
  files, 
  onView, 
  onEdit, 
  onDelete, 
  onDoubleClick,
  currentFolderId,
  onMove,
  folders = []
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('uploadedAt');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [moveDialogFile, setMoveDialogFile] = useState<FileRecord | null>(null);
  const [selectedTargetFolderId, setSelectedTargetFolderId] = useState<string | null>(null);

  // Filter files based on currentFolderId
  const folderFilteredFiles = useMemo(() => {
    return files.filter(file => {
      // If currentFolderId is provided, only show files in that folder
      // If currentFolderId is null/undefined, show files at root level (folderId === null)
      if (currentFolderId === undefined) {
        // No folder filtering, show all files
        return true;
      }
      return file.folderId === currentFolderId;
    });
  }, [files, currentFolderId]);

  const filtered = useMemo(() => {
    let result = [...folderFilteredFiles];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((f) => f.displayName.toLowerCase().includes(q));
    }

    result.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'displayName') {
        cmp = a.displayName.localeCompare(b.displayName, 'tr');
      } else if (sortBy === 'category') {
        cmp = a.category.localeCompare(b.category, 'tr');
      } else {
        // uploadedAt
        cmp = new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime();
      }
      return sortOrder === 'asc' ? cmp : -cmp;
    });

    return result;
  }, [folderFilteredFiles, search, sortBy, sortOrder]);

  function handleSortClick(field: SortField) {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  }

  function handleMoveClick(file: FileRecord) {
    setMoveDialogFile(file);
    setSelectedTargetFolderId(null);
  }

  function handleMoveConfirm() {
    if (moveDialogFile && onMove) {
      onMove(moveDialogFile.id, selectedTargetFolderId);
      setMoveDialogFile(null);
      setSelectedTargetFolderId(null);
    }
  }

  function handleMoveCancel() {
    setMoveDialogFile(null);
    setSelectedTargetFolderId(null);
  }

  // Build folder tree for move dialog
  const folderOptions = useMemo(() => {
    const options: Array<{ id: string | null; name: string; disabled: boolean }> = [
      { id: null, name: '📁 Root (Sınıf Ana Dizini)', disabled: currentFolderId === null }
    ];
    
    folders.forEach(folder => {
      // Disable current folder since file is already there
      const disabled = folder.id === currentFolderId;
      options.push({
        id: folder.id,
        name: `📁 ${folder.name}`,
        disabled
      });
    });
    
    return options;
  }, [folders, currentFolderId]);

  function SortIndicator({ field }: { field: SortField }) {
    if (sortBy !== field) return <span style={{ color: '#cbd5e0', marginLeft: 4 }}>↕</span>;
    return (
      <span style={{ color: '#3182ce', marginLeft: 4 }}>
        {sortOrder === 'asc' ? '↑' : '↓'}
      </span>
    );
  }

  const thStyle: React.CSSProperties = {
    padding: '10px 12px',
    textAlign: 'left',
    fontSize: '12px',
    fontWeight: 600,
    color: '#4a5568',
    backgroundColor: '#f7fafc',
    borderBottom: '1px solid #e2e8f0',
    whiteSpace: 'nowrap',
    userSelect: 'none',
  };

  const tdStyle: React.CSSProperties = {
    padding: '10px 12px',
    fontSize: '14px',
    color: '#2d3748',
    borderBottom: '1px solid #edf2f7',
    verticalAlign: 'middle',
  };

  return (
    <div>
      {/* Move Dialog Modal */}
      {moveDialogFile && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={handleMoveCancel}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              padding: '24px',
              maxWidth: '500px',
              width: '90%',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', color: '#2d3748' }}>
              Dosyayı Taşı
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '14px', color: '#718096' }}>
              <strong>{moveDialogFile.displayName}</strong> dosyasını nereye taşımak istersiniz?
            </p>
            
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#4a5568', fontWeight: 500 }}>
                Hedef Klasör:
              </label>
              <select
                value={selectedTargetFolderId ?? ''}
                onChange={(e) => setSelectedTargetFolderId(e.target.value || null)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e0',
                  fontSize: '14px',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="" disabled>Bir klasör seçin</option>
                {folderOptions.map((option) => (
                  <option
                    key={option.id ?? 'root'}
                    value={option.id ?? ''}
                    disabled={option.disabled}
                  >
                    {option.name} {option.disabled ? '(Mevcut konum)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={handleMoveCancel}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e0',
                  backgroundColor: '#ffffff',
                  color: '#4a5568',
                  fontSize: '14px',
                  cursor: 'pointer',
                  fontWeight: 500,
                }}
              >
                İptal
              </button>
              <button
                onClick={handleMoveConfirm}
                disabled={selectedTargetFolderId === null}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: selectedTargetFolderId === null ? '#cbd5e0' : '#3182ce',
                  color: '#ffffff',
                  fontSize: '14px',
                  cursor: selectedTargetFolderId === null ? 'not-allowed' : 'pointer',
                  fontWeight: 500,
                }}
              >
                Taşı
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '16px',
          flexWrap: 'wrap',
        }}
      >
        <input
          type="text"
          placeholder="Dosya ara..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            flex: 1,
            minWidth: '200px',
            padding: '8px 12px',
            borderRadius: '6px',
            border: '1px solid #cbd5e0',
            fontSize: '14px',
            outline: 'none',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label style={{ fontSize: '13px', color: '#718096', whiteSpace: 'nowrap' }}>
            Sırala:
          </label>
          <select
            value={`${sortBy ?? 'uploadedAt'}-${sortOrder}`}
            onChange={(e) => {
              const [field, order] = e.target.value.split('-') as [SortField, SortOrder];
              setSortBy(field);
              setSortOrder(order);
            }}
            style={{
              padding: '7px 10px',
              borderRadius: '6px',
              border: '1px solid #cbd5e0',
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            <option value="displayName-asc">Ad (A-Z)</option>
            <option value="displayName-desc">Ad (Z-A)</option>
            <option value="category-asc">Kategori (A-Z)</option>
            <option value="category-desc">Kategori (Z-A)</option>
            <option value="uploadedAt-desc">Tarih (Yeni→Eski)</option>
            <option value="uploadedAt-asc">Tarih (Eski→Yeni)</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '48px 24px',
            color: '#a0aec0',
            fontSize: '14px',
          }}
        >
          {search ? 'Arama sonucu bulunamadı.' : currentFolderId !== undefined ? 'Bu klasörde henüz dosya yok.' : 'Bu sınıfa henüz dosya yüklenmemiş.'}
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              backgroundColor: '#ffffff',
              borderRadius: '8px',
              overflow: 'hidden',
              border: '1px solid #e2e8f0',
            }}
          >
            <thead>
              <tr>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleSortClick('displayName')}
                >
                  Ad <SortIndicator field="displayName" />
                </th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleSortClick('category')}
                >
                  Kategori <SortIndicator field="category" />
                </th>
                <th style={thStyle}>Uzantı</th>
                <th style={thStyle}>Boyut</th>
                <th
                  style={{ ...thStyle, cursor: 'pointer' }}
                  onClick={() => handleSortClick('uploadedAt')}
                >
                  Tarih <SortIndicator field="uploadedAt" />
                </th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Aksiyonlar</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((file) => (
                <tr
                  key={file.id}
                  style={{ transition: 'background-color 0.15s', cursor: onDoubleClick ? 'pointer' : 'default' }}
                  onMouseEnter={(e) =>
                    ((e.currentTarget as HTMLTableRowElement).style.backgroundColor = '#f7fafc')
                  }
                  onMouseLeave={(e) =>
                    ((e.currentTarget as HTMLTableRowElement).style.backgroundColor = '')
                  }
                  onDoubleClick={() => onDoubleClick?.(file)}
                >
                  <td style={tdStyle}>
                    <span
                      style={{
                        maxWidth: '220px',
                        display: 'inline-block',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        verticalAlign: 'bottom',
                      }}
                      title={file.displayName}
                    >
                      {getFileIcon(file.fileExtension)} {file.displayName}
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <span
                      style={{
                        ...getCategoryBadgeStyle(file.category),
                        padding: '2px 8px',
                        borderRadius: '12px',
                        fontSize: '12px',
                        fontWeight: 500,
                      }}
                    >
                      {getCategoryLabel(file.category)}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, color: '#718096', fontFamily: 'monospace' }}>
                    {file.fileExtension}
                  </td>
                  <td style={{ ...tdStyle, color: '#718096', whiteSpace: 'nowrap' }}>
                    {formatBytes(file.sizeBytes)}
                  </td>
                  <td style={{ ...tdStyle, color: '#718096', whiteSpace: 'nowrap' }}>
                    {formatDate(file.uploadedAt)}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {isPreviewable(file) && (
                    <button
                      onClick={() => onView(file)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '5px',
                        border: '1px solid #bee3f8',
                        backgroundColor: '#ebf8ff',
                        color: '#2b6cb0',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 500,
                        marginRight: '6px',
                      }}
                    >
                      Görüntüle
                    </button>
                    )}
                    <button
                      onClick={() => openFileDownload(file)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '5px',
                        border: '1px solid #c6f6d5',
                        backgroundColor: '#f0fff4',
                        color: '#276749',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 500,
                        marginRight: '6px',
                      }}
                    >
                      İndir
                    </button>
                    <button
                      onClick={() => onEdit(file)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '5px',
                        border: '1px solid #d0d0d0',
                        backgroundColor: '#ffffff',
                        color: '#4a5568',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 500,
                        marginRight: '6px',
                      }}
                    >
                      Düzenle
                    </button>
                    {onMove && (
                      <button
                        onClick={() => handleMoveClick(file)}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '5px',
                          border: '1px solid #c3dafe',
                          backgroundColor: '#ebf4ff',
                          color: '#3c366b',
                          fontSize: '12px',
                          cursor: 'pointer',
                          fontWeight: 500,
                          marginRight: '6px',
                        }}
                      >
                        Taşı
                      </button>
                    )}
                    <button
                      onClick={() => onDelete(file)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '5px',
                        border: '1px solid #fed7d7',
                        backgroundColor: '#fff5f5',
                        color: '#c53030',
                        fontSize: '12px',
                        cursor: 'pointer',
                        fontWeight: 500,
                      }}
                    >
                      Sil
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default FileList;
