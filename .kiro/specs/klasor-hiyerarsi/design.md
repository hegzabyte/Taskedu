# Design Document: Folder Hierarchy (klasor-hiyerarsi)

## Overview

This feature adds hierarchical folder organization to the existing teacher file management system. Teachers can create folders and subfolders within their classes to organize files into logical groups. The design maintains backward compatibility with the existing flat file structure while introducing folder-based navigation.

### Key Design Decisions

**Hierarchical Data Model**: PostgreSQL adjacency list pattern (self-referencing foreign key) for storing folder relationships. This provides simple queries for direct children while supporting recursive operations for deep hierarchies.

**Nullable Foreign Keys**: Files use a nullable `folder_id` column where NULL represents root-level placement. This maintains backward compatibility with existing files.

**Cascade Deletes**: Both database constraints and application logic ensure referential integrity when deleting folders containing files and subfolders.

**Breadcrumb Navigation**: Computed on-demand by walking up the parent chain from current folder to root, avoiding denormalization.

**RESTful API Design**: Folder operations follow REST conventions with dedicated folder endpoints while file endpoints gain optional folder context parameters.

## Architecture

### System Components

```
┌─────────────────────────────────────────────────────────────┐
│                      Frontend (React)                        │
│  ┌──────────────┐  ┌─────────────┐  ┌─────────────────┐   │
│  │ ClassPage    │  │ FolderTree  │  │ Breadcrumb      │   │
│  │ Component    │  │ Component   │  │ Component       │   │
│  └──────┬───────┘  └──────┬──────┘  └────────┬────────┘   │
│         │                  │                   │             │
│         └──────────────────┴───────────────────┘             │
│                            │                                 │
└────────────────────────────┼─────────────────────────────────┘
                             │ HTTP/REST
┌────────────────────────────┼─────────────────────────────────┐
│                      Backend (Express)                       │
│  ┌────────────────┐       │        ┌──────────────────┐    │
│  │ folder.routes  │───────┼────────│ file.routes      │    │
│  └───────┬────────┘       │        └────────┬─────────┘    │
│          │                │                  │               │
│  ┌───────┴────────┐       │        ┌────────┴─────────┐    │
│  │folder.service  │       │        │ file.service     │    │
│  └───────┬────────┘       │        └────────┬─────────┘    │
│          │                │                  │               │
│          └────────────────┴──────────────────┘               │
│                           │                                  │
│                  ┌────────┴────────┐                        │
│                  │  db/index.ts    │                        │
│                  └────────┬────────┘                        │
└───────────────────────────┼──────────────────────────────────┘
                            │
                   ┌────────┴────────┐
                   │  PostgreSQL DB  │
                   │  - folders      │
                   │  - files        │
                   │  - classes      │
                   └─────────────────┘
```

### Data Flow

**Folder Creation**:
1. User submits folder name via FolderTree component
2. Frontend sends POST /api/classes/:classId/folders with parent folder ID (optional)
3. Backend validates class ownership and parent folder existence
4. Database inserts folder with parent_id reference
5. Frontend updates UI with new folder

**File Upload to Folder**:
1. User selects folder and initiates upload
2. Frontend sends POST /api/classes/:classId/files with folder_id parameter
3. Backend validates class ownership and folder existence
4. File service stores file with folder_id reference
5. Frontend displays file in folder context

**Folder Navigation**:
1. User clicks folder in FolderTree
2. Frontend sends GET /api/folders/:folderId/contents
3. Backend queries files and subfolders with matching parent_id/folder_id
4. Breadcrumb component fetches path via GET /api/folders/:folderId/path
5. Frontend renders folder contents and navigation

## Components and Interfaces

### Database Schema

**New Table: folders**

```sql
CREATE TABLE folders (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id       UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  parent_id      UUID REFERENCES folders(id) ON DELETE CASCADE,
  name           VARCHAR(200) NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(class_id, parent_id, name)
);

CREATE INDEX idx_folders_class_id ON folders(class_id);
CREATE INDEX idx_folders_parent_id ON folders(parent_id);
```

**Modified Table: files**

```sql
ALTER TABLE files 
ADD COLUMN folder_id UUID REFERENCES folders(id) ON DELETE CASCADE;

CREATE INDEX idx_files_folder_id ON files(folder_id);
```

The unique constraint `UNIQUE(class_id, parent_id, name)` prevents duplicate folder names at the same level while allowing same names in different folders.

### Backend Interfaces

**TypeScript Types** (`backend/src/types/index.ts`):

```typescript
export interface Folder {
  id: string;
  classId: string;
  parentId: string | null;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface FolderContents {
  folders: Folder[];
  files: FileRecord[];
}

export interface BreadcrumbSegment {
  id: string;
  name: string;
}

export interface CreateFolderRequest {
  name: string;
  parentId?: string;
}

export interface RenameFolderRequest {
  name: string;
}

export interface MoveFileRequest {
  folderId: string | null;
}

// Extend FileRecord interface
export interface FileRecord {
  // ... existing fields ...
  folderId: string | null;
}
```

**API Endpoints** (`backend/src/routes/folder.routes.ts`):

```
POST   /api/classes/:classId/folders                 - Create folder
GET    /api/classes/:classId/folders                 - Get root folders
GET    /api/folders/:folderId/contents              - Get folder contents
GET    /api/folders/:folderId/path                  - Get breadcrumb path
PUT    /api/folders/:folderId                       - Rename folder
DELETE /api/folders/:folderId                       - Delete folder
```

**Modified File Endpoints**:

```
POST   /api/classes/:classId/files?folderId=<uuid>  - Upload file to folder
PATCH  /api/files/:fileId/move                      - Move file between folders
```

### Frontend Components

**New Components**:

1. **FolderTree** (`frontend/src/components/FolderTree.tsx`)
   - Renders hierarchical folder structure
   - Handles folder selection and navigation
   - Displays create/rename/delete actions
   - Props: `classId`, `currentFolderId`, `onFolderSelect`, `onFolderCreate`, `onFolderRename`, `onFolderDelete`

2. **Breadcrumb** (`frontend/src/components/Breadcrumb.tsx`)
   - Displays navigation path from class root to current folder
   - Handles breadcrumb click navigation
   - Props: `path: BreadcrumbSegment[]`, `onNavigate`

3. **FolderModal** (`frontend/src/components/FolderModal.tsx`)
   - Modal for creating/renaming folders
   - Validates folder name input
   - Props: `isOpen`, `mode: 'create' | 'rename'`, `initialName?`, `onSave`, `onClose`

**Modified Components**:

1. **ClassPage** (`frontend/src/pages/ClassPage.tsx`)
   - Add folder navigation state
   - Integrate FolderTree and Breadcrumb components
   - Pass folder context to FileUploadModal
   - Filter FileList based on current folder

2. **FileUploadModal** (`frontend/src/components/FileUploadModal.tsx`)
   - Accept optional `folderId` prop
   - Include folder ID in upload request

3. **FileList** (`frontend/src/components/FileList.tsx`)
   - Add "Move to Folder" action in context menu
   - Display folder icon for folder context awareness

### Service Layer

**Folder Service** (`backend/src/services/folder.service.ts`):

```typescript
async function createFolder(
  classId: string,
  teacherId: string,
  name: string,
  parentId?: string
): Promise<Folder>

async function getFoldersByClass(
  classId: string,
  parentId: string | null
): Promise<Folder[]>

async function getFolderContents(
  folderId: string
): Promise<FolderContents>

async function getRootContents(
  classId: string
): Promise<FolderContents>

async function getBreadcrumbPath(
  folderId: string
): Promise<BreadcrumbSegment[]>

async function renameFolder(
  folderId: string,
  teacherId: string,
  newName: string
): Promise<Folder>

async function deleteFolder(
  folderId: string,
  teacherId: string
): Promise<void>
```

**Modified File Service** (`backend/src/services/file.service.ts`):

```typescript
// Add folderId parameter
async function uploadFile(
  classId: string,
  file: Express.Multer.File,
  displayName: string,
  category: string,
  folderId?: string
): Promise<FileRecord>

// New function
async function moveFile(
  fileId: string,
  teacherId: string,
  folderId: string | null
): Promise<FileRecord>

// Modified to filter by folder
async function getFilesByFolder(
  folderId: string | null,
  classId: string,
  query: FileListQuery
): Promise<FileRecord[]>
```

## Data Models

### Entity Relationships

```
classes (1) ──┬──→ (many) folders
               │
               └──→ (many) files

folders (1) ──┬──→ (many) folders [self-reference]
               │
               └──→ (many) files
```

### Folder Hierarchy Example

```
Class: "9-A Sınıfı" (id: c1)
├── Folder: "Dönem 1" (id: f1, parent_id: null, class_id: c1)
│   ├── Folder: "Projeler" (id: f2, parent_id: f1, class_id: c1)
│   │   └── File: "proje1.pdf" (folder_id: f2, class_id: c1)
│   └── File: "performans1.docx" (folder_id: f1, class_id: c1)
├── Folder: "Dönem 2" (id: f3, parent_id: null, class_id: c1)
└── File: "genel-notlar.txt" (folder_id: null, class_id: c1) [root level]
```

### Database Constraints and Cascades

**Folder Deletion Cascade**:
- When a folder is deleted, PostgreSQL CASCADE DELETE removes:
  - All child folders (recursive via `parent_id` reference)
  - All files in the folder (via `folder_id` reference)

**Class Deletion Cascade**:
- When a class is deleted:
  - All folders in the class are deleted (via `class_id` reference)
  - All files in the class are deleted (existing behavior)
  - Folder cascade triggers file deletion automatically

**Referential Integrity**:
- `parent_id` nullable: allows root-level folders
- `folder_id` nullable: allows root-level files
- Unique constraint prevents duplicate folder names at same level
- Foreign key constraints ensure folders and files reference valid parents


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Folder Creation with Valid Input

*For any* teacher, class owned by that teacher, and valid folder name (1-200 characters), creating a folder should result in a new folder record with a unique UUID, the correct class_id, the specified name, and a valid creation timestamp.

**Validates: Requirements 1.1, 1.6, 1.7, 1.8**

### Property 2: Subfolder Creation

*For any* existing folder and valid folder name, creating a subfolder should result in a new folder record with the correct parent_id reference pointing to the parent folder.

**Validates: Requirements 1.2**

### Property 3: Folder Name Uniqueness Within Parent

*For any* folder location (class root or parent folder), attempting to create two folders with the same name in that location should result in the second creation being rejected, while folders with the same name in different locations should be allowed.

**Validates: Requirements 1.5, 3.2, 8.6**

### Property 4: Authorization for Folder Operations

*For any* folder operation (create, read, rename, delete), the system should reject the operation with a 403 status code if the authenticated teacher does not own the class containing the folder, and should reject with a 401 status code if no valid JWT token is provided.

**Validates: Requirements 1.4, 3.5, 4.5, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7**

### Property 5: Reject Operations on Non-Existent Classes

*For any* folder creation request with a class ID that does not exist in the database, the system should reject the operation.

**Validates: Requirements 1.3**

### Property 6: Root Contents Query

*For any* class, querying root contents should return exactly those folders and files where parent_id/folder_id is null, with folders appearing before files in the results.

**Validates: Requirements 2.1, 2.6**

### Property 7: Folder Contents Query

*For any* folder, querying its contents should return exactly those subfolders where parent_id equals the folder's ID and exactly those files where folder_id equals the folder's ID, with folders appearing before files and all items sorted by creation date (newest first).

**Validates: Requirements 2.2, 2.5, 2.6**

### Property 8: Breadcrumb Path Computation

*For any* folder, the breadcrumb path should consist of all ancestor folders from root to the current folder in order, computed by recursively following parent_id references up to null.

**Validates: Requirements 2.3**

### Property 9: Folder Rename Preserves Structure

*For any* folder with a new valid name (not conflicting with siblings), renaming the folder should update only the name and updated_at timestamp while preserving all contained files and subfolders with their references unchanged.

**Validates: Requirements 3.1, 3.3, 3.4**

### Property 10: Cascade Delete Removes All Descendants

*For any* folder containing files and/or subfolders, deleting the folder should recursively remove the folder record, all descendant folder records, all contained file records, and all physical files from storage.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 8.5**

### Property 11: Class Deletion Cascades to Folders

*For any* class containing folders, deleting the class should remove all folder records belonging to that class via cascade delete.

**Validates: Requirements 8.4**

### Property 12: File Upload to Folder

*For any* valid file upload to a folder in a class the teacher owns, the created file record should have folder_id set to the target folder's ID and should maintain all standard file metadata (display name, category, extension, size, mime type).

**Validates: Requirements 5.1, 5.3**

### Property 13: File Upload to Root

*For any* valid file upload without specifying a folder, the created file record should have folder_id set to null.

**Validates: Requirements 5.2**

### Property 14: File Upload Authorization

*For any* file upload attempt to a folder in a class the teacher does not own, the system should reject the upload.

**Validates: Requirements 5.4**

### Property 15: File Move Updates Folder Reference

*For any* file and target folder in the same class, moving the file should update the file's folder_id to the target folder's ID, update the updated_at timestamp, and preserve all other file metadata (display name, category, extension, size).

**Validates: Requirements 6.1, 6.3, 6.4**

### Property 16: File Move to Root

*For any* file being moved to class root, the operation should set folder_id to null while preserving other metadata.

**Validates: Requirements 6.2, 6.3**

### Property 17: File Move Authorization

*For any* file move attempt where the teacher does not own the class, the system should reject the move operation.

**Validates: Requirements 6.5**

### Property 18: Search Works in Folder Context

*For any* search query string and folder context, the search should return only files within that folder whose display name contains the search string (case-insensitive).

**Validates: Requirements 7.1**

### Property 19: Category Filtering Works in Folder Context

*For any* folder and category filter, the system should return only files within that folder matching the specified category.

**Validates: Requirements 7.2**

### Property 20: Sorting Works in Folder Context

*For any* folder and sort parameters (sortBy field and sortOrder direction), the system should return files within that folder sorted according to the specified field and direction.

**Validates: Requirements 7.3**

### Property 21: File Operations Invariant in Folders

*For any* file in a folder, operations to edit metadata, delete the file (including physical storage removal), preview content, or edit content should function identically to how they function for files at the root level.

**Validates: Requirements 7.4, 7.5, 7.6**

### Property 22: Folder UUID Uniqueness

*For any* two folders in the system, their UUID identifiers should be distinct.

**Validates: Requirements 8.1**


## Error Handling

### Error Codes

Extend existing error codes in `backend/src/constants/index.ts`:

```typescript
export const ERROR_CODES = {
  // ... existing codes ...
  FOLDER_NOT_FOUND: 'FOLDER_NOT_FOUND',
  DUPLICATE_FOLDER_NAME: 'DUPLICATE_FOLDER_NAME',
  FOLDER_NAME_TOO_LONG: 'FOLDER_NAME_TOO_LONG',
  FOLDER_NAME_EMPTY: 'FOLDER_NAME_EMPTY',
  INVALID_PARENT_FOLDER: 'INVALID_PARENT_FOLDER',
};
```

### Error Scenarios and Responses

**Folder Creation Errors**:

| Scenario | HTTP Status | Error Code | Error Message |
|----------|-------------|------------|---------------|
| Folder name empty or whitespace | 400 | FOLDER_NAME_EMPTY | "Klasör adı boş olamaz" |
| Folder name exceeds 200 chars | 400 | FOLDER_NAME_TOO_LONG | "Klasör adı en fazla 200 karakter olabilir" |
| Duplicate name in same location | 409 | DUPLICATE_FOLDER_NAME | "Bu konumda aynı isimde bir klasör zaten var" |
| Parent folder does not exist | 404 | FOLDER_NOT_FOUND | "Üst klasör bulunamadı" |
| Class does not exist | 404 | NOT_FOUND | "Sınıf bulunamadı" |
| Teacher does not own class | 403 | FORBIDDEN | "Bu kaynağa erişim izniniz yok" |
| No authentication token | 401 | TOKEN_MISSING | "Token eksik" |
| Invalid authentication token | 401 | TOKEN_INVALID | "Geçersiz token" |

**Folder Read Errors**:

| Scenario | HTTP Status | Error Code | Error Message |
|----------|-------------|------------|---------------|
| Folder does not exist | 404 | FOLDER_NOT_FOUND | "Klasör bulunamadı" |
| Teacher does not own class | 403 | FORBIDDEN | "Bu kaynağa erişim izniniz yok" |

**Folder Rename Errors**:

| Scenario | HTTP Status | Error Code | Error Message |
|----------|-------------|------------|---------------|
| New name empty or whitespace | 400 | FOLDER_NAME_EMPTY | "Klasör adı boş olamaz" |
| New name exceeds 200 chars | 400 | FOLDER_NAME_TOO_LONG | "Klasör adı en fazla 200 karakter olabilir" |
| Duplicate name in same location | 409 | DUPLICATE_FOLDER_NAME | "Bu konumda aynı isimde bir klasör zaten var" |
| Folder does not exist | 404 | FOLDER_NOT_FOUND | "Klasör bulunamadı" |
| Teacher does not own class | 403 | FORBIDDEN | "Bu kaynağa erişim izniniz yok" |

**Folder Delete Errors**:

| Scenario | HTTP Status | Error Code | Error Message |
|----------|-------------|------------|---------------|
| Folder does not exist | 404 | FOLDER_NOT_FOUND | "Klasör bulunamadı" |
| Teacher does not own class | 403 | FORBIDDEN | "Bu kaynağa erişim izniniz yok" |
| Physical file deletion fails during cascade | 500 | STORAGE_ERROR | "Klasör silinirken bir hata oluştu" |

**File Move Errors**:

| Scenario | HTTP Status | Error Code | Error Message |
|----------|-------------|------------|---------------|
| File does not exist | 404 | NOT_FOUND | "Dosya bulunamadı" |
| Target folder does not exist | 404 | FOLDER_NOT_FOUND | "Hedef klasör bulunamadı" |
| Teacher does not own class | 403 | FORBIDDEN | "Bu kaynağa erişim izniniz yok" |

### Error Handling Strategy

**Database Constraint Violations**:
- Catch PostgreSQL unique constraint violations (error code '23505')
- Map to `DUPLICATE_FOLDER_NAME` error
- Catch foreign key violations (error code '23503')
- Map to appropriate `NOT_FOUND` or `INVALID_PARENT_FOLDER` errors

**Transaction Rollback**:
- Use `withTransaction` helper for multi-step operations
- Automatically rollback on any error during folder deletion with file cleanup
- Ensure referential integrity maintained on partial failures

**Cascade Delete Safety**:
- Rely on database CASCADE DELETE for folder and file relationships
- Implement application-level physical file cleanup in folder service
- If physical file deletion fails, log error but continue with database cascade
- Mark partially deleted folders in logs for manual cleanup if needed

**Validation Order**:
1. JWT authentication (middleware)
2. Input validation (name length, non-empty)
3. Resource existence (class, parent folder)
4. Authorization (class ownership)
5. Business rules (uniqueness, constraints)
6. Database operation
7. Physical storage operation (if applicable)

## Testing Strategy

### Dual Testing Approach

This feature requires both **unit tests** and **property-based tests** for comprehensive coverage:

**Unit Tests** focus on:
- Specific example scenarios for each API endpoint
- Integration between folder service and file service
- Middleware authentication and authorization flows
- Error handling for specific edge cases
- Database schema validation (constraints, indexes, cascades)

**Property-Based Tests** focus on:
- Universal correctness properties across all inputs
- Folder hierarchy invariants (tree structure consistency)
- Authorization rules for all operations
- Cascade delete behavior with random nested structures
- Search, filter, and sort operations with varied data

Together, these approaches provide comprehensive coverage where unit tests catch concrete bugs and property-based tests verify general correctness across the input space.

### Property-Based Testing Configuration

**Framework**: Use `fast-check` library for TypeScript/JavaScript property-based testing

**Configuration**:
- Minimum 100 iterations per property test
- Each test tagged with reference to design property
- Tag format: `Feature: klasor-hiyerarsi, Property {number}: {property_text}`

**Example Property Test Structure**:

```typescript
import fc from 'fast-check';

// Feature: klasor-hiyerarsi, Property 1: Folder Creation with Valid Input
describe('Folder Creation Properties', () => {
  it('should create folder with valid UUID and metadata for any valid input', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.uuid(),              // classId
        fc.uuid(),              // teacherId
        fc.string({ minLength: 1, maxLength: 200 }), // folder name
        async (classId, teacherId, name) => {
          // Setup: create class owned by teacher
          // Execute: create folder
          // Verify: folder has unique UUID, correct classId, name, and timestamp
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

### Test Organization

**Backend Tests** (`backend/src/services/folder.service.test.ts`):
- Unit tests for folder CRUD operations
- Property tests for folder hierarchy invariants
- Integration tests for folder-file relationships

**Backend Tests** (`backend/src/services/file.service.test.ts`):
- Unit tests for file upload with folder context
- Property tests for file move operations
- Tests for existing features working in folder context

**Backend Tests** (`backend/src/routes/folder.routes.test.ts`):
- Unit tests for API endpoint contracts
- Integration tests for authentication/authorization
- Error handling tests for each endpoint

**Frontend Tests** (`frontend/src/components/FolderTree.test.tsx`):
- Unit tests for folder tree rendering
- User interaction tests (create, rename, delete)
- Navigation and selection tests

**Frontend Tests** (`frontend/src/components/Breadcrumb.test.tsx`):
- Unit tests for path display
- Navigation click tests

**Integration Tests** (end-to-end):
- Full folder creation and navigation flows
- File upload and organization scenarios
- Cascade delete with file cleanup verification

### Test Data Generators

For property-based testing, define custom generators:

```typescript
// Generate valid folder names
const folderNameArb = fc.string({ minLength: 1, maxLength: 200 })
  .filter(s => s.trim().length > 0);

// Generate folder tree structures
const folderTreeArb = fc.letrec(tie => ({
  folder: fc.record({
    name: folderNameArb,
    children: fc.array(tie('folder'), { maxLength: 3 })
  })
}));

// Generate file categories
const categoryArb = fc.constantFrom('performans', 'proje');
```

### Critical Test Scenarios

**Must-test unit test cases**:
1. Create folder at root level of a class
2. Create subfolder within existing folder
3. Attempt to create duplicate folder name at same level (expect rejection)
4. Rename folder to valid new name
5. Attempt to rename folder to duplicate sibling name (expect rejection)
6. Delete empty folder
7. Delete folder containing files (verify physical files removed)
8. Delete folder with nested subfolders (verify recursive removal)
9. Upload file to specific folder
10. Upload file without folder (root level)
11. Move file from root to folder
12. Move file from folder to root
13. Move file between folders
14. Query root contents and verify folders appear before files
15. Query folder contents and verify correct parent filtering
16. Compute breadcrumb path for nested folder
17. Authorization rejection for operations on folders in non-owned classes
18. Search files within folder context
19. Filter files by category within folder context
20. Sort files within folder context

**Must-test property-based test cases**:
1. Folder creation assigns unique UUIDs (Property 1, 22)
2. Subfolder parent_id references correct parent (Property 2)
3. Duplicate folder names rejected within same parent (Property 3)
4. Authorization checks for all operations (Property 4)
5. Root contents query correctness (Property 6)
6. Folder contents query correctness (Property 7)
7. Breadcrumb path computation (Property 8)
8. Folder rename preserves structure (Property 9)
9. Cascade delete removes all descendants (Property 10)
10. Class deletion cascades to folders (Property 11)
11. File upload sets correct folder_id (Properties 12, 13)
12. File move updates folder_id correctly (Properties 15, 16)
13. Search/filter/sort work in folder context (Properties 18, 19, 20)
14. File operations invariant in folders (Property 21)

### Database Migration Testing

**Migration Test** (`backend/src/db/migrations/004_create_folders.test.ts`):
- Verify folders table created with correct schema
- Verify indexes created
- Verify foreign key constraints
- Verify unique constraint on (class_id, parent_id, name)
- Verify cascade delete constraints

**Migration Test** (`backend/src/db/migrations/005_add_folder_to_files.test.ts`):
- Verify folder_id column added to files table
- Verify nullable foreign key to folders
- Verify index created on folder_id
- Verify existing files have folder_id set to null
- Verify cascade delete from folders to files

### Performance Testing

**Folder Hierarchy Depth**:
- Test navigation performance with 10+ levels of nesting
- Verify breadcrumb computation time remains acceptable

**Large Folder Contents**:
- Test folder contents query with 100+ files and subfolders
- Verify sorting and filtering performance

**Cascade Delete Performance**:
- Test deletion of folder with 50+ nested subfolders and 200+ files
- Monitor transaction time and ensure completion within timeout

### Backward Compatibility Testing

**Existing Files Without Folders**:
- Verify existing files with null folder_id display at root level
- Verify search, filter, sort work for root-level files
- Verify file operations (view, edit, delete) work for root-level files

**Existing API Endpoints**:
- Verify file upload without folder parameter continues to work
- Verify file listing without folder context returns all files (or deprecate gracefully)
- Verify file metadata update doesn't require folder_id

