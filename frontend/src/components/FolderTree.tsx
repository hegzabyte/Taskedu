import React, { useState, useEffect } from 'react';
import { get } from '../lib/api';
import type { Folder, FolderContents } from '../types';

export interface FolderTreeProps {
  classId: string;
  currentFolderId: string | null;
  onFolderSelect: (folderId: string | null) => void;
  onFolderCreate: (parentId: string | null) => void;
  onFolderRename: (folderId: string, currentName: string) => void;
  onFolderDelete: (folderId: string, folderName: string) => void;
}

interface FolderNode extends Folder {
  isExpanded: boolean;
  children?: FolderNode[];
  isLoading?: boolean;
}

const FolderTree: React.FC<FolderTreeProps> = ({
  classId,
  currentFolderId,
  onFolderSelect,
  onFolderCreate,
  onFolderRename,
  onFolderDelete,
}) => {
  const [rootFolders, setRootFolders] = useState<FolderNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch root folders on mount
  useEffect(() => {
    loadRootFolders();
  }, [classId]);

  async function loadRootFolders() {
    try {
      setLoading(true);
      setError(null);
      const data = await get<FolderContents>(`/classes/${classId}/folders`);
      setRootFolders(data.folders.map(f => ({ ...f, isExpanded: false })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Klasörler yüklenemedi');
    } finally {
      setLoading(false);
    }
  }

  async function loadSubfolders(folderId: string): Promise<Folder[]> {
    const data = await get<FolderContents>(`/folders/${folderId}/contents`);
    return data.folders;
  }

  async function toggleFolder(folderId: string) {
    const updateNode = (nodes: FolderNode[]): FolderNode[] => {
      return nodes.map(node => {
        if (node.id === folderId) {
          if (node.isExpanded) {
            // Collapse
            return { ...node, isExpanded: false, children: undefined };
          } else {
            // Expand - load children
            const expandedNode = { ...node, isExpanded: true, isLoading: true };
            loadSubfolders(folderId).then(subfolders => {
              setRootFolders(prevRoots => updateNodeChildren(prevRoots, folderId, subfolders));
            }).catch(err => {
              console.error('Failed to load subfolders:', err);
              setRootFolders(prevRoots => updateNodeLoading(prevRoots, folderId, false));
            });
            return expandedNode;
          }
        }
        if (node.children) {
          return { ...node, children: updateNode(node.children) };
        }
        return node;
      });
    };

    setRootFolders(updateNode(rootFolders));
  }

  function updateNodeChildren(nodes: FolderNode[], folderId: string, subfolders: Folder[]): FolderNode[] {
    return nodes.map(node => {
      if (node.id === folderId) {
        return {
          ...node,
          isLoading: false,
          children: subfolders.map(f => ({ ...f, isExpanded: false }))
        };
      }
      if (node.children) {
        return { ...node, children: updateNodeChildren(node.children, folderId, subfolders) };
      }
      return node;
    });
  }

  function updateNodeLoading(nodes: FolderNode[], folderId: string, isLoading: boolean): FolderNode[] {
    return nodes.map(node => {
      if (node.id === folderId) {
        return { ...node, isLoading };
      }
      if (node.children) {
        return { ...node, children: updateNodeLoading(node.children, folderId, isLoading) };
      }
      return node;
    });
  }

  function renderFolder(folder: FolderNode, level: number = 0) {
    const isSelected = folder.id === currentFolderId;
    const indent = level * 20;

    return (
      <div key={folder.id}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '8px 12px',
            paddingLeft: `${12 + indent}px`,
            cursor: 'pointer',
            backgroundColor: isSelected ? '#ebf8ff' : 'transparent',
            borderLeft: isSelected ? '3px solid #3182ce' : '3px solid transparent',
            transition: 'background-color 0.15s',
          }}
          onMouseEnter={(e) => {
            if (!isSelected) {
              e.currentTarget.style.backgroundColor = '#f7fafc';
            }
          }}
          onMouseLeave={(e) => {
            if (!isSelected) {
              e.currentTarget.style.backgroundColor = 'transparent';
            }
          }}
        >
          {/* Expand/Collapse Icon */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleFolder(folder.id);
            }}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '4px',
              marginRight: '4px',
              fontSize: '12px',
              color: '#718096',
              display: 'flex',
              alignItems: 'center',
              minWidth: '16px',
            }}
            title={folder.isExpanded ? 'Daralt' : 'Genişlet'}
          >
            {folder.isLoading ? '⋯' : folder.isExpanded ? '▼' : '▶'}
          </button>

          {/* Folder Icon */}
          <span style={{ marginRight: '8px', fontSize: '16px' }}>
            {folder.isExpanded ? '📂' : '📁'}
          </span>

          {/* Folder Name */}
          <span
            onClick={() => onFolderSelect(folder.id)}
            style={{
              flex: 1,
              fontSize: '14px',
              color: isSelected ? '#2b6cb0' : '#2d3748',
              fontWeight: isSelected ? 600 : 400,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={folder.name}
          >
            {folder.name}
          </span>

          {/* Action Icons */}
          <div style={{ display: 'flex', gap: '4px', marginLeft: '8px' }}>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onFolderCreate(folder.id);
              }}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '4px',
                fontSize: '14px',
                color: '#48bb78',
                display: 'flex',
                alignItems: 'center',
              }}
              title="Alt klasör oluştur"
            >
              ➕
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onFolderRename(folder.id, folder.name);
              }}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '4px',
                fontSize: '14px',
                color: '#4299e1',
                display: 'flex',
                alignItems: 'center',
              }}
              title="Yeniden adlandır"
            >
              ✏️
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onFolderDelete(folder.id, folder.name);
              }}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '4px',
                fontSize: '14px',
                color: '#f56565',
                display: 'flex',
                alignItems: 'center',
              }}
              title="Sil"
            >
              🗑️
            </button>
          </div>
        </div>

        {/* Render children if expanded */}
        {folder.isExpanded && folder.children && folder.children.map(child => renderFolder(child, level + 1))}
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ padding: '16px', textAlign: 'center', color: '#718096' }}>
        Klasörler yükleniyor...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '16px', color: '#e53e3e', fontSize: '14px' }}>
        {error}
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
        overflow: 'hidden',
      }}
    >
      {/* Header with Root and Create Root Folder */}
      <div
        style={{
          padding: '12px',
          backgroundColor: '#f7fafc',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '16px' }}>📂</span>
          <span style={{ fontSize: '14px', fontWeight: 600, color: '#2d3748' }}>
            Klasörler
          </span>
        </div>
        <button
          onClick={() => onFolderCreate(null)}
          style={{
            padding: '4px 10px',
            borderRadius: '5px',
            border: '1px solid #c6f6d5',
            backgroundColor: '#f0fff4',
            color: '#276749',
            fontSize: '12px',
            cursor: 'pointer',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}
          title="Yeni klasör oluştur"
        >
          ➕ Yeni Klasör
        </button>
      </div>

      {/* Root Level (Class) - Clickable */}
      <div
        onClick={() => onFolderSelect(null)}
        style={{
          padding: '10px 12px',
          cursor: 'pointer',
          backgroundColor: currentFolderId === null ? '#ebf8ff' : 'transparent',
          borderLeft: currentFolderId === null ? '3px solid #3182ce' : '3px solid transparent',
          transition: 'background-color 0.15s',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}
        onMouseEnter={(e) => {
          if (currentFolderId !== null) {
            e.currentTarget.style.backgroundColor = '#f7fafc';
          }
        }}
        onMouseLeave={(e) => {
          if (currentFolderId !== null) {
            e.currentTarget.style.backgroundColor = 'transparent';
          }
        }}
      >
        <span style={{ fontSize: '16px' }}>🏠</span>
        <span
          style={{
            fontSize: '14px',
            color: currentFolderId === null ? '#2b6cb0' : '#2d3748',
            fontWeight: currentFolderId === null ? 600 : 400,
          }}
        >
          Sınıf Kökü
        </span>
      </div>

      {/* Folder Tree */}
      <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
        {rootFolders.length === 0 ? (
          <div
            style={{
              padding: '24px',
              textAlign: 'center',
              color: '#a0aec0',
              fontSize: '13px',
            }}
          >
            Henüz klasör oluşturulmamış
          </div>
        ) : (
          rootFolders.map(folder => renderFolder(folder))
        )}
      </div>
    </div>
  );
};

export default FolderTree;
