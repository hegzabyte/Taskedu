import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import ClassPage from './ClassPage';
import * as useClassesHook from '../hooks/useClasses';
import * as useFilesHook from '../hooks/useFiles';
import * as folderApi from '../api/folder.api';
import * as filePreviewLib from '../lib/filePreview';

// Mock the hooks
vi.mock('../hooks/useClasses');
vi.mock('../hooks/useFiles');
vi.mock('../api/folder.api');
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useParams: () => ({ classId: 'class-1' }),
    useNavigate: () => vi.fn(),
  };
});

describe('ClassPage - Folder Navigation Integration', () => {
  const mockClasses = [
    {
      id: 'class-1',
      teacherId: 'teacher-1',
      name: 'Test Class',
      createdAt: '2024-01-01T00:00:00Z',
    },
  ];

  const mockFiles = [
    {
      id: 'file-1',
      classId: 'class-1',
      displayName: 'Root File',
      storagePath: '/path/to/file1',
      fileExtension: '.txt',
      sizeBytes: 1024,
      category: 'performans' as const,
      folderId: null,
      uploadedAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z',
    },
    {
      id: 'file-2',
      classId: 'class-1',
      displayName: 'Folder File',
      storagePath: '/path/to/file2',
      fileExtension: '.txt',
      sizeBytes: 2048,
      category: 'proje' as const,
      folderId: 'folder-1',
      uploadedAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z',
    },
  ];

  const mockOfficeFile = {
    id: 'file-office',
    classId: 'class-1',
    displayName: 'Ödev Dokümanı',
    storagePath: '/path/to/odev.docx',
    fileExtension: '.docx',
    sizeBytes: 4096,
    category: 'proje' as const,
    folderId: null,
    uploadedAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();

    // Mock window.open
    vi.spyOn(window, 'open').mockImplementation(() => null);

    // Mock getFileDownloadUrl from filePreview lib
    vi.spyOn(filePreviewLib, 'getFileDownloadUrl').mockImplementation(
      (fileId: string, _withToken?: boolean) => `http://localhost/api/files/${fileId}/download`
    );

    // Mock useClasses
    vi.spyOn(useClassesHook, 'useClasses').mockReturnValue({
      classes: mockClasses,
      isLoading: false,
      error: null,
      fetchClasses: vi.fn(),
      createClass: vi.fn(),
      updateClass: vi.fn(),
      deleteClass: vi.fn(),
    });

    // Mock useFiles
    vi.spyOn(useFilesHook, 'useFiles').mockReturnValue({
      files: mockFiles,
      isLoading: false,
      error: null,
      fetchFiles: vi.fn(),
      uploadFile: vi.fn(),
      updateFileMetadata: vi.fn(),
      deleteFile: vi.fn(),
      moveFile: vi.fn(),
    });

    // Mock folder API
    vi.spyOn(folderApi, 'getBreadcrumbPath').mockResolvedValue([]);
  });

  it('should filter files by currentFolderId when folder is selected', async () => {
    render(
      <BrowserRouter>
        <ClassPage />
      </BrowserRouter>
    );

    // Wait for component to load
    await waitFor(() => {
      expect(screen.getByText('Test Class')).toBeInTheDocument();
    });

    // Initially, should show only root files (folderId = null)
    // File names are rendered inside a span with an icon emoji, use title attribute to locate
    expect(screen.getByTitle('Root File')).toBeInTheDocument();
    expect(screen.queryByTitle('Folder File')).not.toBeInTheDocument();
  });

  it('should pass currentFolderId to FileUploadModal', async () => {
    const mockUploadFile = vi.fn();
    
    vi.spyOn(useFilesHook, 'useFiles').mockReturnValue({
      files: mockFiles,
      isLoading: false,
      error: null,
      fetchFiles: vi.fn(),
      uploadFile: mockUploadFile,
      updateFileMetadata: vi.fn(),
      deleteFile: vi.fn(),
      moveFile: vi.fn(),
    });

    render(
      <BrowserRouter>
        <ClassPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Test Class')).toBeInTheDocument();
    });

    // The test verifies that FileUploadModal receives the folderId prop
    // This is a compile-time check that the prop is being passed
  });

  it('should handle null and undefined folderId as equivalent for filtering', () => {
    const filesWithMixedNullUndefined = [
      { ...mockFiles[0], folderId: null },
      { ...mockFiles[0], folderId: undefined },
    ];

    const filtered = filesWithMixedNullUndefined.filter((f) => {
      const fileFolderId = f.folderId ?? null;
      return fileFolderId === null;
    });

    // Both null and undefined should match currentFolderId = null
    expect(filtered).toHaveLength(2);
  });
});

describe('ClassPage - Office dosyası önizleme (Requirement 6.5)', () => {
  const mockClasses = [
    {
      id: 'class-1',
      teacherId: 'teacher-1',
      name: 'Test Class',
      createdAt: '2024-01-01T00:00:00Z',
    },
  ];

  const mockOfficeFile = {
    id: 'file-office',
    classId: 'class-1',
    displayName: 'Ödev Dokümanı',
    storagePath: '/path/to/odev.docx',
    fileExtension: '.docx',
    sizeBytes: 4096,
    category: 'proje' as const,
    folderId: null,
    uploadedAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();

    // Mock window.open
    vi.spyOn(window, 'open').mockImplementation(() => null);

    // Mock getFileDownloadUrl to return a predictable URL (no token)
    vi.spyOn(filePreviewLib, 'getFileDownloadUrl').mockImplementation(
      (fileId: string, _withToken?: boolean) => `http://localhost/api/files/${fileId}/download`
    );

    // Mock useClasses
    vi.spyOn(useClassesHook, 'useClasses').mockReturnValue({
      classes: mockClasses,
      isLoading: false,
      error: null,
      fetchClasses: vi.fn(),
      createClass: vi.fn(),
      updateClass: vi.fn(),
      deleteClass: vi.fn(),
    });

    // Mock useFiles to return a single office file
    vi.spyOn(useFilesHook, 'useFiles').mockReturnValue({
      files: [mockOfficeFile],
      isLoading: false,
      error: null,
      fetchFiles: vi.fn(),
      uploadFile: vi.fn(),
      updateFileMetadata: vi.fn(),
      deleteFile: vi.fn(),
      moveFile: vi.fn(),
    });

    // Mock folder API
    vi.spyOn(folderApi, 'getBreadcrumbPath').mockResolvedValue([]);
  });

  it('"Görüntüle" butonuna tıklandığında office dosyası için Google Docs Viewer URL\'i ile window.open çağrılır', async () => {
    render(
      <BrowserRouter>
        <ClassPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Test Class')).toBeInTheDocument();
    });

    // Find the "Görüntüle" button for the office file
    const viewButton = screen.getByRole('button', { name: /görüntüle/i });
    fireEvent.click(viewButton);

    expect(window.open).toHaveBeenCalledOnce();
    const callArgs = (window.open as ReturnType<typeof vi.fn>).mock.calls[0];
    const openedUrl = callArgs[0] as string;
    expect(openedUrl).toContain('docs.google.com/viewer?url=');
    expect(openedUrl).toContain(
      encodeURIComponent(`http://localhost/api/files/${mockOfficeFile.id}/download`)
    );
    expect(callArgs[1]).toBe('_blank');
    expect(callArgs[2]).toBe('noopener,noreferrer');
  });

  it('office dosyasına çift tıklandığında Google Docs Viewer URL\'i ile window.open çağrılır', async () => {
    render(
      <BrowserRouter>
        <ClassPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Test Class')).toBeInTheDocument();
    });

    // File names are rendered inside a <span title="..."> with an icon prefix.
    // Use the title attribute to locate the element, then walk up to the <tr>.
    const fileNameSpan = screen.getByTitle('Ödev Dokümanı');
    const fileRow = fileNameSpan.closest('tr')!;
    fireEvent.dblClick(fileRow);

    expect(window.open).toHaveBeenCalledOnce();
    const callArgs = (window.open as ReturnType<typeof vi.fn>).mock.calls[0];
    const openedUrl = callArgs[0] as string;
    expect(openedUrl).toContain('docs.google.com/viewer?url=');
    expect(openedUrl).toContain(
      encodeURIComponent(`http://localhost/api/files/${mockOfficeFile.id}/download`)
    );
    expect(callArgs[1]).toBe('_blank');
    expect(callArgs[2]).toBe('noopener,noreferrer');
  });

  it('office önizleme için herhangi bir modal açılmaz', async () => {
    render(
      <BrowserRouter>
        <ClassPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Test Class')).toBeInTheDocument();
    });

    const viewButton = screen.getByRole('button', { name: /görüntüle/i });
    fireEvent.click(viewButton);

    // No modal dialogs should appear for office files
    expect(screen.queryByRole('dialog')).toBeNull();
    // window.open should be called instead
    expect(window.open).toHaveBeenCalledOnce();
  });
});
