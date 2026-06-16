# Implementation Plan: Folder Hierarchy (klasor-hiyerarsi)

## Overview

This implementation adds hierarchical folder organization to the teacher file management system. Teachers can create folders and subfolders to organize files within classes, with full support for navigation, search, and all existing file operations working within folder contexts.

## Tasks

- [x] 1. Create database migrations for folder support
  - Create migration 004_create_folders.sql with folders table (UUID id, class_id FK, parent_id self-FK, name VARCHAR(200), timestamps)
  - Add unique constraint on (class_id, parent_id, name)
  - Create indexes on class_id and parent_id columns
  - Set up CASCADE DELETE for class_id and parent_id foreign keys
  - Create migration 005_add_folder_to_files.sql to add nullable folder_id column to files table
  - Create index on files.folder_id column
  - Set up CASCADE DELETE for folder_id foreign key
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

- [x] 2. Extend TypeScript interfaces for folder data
  - Add Folder, FolderContents, BreadcrumbSegment, CreateFolderRequest, RenameFolderRequest, MoveFileRequest interfaces to backend/src/types/index.ts
  - Add folderId property (string | null) to FileRecord interface
  - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 3.1, 6.1, 6.2_

- [x] 3. Add folder error codes to constants
  - Add FOLDER_NOT_FOUND, DUPLICATE_FOLDER_NAME, FOLDER_NAME_TOO_LONG, FOLDER_NAME_EMPTY, INVALID_PARENT_FOLDER to ERROR_CODES in backend/src/constants/index.ts
  - _Requirements: 1.5, 3.2_

- [x] 4. Implement folder service layer
  - [x] 4.1 Create backend/src/services/folder.service.ts with createFolder function
    - Validate folder name (1-200 chars, non-empty after trim)
    - Verify class exists and belongs to teacher
    - Verify parent folder exists and belongs to same class (if parentId provided)
    - Insert folder record with UUID, class_id, parent_id, name
    - Handle unique constraint violations → DUPLICATE_FOLDER_NAME
    - Handle foreign key violations → NOT_FOUND or INVALID_PARENT_FOLDER
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_
  
  - [x] 4.2 Write property test for folder creation
    - **Property 1: Folder Creation with Valid Input**
    - **Validates: Requirements 1.1, 1.6, 1.7, 1.8**
  
  - [x] 4.3 Write property test for subfolder creation
    - **Property 2: Subfolder Creation**
    - **Validates: Requirements 1.2**
  
  - [x] 4.4 Write property test for folder name uniqueness
    - **Property 3: Folder Name Uniqueness Within Parent**
    - **Validates: Requirements 1.5, 3.2, 8.6**
  
  - [x] 4.5 Write property test for folder operation authorization
    - **Property 4: Authorization for Folder Operations**
    - **Validates: Requirements 1.4, 3.5, 4.5, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7**

- [x] 5. Implement folder query functions
  - [x] 5.1 Add getRootContents function to folder.service.ts
    - Query folders where parent_id IS NULL and class_id matches
    - Query files where folder_id IS NULL and class_id matches
    - Sort folders by created_at DESC, files by uploaded_at DESC
    - Return FolderContents with folders array first, then files array
    - _Requirements: 2.1, 2.6_
  
  - [x] 5.2 Add getFolderContents function to folder.service.ts
    - Verify folder exists and teacher owns the class
    - Query subfolders where parent_id equals folderId
    - Query files where folder_id equals folderId
    - Sort by creation date (newest first), folders before files
    - Return FolderContents structure
    - _Requirements: 2.2, 2.5, 2.6_
  
  - [x] 5.3 Add getBreadcrumbPath function to folder.service.ts
    - Recursively query parent folders up to NULL using parent_id
    - Build array from root to current folder with id and name
    - Return BreadcrumbSegment array
    - _Requirements: 2.3_
  
  - [x] 5.4 Write property test for root contents query
    - **Property 6: Root Contents Query**
    - **Validates: Requirements 2.1, 2.6**
  
  - [x] 5.5 Write property test for folder contents query
    - **Property 7: Folder Contents Query**
    - **Validates: Requirements 2.2, 2.5, 2.6**
  
  - [x] 5.6 Write property test for breadcrumb path computation
    - **Property 8: Breadcrumb Path Computation**
    - **Validates: Requirements 2.3**

- [x] 6. Implement folder rename and delete operations
  - [x] 6.1 Add renameFolder function to folder.service.ts
    - Validate new name (1-200 chars, non-empty after trim)
    - Verify folder exists and teacher owns the class
    - Check for duplicate sibling name
    - Update name and updated_at timestamp
    - Return updated Folder record
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_
  
  - [x] 6.2 Add deleteFolder function to folder.service.ts
    - Verify folder exists and teacher owns the class
    - Query all files in folder and descendant folders recursively
    - Use transaction to delete folder (CASCADE will handle children)
    - Delete physical files from storage after DB deletion succeeds
    - Log errors for partial physical deletions but complete DB transaction
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_
  
  - [ ] 6.3 Write property test for folder rename preserving structure
    - **Property 9: Folder Rename Preserves Structure**
    - **Validates: Requirements 3.1, 3.3, 3.4**
  
  - [ ] 6.4 Write property test for cascade delete
    - **Property 10: Cascade Delete Removes All Descendants**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 8.5**
  
  - [ ] 6.5 Write property test for class deletion cascade
    - **Property 11: Class Deletion Cascades to Folders**
    - **Validates: Requirements 8.4**

- [x] 7. Add folder API routes
  - [x] 7.1 Create backend/src/routes/folder.routes.ts with POST /api/classes/:classId/folders endpoint
    - Use authenticate and authorizeClass middleware
    - Extract name and parentId from body
    - Call createFolder service function
    - Return 201 with created Folder or error responses
    - _Requirements: 9.1, 10.1, 10.2_
  
  - [x] 7.2 Add GET /api/classes/:classId/folders endpoint to folder.routes.ts
    - Use authenticate and authorizeClass middleware
    - Call getRootContents service function
    - Return 200 with FolderContents or error responses
    - _Requirements: 9.3, 10.5_
  
  - [x] 7.3 Add GET /api/folders/:folderId/contents endpoint to folder.routes.ts
    - Use authenticate middleware
    - Verify folder exists and teacher owns class (inline authorization)
    - Call getFolderContents service function
    - Return 200 with FolderContents or error responses
    - _Requirements: 9.2, 10.5_
  
  - [x] 7.4 Add GET /api/folders/:folderId/path endpoint to folder.routes.ts
    - Use authenticate middleware
    - Verify folder exists and teacher owns class
    - Call getBreadcrumbPath service function
    - Return 200 with BreadcrumbSegment array or error responses
    - _Requirements: 9.6, 10.5_
  
  - [x] 7.5 Add PUT /api/folders/:folderId endpoint to folder.routes.ts
    - Use authenticate middleware
    - Verify folder exists and teacher owns class
    - Extract name from body
    - Call renameFolder service function
    - Return 200 with updated Folder or error responses
    - _Requirements: 9.4, 10.3_
  
  - [x] 7.6 Add DELETE /api/folders/:folderId endpoint to folder.routes.ts
    - Use authenticate middleware
    - Verify folder exists and teacher owns class
    - Call deleteFolder service function
    - Return 204 on success or error responses
    - _Requirements: 9.5, 10.4_

- [x] 8. Modify file service for folder support
  - [x] 8.1 Update uploadFile function in backend/src/services/file.service.ts
    - Add optional folderId parameter
    - If folderId provided, verify folder exists and belongs to same class
    - Include folder_id in INSERT statement
    - Return FileRecord with folderId populated
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  
  - [x] 8.2 Add moveFile function to file.service.ts
    - Accept fileId, teacherId, and folderId (string | null)
    - Verify file exists and teacher owns the class
    - If folderId not null, verify folder exists and belongs to same class
    - Update file's folder_id and updated_at
    - Return updated FileRecord
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_
  
  - [x] 8.3 Add getFilesByFolder function to search.service.ts
    - Accept folderId (string | null), classId, and FileListQuery
    - Filter files by folder_id = folderId AND class_id = classId
    - Apply existing search, filter, sort logic
    - Return FileRecord array
    - _Requirements: 7.1, 7.2, 7.3_
  
  - [ ]* 8.4 Write property test for file upload to folder
    - **Property 12: File Upload to Folder**
    - **Validates: Requirements 5.1, 5.3**
  
  - [ ]* 8.5 Write property test for file upload to root
    - **Property 13: File Upload to Root**
    - **Validates: Requirements 5.2**
  
  - [ ]* 8.6 Write property test for file move operations
    - **Property 15: File Move Updates Folder Reference**
    - **Property 16: File Move to Root**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4**
  
  - [ ]* 8.7 Write property test for search in folder context
    - **Property 18: Search Works in Folder Context**
    - **Validates: Requirements 7.1**
  
  - [ ]* 8.8 Write property test for file operations invariant
    - **Property 21: File Operations Invariant in Folders**
    - **Validates: Requirements 7.4, 7.5, 7.6**

- [x] 9. Update file API routes for folder context
  - [x] 9.1 Modify POST /api/classes/:classId/files endpoint in file.routes.ts
    - Extract optional folderId from query string or body
    - Pass folderId to uploadFile service function
    - Handle FOLDER_NOT_FOUND error with 404 response
    - _Requirements: 9.7, 5.1, 5.2_
  
  - [x] 9.2 Add PATCH /api/files/:fileId/move endpoint to file.routes.ts
    - Use authenticate and authorizeFile middleware
    - Extract folderId (string | null) from body
    - Call moveFile service function
    - Return 200 with updated FileRecord or error responses
    - _Requirements: 9.8, 6.1, 6.2_
  
  - [x] 9.3 Update GET /api/classes/:classId/files endpoint in file.routes.ts
    - Extract optional folderId query parameter
    - If folderId provided, call getFilesByFolder
    - If folderId not provided, use existing getFilesByClass (backward compatibility)
    - Return 200 with FileRecord array
    - _Requirements: 7.1, 7.2, 7.3_

- [x] 10. Checkpoint - Backend integration testing
  - Run all unit tests and property tests
  - Test database migrations on clean database
  - Verify cascade deletes work correctly
  - Test all API endpoints with Postman or automated tests
  - Ensure backward compatibility with existing file operations
  - Ensure all tests pass, ask the user if questions arise

- [x] 11. Create FolderTree frontend component
  - [x] 11.1 Create frontend/src/components/FolderTree.tsx
    - Accept props: classId, currentFolderId, onFolderSelect, onFolderCreate, onFolderRename, onFolderDelete
    - Fetch root folders on mount using GET /api/classes/:classId/folders
    - Fetch subfolders when folder expanded using GET /api/folders/:folderId/contents
    - Display folder names with expand/collapse icons
    - Show create, rename, delete action icons for each folder
    - Highlight currently selected folder
    - _Requirements: 2.1, 2.2, 2.4_
  
  - [ ]* 11.2 Write unit tests for FolderTree component
    - Test folder rendering and expansion
    - Test folder selection callback
    - Test action button visibility

- [x] 12. Create Breadcrumb frontend component
  - [x] 12.1 Create frontend/src/components/Breadcrumb.tsx
    - Accept props: path (BreadcrumbSegment[]), onNavigate
    - Display path segments separated by "/" or ">" symbol
    - Make each segment clickable to trigger onNavigate callback
    - Highlight current folder (last segment)
    - _Requirements: 2.3, 2.4_
  
  - [ ]* 12.2 Write unit tests for Breadcrumb component
    - Test path rendering
    - Test navigation click handlers

- [x] 13. Create FolderModal frontend component
  - [x] 13.1 Create frontend/src/components/FolderModal.tsx
    - Accept props: isOpen, mode ('create' | 'rename'), initialName, onSave, onClose
    - Display input field for folder name with 200 char limit
    - Validate non-empty name before allowing save
    - Call onSave with folder name on submit
    - Call onClose on cancel or backdrop click
    - _Requirements: 1.1, 1.2, 3.1_
  
  - [ ]* 13.2 Write unit tests for FolderModal
    - Test input validation
    - Test save and cancel callbacks

- [x] 14. Add folder API functions to frontend
  - [x] 14.1 Create frontend/src/api/folder.api.ts
    - Implement createFolder(classId, name, parentId?) → POST /api/classes/:classId/folders
    - Implement getFolderContents(folderId) → GET /api/folders/:folderId/contents
    - Implement getRootContents(classId) → GET /api/classes/:classId/folders
    - Implement getBreadcrumbPath(folderId) → GET /api/folders/:folderId/path
    - Implement renameFolder(folderId, name) → PUT /api/folders/:folderId
    - Implement deleteFolder(folderId) → DELETE /api/folders/:folderId
    - Implement moveFile(fileId, folderId) → PATCH /api/files/:fileId/move
    - Use api.ts helper with JWT token for all requests
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.8_

- [x] 15. Integrate folder navigation into ClassPage
  - [x] 15.1 Modify frontend/src/pages/ClassPage.tsx
    - Add currentFolderId state (string | null) with initial null for root
    - Add breadcrumbPath state (BreadcrumbSegment[])
    - Integrate FolderTree component with classId and currentFolderId
    - Integrate Breadcrumb component above FileList
    - Implement onFolderSelect handler to update currentFolderId and fetch breadcrumb
    - Implement onFolderCreate handler to show FolderModal and call createFolder API
    - Implement onFolderRename handler to show FolderModal and call renameFolder API
    - Implement onFolderDelete handler to show confirmation and call deleteFolder API
    - Pass currentFolderId to FileList for filtering
    - Pass currentFolderId to FileUploadModal for upload context
    - Fetch breadcrumb path when currentFolderId changes
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 1.1, 1.2, 3.1, 4.1_

- [x] 16. Update FileUploadModal for folder context
  - [x] 16.1 Modify frontend/src/components/FileUploadModal.tsx
    - Accept optional folderId prop
    - Include folderId in upload request if provided
    - Update API call to pass folderId parameter
    - _Requirements: 5.1, 5.2_

- [x] 17. Update FileList for folder filtering and move action
  - [x] 17.1 Modify frontend/src/components/FileList.tsx
    - Accept optional currentFolderId prop
    - Filter displayed files based on currentFolderId
    - Add "Move to Folder" action in file context menu
    - Implement folder selection dialog for move action
    - Call moveFile API when user selects target folder
    - Refresh file list after successful move
    - _Requirements: 6.1, 6.2, 7.1, 7.2, 7.3_

- [x] 18. Update file hooks for folder support
  - [x] 18.1 Modify frontend/src/hooks/useFiles.ts
    - Update uploadFile function to accept optional folderId parameter
    - Update getFilesByClass to accept optional folderId parameter
    - Add moveFile function that calls API and refreshes file list
    - _Requirements: 5.1, 5.2, 6.1, 6.2, 7.1, 7.2, 7.3_

- [x] 19. Final checkpoint - End-to-end testing
  - Test complete folder creation and navigation flow
  - Test file upload to folders
  - Test file move between folders and to root
  - Test folder rename and delete with cascade
  - Test search, filter, sort within folder context
  - Test breadcrumb navigation
  - Verify existing file operations work in folder context
  - Test authorization (reject operations on non-owned classes)
  - Verify backward compatibility with root-level files
  - Ensure all tests pass, ask the user if questions arise

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at backend and frontend integration points
- Property tests validate universal correctness properties using fast-check library (100+ iterations per property)
- Unit tests validate specific examples, error cases, and component behavior
- All folder operations require JWT authentication and class ownership verification
- Database CASCADE DELETE constraints handle referential integrity for folder and file deletions
- Existing file operations (view, edit, delete, preview) work identically for files in folders and at root level
