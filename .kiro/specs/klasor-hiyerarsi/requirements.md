# Requirements Document

## Introduction

This document defines requirements for adding a hierarchical folder structure to the existing teacher file management system. The feature enables teachers to organize files within classes using folders and subfolders, providing better content organization while maintaining all existing file management capabilities.

## Glossary

- **Folder_System**: The hierarchical folder management component of the file management system
- **Folder**: A container within a class that can hold files and other folders
- **Root_Folder**: The top-level implicit folder representing the class itself (no parent folder)
- **Parent_Folder**: A folder that contains other folders or files
- **Child_Folder**: A folder contained within another folder
- **Breadcrumb**: A navigation component showing the current folder path from class root to current location
- **File_Manager**: The existing file management subsystem
- **Class**: An existing entity representing a teacher's class
- **File**: An existing entity representing uploaded content with metadata

## Requirements

### Requirement 1: Create Folder Structure

**User Story:** As a teacher, I want to create folders within my classes, so that I can organize files into logical groups.

#### Acceptance Criteria

1. WHEN a teacher creates a folder with a valid name in a class they own, THE Folder_System SHALL create the folder
2. WHEN a teacher creates a folder with a valid name inside an existing folder, THE Folder_System SHALL create the subfolder
3. THE Folder_System SHALL reject folder creation IF the parent class does not exist
4. THE Folder_System SHALL reject folder creation IF the teacher does not own the parent class
5. THE Folder_System SHALL reject folder creation IF a folder with the same name already exists in the same parent location
6. THE Folder_System SHALL store the folder name with maximum length of 200 characters
7. THE Folder_System SHALL record the creation timestamp for each folder
8. THE Folder_System SHALL assign a unique identifier to each folder

### Requirement 2: Navigate Folder Hierarchy

**User Story:** As a teacher, I want to navigate through folders and see breadcrumb navigation, so that I know my current location and can easily move between folders.

#### Acceptance Criteria

1. WHEN a teacher views a class, THE Folder_System SHALL display all folders and files in the root level
2. WHEN a teacher opens a folder, THE Folder_System SHALL display all subfolders and files within that folder
3. WHEN a teacher is viewing a folder, THE Breadcrumb SHALL display the path from class root to current folder
4. WHEN a teacher clicks on a breadcrumb segment, THE Folder_System SHALL navigate to that folder level
5. THE Folder_System SHALL display folder contents sorted by creation date with newest first
6. THE Folder_System SHALL display both folders and files in the same view with folders appearing before files

### Requirement 3: Rename Folder

**User Story:** As a teacher, I want to rename folders, so that I can update folder organization as my needs change.

#### Acceptance Criteria

1. WHEN a teacher renames a folder in a class they own, THE Folder_System SHALL update the folder name
2. THE Folder_System SHALL reject folder rename IF the new name conflicts with an existing folder in the same parent location
3. THE Folder_System SHALL preserve all contained files and subfolders WHEN a folder is renamed
4. THE Folder_System SHALL update the last modified timestamp WHEN a folder is renamed
5. THE Folder_System SHALL reject folder rename IF the teacher does not own the parent class

### Requirement 4: Delete Folder

**User Story:** As a teacher, I want to delete folders, so that I can remove unnecessary organizational structures.

#### Acceptance Criteria

1. WHEN a teacher deletes an empty folder from a class they own, THE Folder_System SHALL remove the folder
2. WHEN a teacher deletes a folder containing files, THE Folder_System SHALL remove the folder and all contained files from the database
3. WHEN a teacher deletes a folder containing subfolders, THE Folder_System SHALL remove the folder and all nested subfolders and files
4. WHEN the Folder_System deletes files as part of folder deletion, THE File_Manager SHALL delete the physical files from storage
5. THE Folder_System SHALL reject folder deletion IF the teacher does not own the parent class

### Requirement 5: Upload Files to Folders

**User Story:** As a teacher, I want to upload files directly to specific folders, so that new files are immediately organized.

#### Acceptance Criteria

1. WHEN a teacher uploads a file to a folder in a class they own, THE File_Manager SHALL store the file with the folder as its parent
2. WHEN a teacher uploads a file to the class root (no folder selected), THE File_Manager SHALL store the file with no parent folder
3. THE File_Manager SHALL maintain all existing file metadata (display name, category, extension, size, mime type) WHEN uploading to folders
4. THE File_Manager SHALL validate file upload permissions based on class ownership before accepting uploads to folders

### Requirement 6: Move Files Between Folders

**User Story:** As a teacher, I want to move files between folders, so that I can reorganize content as needed.

#### Acceptance Criteria

1. WHEN a teacher moves a file to a different folder in the same class, THE File_Manager SHALL update the file's parent folder
2. WHEN a teacher moves a file to the class root (removing from folder), THE File_Manager SHALL update the file to have no parent folder
3. THE File_Manager SHALL preserve all file metadata (display name, category, extension, timestamps) WHEN moving files
4. THE File_Manager SHALL update the file's last modified timestamp WHEN a file is moved
5. THE File_Manager SHALL reject file moves IF the teacher does not own the class

### Requirement 7: Maintain File Management Features

**User Story:** As a teacher, I want all existing file features to work within folders, so that folder organization doesn't disrupt my workflow.

#### Acceptance Criteria

1. WHEN a teacher views files in any folder, THE File_Manager SHALL support searching files by display name
2. WHEN a teacher views files in any folder, THE File_Manager SHALL support filtering by category (performans, proje)
3. WHEN a teacher views files in any folder, THE File_Manager SHALL support sorting by display name, category, and upload date
4. WHEN a teacher edits file metadata (display name, category) for files in folders, THE File_Manager SHALL apply changes as in the current system
5. WHEN a teacher deletes a file from a folder, THE File_Manager SHALL remove both the database record and physical file
6. WHEN a teacher previews or edits file content in folders, THE File_Manager SHALL provide the same preview and editing capabilities as the current system

### Requirement 8: Folder Data Persistence

**User Story:** As a system administrator, I want folder data stored reliably in PostgreSQL, so that folder structures persist across sessions.

#### Acceptance Criteria

1. THE Folder_System SHALL store each folder with a unique UUID identifier
2. THE Folder_System SHALL store the relationship between folders and their parent folders using nullable foreign keys
3. THE Folder_System SHALL store the relationship between folders and their parent classes using non-nullable foreign keys
4. WHEN a class is deleted, THE Folder_System SHALL delete all folders belonging to that class (cascade delete)
5. WHEN a folder is deleted, THE Folder_System SHALL delete all child folders recursively (cascade delete)
6. THE Folder_System SHALL enforce unique folder names within the same parent location using database constraints
7. THE File_Manager SHALL store the relationship between files and folders using nullable foreign keys (null represents root level)

### Requirement 9: Folder API Endpoints

**User Story:** As a frontend developer, I want RESTful API endpoints for folder operations, so that I can integrate folder functionality into the UI.

#### Acceptance Criteria

1. THE Folder_System SHALL provide a POST endpoint to create folders with class ID and optional parent folder ID
2. THE Folder_System SHALL provide a GET endpoint to retrieve folder contents (subfolders and files) by folder ID
3. THE Folder_System SHALL provide a GET endpoint to retrieve class root contents (folders and files with no parent folder)
4. THE Folder_System SHALL provide a PUT endpoint to rename folders by folder ID
5. THE Folder_System SHALL provide a DELETE endpoint to delete folders by folder ID
6. THE Folder_System SHALL provide a GET endpoint to retrieve breadcrumb path for a given folder ID
7. THE File_Manager SHALL accept an optional folder ID parameter in the file upload endpoint
8. THE File_Manager SHALL provide a PATCH endpoint to move files by updating the folder ID

### Requirement 10: Authentication and Authorization

**User Story:** As a teacher, I want folder operations to respect my class ownership, so that I can only manage folders in my own classes.

#### Acceptance Criteria

1. THE Folder_System SHALL require JWT authentication for all folder operations
2. THE Folder_System SHALL verify that the authenticated teacher owns the class WHEN creating folders
3. THE Folder_System SHALL verify that the authenticated teacher owns the class WHEN renaming folders
4. THE Folder_System SHALL verify that the authenticated teacher owns the class WHEN deleting folders
5. THE Folder_System SHALL verify that the authenticated teacher owns the class WHEN retrieving folder contents
6. THE Folder_System SHALL return a 401 status code IF no valid JWT token is provided
7. THE Folder_System SHALL return a 403 status code IF the teacher does not own the class containing the folder

