/**
 * Tests for folder query functions
 * Feature: klasor-hiyerarsi
 * Tests for getRootContents, getFolderContents, and getBreadcrumbPath
 */

import dotenv from 'dotenv';
import path from 'path';

// Load .env before any DB connections are made
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fc from 'fast-check';
import { query, runMigrations, closePool } from '../db';
import {
  createFolder,
  getRootContents,
  getFolderContents,
  getBreadcrumbPath,
} from './folder.service';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function createTestTeacher(): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO teachers (username, full_name, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [
      `testteacher_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      'Test Teacher',
      '$2b$10$testhashdoesnotmatterforfoldertest',
    ]
  );
  return result.rows[0].id;
}

async function createTestClass(teacherId: string): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO classes (teacher_id, name)
     VALUES ($1, $2)
     RETURNING id`,
    [teacherId, `Test Class ${Date.now()}`]
  );
  return result.rows[0].id;
}

async function createTestFile(
  classId: string,
  folderId: string | null,
  displayName: string
): Promise<string> {
  const result = await query<{ id: string }>(
    `INSERT INTO files (class_id, display_name, storage_path, file_extension, size_bytes, category, folder_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [classId, displayName, `/test/${displayName}`, 'txt', 100, 'performans', folderId]
  );
  return result.rows[0].id;
}

async function deleteTestTeacher(teacherId: string): Promise<void> {
  await query('DELETE FROM teachers WHERE id = $1', [teacherId]);
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('Folder Query Functions – Unit Tests', () => {
  let teacherId: string;
  let classId: string;

  beforeAll(async () => {
    await runMigrations();
    teacherId = await createTestTeacher();
    classId = await createTestClass(teacherId);
  });

  afterAll(async () => {
    await deleteTestTeacher(teacherId);
    await closePool();
  });

  describe('getRootContents', () => {
    it('should return folders and files at root level sorted correctly', async () => {
      // Create folders at root
      const folder1 = await createFolder(classId, teacherId, 'Root Folder 1');
      const folder2 = await createFolder(classId, teacherId, 'Root Folder 2');

      // Create files at root
      const file1 = await createTestFile(classId, null, 'Root File 1.txt');
      const file2 = await createTestFile(classId, null, 'Root File 2.txt');

      // Get root contents
      const contents = await getRootContents(classId, teacherId);

      // Verify folders are returned
      expect(contents.folders.length).toBeGreaterThanOrEqual(2);
      expect(contents.folders.some((f) => f.id === folder1.id)).toBe(true);
      expect(contents.folders.some((f) => f.id === folder2.id)).toBe(true);

      // Verify files are returned
      expect(contents.files.length).toBeGreaterThanOrEqual(2);
      expect(contents.files.some((f) => f.id === file1)).toBe(true);
      expect(contents.files.some((f) => f.id === file2)).toBe(true);

      // Verify folders are sorted by created_at DESC (newest first)
      const folderIndices = [
        contents.folders.findIndex((f) => f.id === folder1.id),
        contents.folders.findIndex((f) => f.id === folder2.id),
      ];
      expect(folderIndices[1]).toBeLessThan(folderIndices[0]); // folder2 created later, should come first

      // Clean up
      await query('DELETE FROM files WHERE id IN ($1, $2)', [file1, file2]);
      await query('DELETE FROM folders WHERE id IN ($1, $2)', [folder1.id, folder2.id]);
    });

    it('should throw NOT_FOUND for non-existent class', async () => {
      const nonExistentClassId = '00000000-0000-0000-0000-000000000000';

      await expect(getRootContents(nonExistentClassId, teacherId)).rejects.toThrow(
        'Sınıf bulunamadı'
      );
    });

    it('should throw FORBIDDEN when teacher does not own the class', async () => {
      const otherTeacherId = await createTestTeacher();

      await expect(getRootContents(classId, otherTeacherId)).rejects.toThrow(
        'Bu kaynağa erişim izniniz yok'
      );

      await deleteTestTeacher(otherTeacherId);
    });
  });

  // Feature: klasor-hiyerarsi, Property 6: Root Contents Query
  describe('Property 6: Root Contents Query', () => {
    it('should return exactly those folders and files where parent_id/folder_id is null, with folders before files', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 0, max: 5 }), // number of root folders
          fc.integer({ min: 0, max: 5 }), // number of non-root folders (to verify they're excluded)
          fc.integer({ min: 0, max: 5 }), // number of root files
          fc.integer({ min: 0, max: 5 }), // number of non-root files (to verify they're excluded)
          async (numRootFolders, numNonRootFolders, numRootFiles, numNonRootFiles) => {
            // Setup: Create a fresh class for this test iteration
            const iterationTeacherId = await createTestTeacher();
            const iterationClassId = await createTestClass(iterationTeacherId);

            const createdRootFolderIds: string[] = [];
            const createdNonRootFolderIds: string[] = [];
            const createdRootFileIds: string[] = [];
            const createdNonRootFileIds: string[] = [];

            try {
              // Create root-level folders
              for (let i = 0; i < numRootFolders; i++) {
                const folder = await createFolder(
                  iterationClassId,
                  iterationTeacherId,
                  `RootFolder_${i}_${Math.random().toString(36).slice(2)}`
                );
                createdRootFolderIds.push(folder.id);
              }

              // Create at least one non-root folder (if we want to test exclusion)
              if (numNonRootFolders > 0 && createdRootFolderIds.length > 0) {
                // Pick a random root folder as parent
                const parentFolderId = createdRootFolderIds[0];
                for (let i = 0; i < numNonRootFolders; i++) {
                  const folder = await createFolder(
                    iterationClassId,
                    iterationTeacherId,
                    `SubFolder_${i}_${Math.random().toString(36).slice(2)}`,
                    parentFolderId
                  );
                  createdNonRootFolderIds.push(folder.id);
                }
              }

              // Create root-level files (folder_id = null)
              for (let i = 0; i < numRootFiles; i++) {
                const fileId = await createTestFile(
                  iterationClassId,
                  null,
                  `RootFile_${i}_${Math.random().toString(36).slice(2)}.txt`
                );
                createdRootFileIds.push(fileId);
              }

              // Create non-root files (if we have folders to put them in)
              if (numNonRootFiles > 0 && createdRootFolderIds.length > 0) {
                const targetFolderId = createdRootFolderIds[0];
                for (let i = 0; i < numNonRootFiles; i++) {
                  const fileId = await createTestFile(
                    iterationClassId,
                    targetFolderId,
                    `NonRootFile_${i}_${Math.random().toString(36).slice(2)}.txt`
                  );
                  createdNonRootFileIds.push(fileId);
                }
              }

              // Execute: Query root contents
              const contents = await getRootContents(iterationClassId, iterationTeacherId);

              // Verify: Only root-level folders are returned
              const returnedFolderIds = contents.folders.map((f) => f.id);
              for (const rootFolderId of createdRootFolderIds) {
                expect(returnedFolderIds).toContain(rootFolderId);
              }
              for (const nonRootFolderId of createdNonRootFolderIds) {
                expect(returnedFolderIds).not.toContain(nonRootFolderId);
              }

              // Verify: Only root-level files are returned
              const returnedFileIds = contents.files.map((f) => f.id);
              for (const rootFileId of createdRootFileIds) {
                expect(returnedFileIds).toContain(rootFileId);
              }
              for (const nonRootFileId of createdNonRootFileIds) {
                expect(returnedFileIds).not.toContain(nonRootFileId);
              }

              // Verify: All returned folders have parent_id = null
              for (const folder of contents.folders) {
                if (createdRootFolderIds.includes(folder.id)) {
                  expect(folder.parentId).toBeNull();
                }
              }

              // Verify: All returned files have folder_id = null
              for (const file of contents.files) {
                if (createdRootFileIds.includes(file.id)) {
                  expect(file.folderId).toBeNull();
                }
              }

              // Verify: Structure has folders appearing before files
              // The result structure itself guarantees this (folders array comes before files array)
              expect(contents).toHaveProperty('folders');
              expect(contents).toHaveProperty('files');
              expect(Array.isArray(contents.folders)).toBe(true);
              expect(Array.isArray(contents.files)).toBe(true);

            } finally {
              // Cleanup: Delete the test teacher (cascade will handle class, folders, files)
              await deleteTestTeacher(iterationTeacherId);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('getFolderContents', () => {
    it('should return subfolders and files within a folder sorted correctly', async () => {
      // Create a parent folder
      const parentFolder = await createFolder(classId, teacherId, 'Parent Folder');

      // Create subfolders
      const subfolder1 = await createFolder(
        classId,
        teacherId,
        'Subfolder 1',
        parentFolder.id
      );
      const subfolder2 = await createFolder(
        classId,
        teacherId,
        'Subfolder 2',
        parentFolder.id
      );

      // Create files in the parent folder
      const file1 = await createTestFile(classId, parentFolder.id, 'File 1.txt');
      const file2 = await createTestFile(classId, parentFolder.id, 'File 2.txt');

      // Get folder contents
      const contents = await getFolderContents(parentFolder.id, teacherId);

      // Verify subfolders are returned
      expect(contents.folders.length).toBe(2);
      expect(contents.folders.some((f) => f.id === subfolder1.id)).toBe(true);
      expect(contents.folders.some((f) => f.id === subfolder2.id)).toBe(true);

      // Verify files are returned
      expect(contents.files.length).toBe(2);
      expect(contents.files.some((f) => f.id === file1)).toBe(true);
      expect(contents.files.some((f) => f.id === file2)).toBe(true);

      // Verify subfolders are sorted by created_at DESC
      const folderIndices = [
        contents.folders.findIndex((f) => f.id === subfolder1.id),
        contents.folders.findIndex((f) => f.id === subfolder2.id),
      ];
      expect(folderIndices[1]).toBeLessThan(folderIndices[0]); // subfolder2 created later

      // Clean up
      await query('DELETE FROM files WHERE id IN ($1, $2)', [file1, file2]);
      await query('DELETE FROM folders WHERE id IN ($1, $2, $3)', [
        subfolder1.id,
        subfolder2.id,
        parentFolder.id,
      ]);
    });

    it('should throw FOLDER_NOT_FOUND for non-existent folder', async () => {
      const nonExistentFolderId = '00000000-0000-0000-0000-000000000000';

      await expect(getFolderContents(nonExistentFolderId, teacherId)).rejects.toThrow(
        'Klasör bulunamadı'
      );
    });

    it('should throw FORBIDDEN when teacher does not own the class', async () => {
      const otherTeacherId = await createTestTeacher();
      const folder = await createFolder(classId, teacherId, 'Test Folder');

      await expect(getFolderContents(folder.id, otherTeacherId)).rejects.toThrow(
        'Bu kaynağa erişim izniniz yok'
      );

      await query('DELETE FROM folders WHERE id = $1', [folder.id]);
      await deleteTestTeacher(otherTeacherId);
    });
  });

  // Feature: klasor-hiyerarsi, Property 7: Folder Contents Query
  describe('Property 7: Folder Contents Query', () => {
    it(
      'should return exactly those subfolders and files in a folder, with folders before files and sorted by creation date (newest first)',
      async () => {
        /**
         * **Validates: Requirements 2.2, 2.5, 2.6**
         *
         * For any folder, querying its contents should return exactly those
         * subfolders where parent_id equals the folder's ID and exactly those
         * files where folder_id equals the folder's ID, with folders appearing
         * before files and all items sorted by creation date (newest first).
         */
        await fc.assert(
          fc.asyncProperty(
            fc.integer({ min: 0, max: 5 }), // number of subfolders in the folder
            fc.integer({ min: 0, max: 5 }), // number of files in the folder
            fc.integer({ min: 0, max: 3 }), // number of sibling folders (same parent, different folder)
            fc.integer({ min: 0, max: 3 }), // number of root-level files (to verify exclusion)
            async (numSubfolders, numFiles, numSiblingFolders, numRootFiles) => {
              // Setup: Create a fresh class for this test iteration
              const iterationTeacherId = await createTestTeacher();
              const iterationClassId = await createTestClass(iterationTeacherId);

              const createdSubfolderIds: string[] = [];
              const createdFileIds: string[] = [];
              const createdSiblingFolderIds: string[] = [];
              const createdRootFileIds: string[] = [];
              let targetFolderId: string | null = null;

              try {
                // Create the target folder
                const targetFolder = await createFolder(
                  iterationClassId,
                  iterationTeacherId,
                  `TargetFolder_${Math.random().toString(36).slice(2)}`
                );
                targetFolderId = targetFolder.id;

                // Create subfolders within the target folder
                for (let i = 0; i < numSubfolders; i++) {
                  // Add a delay to ensure different timestamps
                  if (i > 0) {
                    await new Promise((resolve) => setTimeout(resolve, 10));
                  }
                  const subfolder = await createFolder(
                    iterationClassId,
                    iterationTeacherId,
                    `Subfolder_${i}_${Math.random().toString(36).slice(2)}`,
                    targetFolderId
                  );
                  createdSubfolderIds.push(subfolder.id);
                }

                // Create files within the target folder
                for (let i = 0; i < numFiles; i++) {
                  // Add a delay to ensure different timestamps
                  if (i > 0 || numSubfolders > 0) {
                    await new Promise((resolve) => setTimeout(resolve, 10));
                  }
                  const fileId = await createTestFile(
                    iterationClassId,
                    targetFolderId,
                    `File_${i}_${Math.random().toString(36).slice(2)}.txt`
                  );
                  createdFileIds.push(fileId);
                }

                // Create sibling folders (same parent level, should NOT appear in results)
                for (let i = 0; i < numSiblingFolders; i++) {
                  const siblingFolder = await createFolder(
                    iterationClassId,
                    iterationTeacherId,
                    `SiblingFolder_${i}_${Math.random().toString(36).slice(2)}`
                  );
                  createdSiblingFolderIds.push(siblingFolder.id);
                }

                // Create root-level files (should NOT appear in results)
                for (let i = 0; i < numRootFiles; i++) {
                  const rootFileId = await createTestFile(
                    iterationClassId,
                    null,
                    `RootFile_${i}_${Math.random().toString(36).slice(2)}.txt`
                  );
                  createdRootFileIds.push(rootFileId);
                }

                // Execute: Query folder contents
                const contents = await getFolderContents(targetFolderId, iterationTeacherId);

                // Verify: Exactly the correct number of subfolders are returned
                expect(contents.folders.length).toBe(numSubfolders);

                // Verify: Exactly the correct number of files are returned
                expect(contents.files.length).toBe(numFiles);

                // Verify: All returned subfolders have correct parent_id
                const returnedSubfolderIds = contents.folders.map((f) => f.id);
                for (const subfolderId of createdSubfolderIds) {
                  expect(returnedSubfolderIds).toContain(subfolderId);
                }
                for (const folder of contents.folders) {
                  expect(folder.parentId).toBe(targetFolderId);
                }

                // Verify: Sibling folders are NOT included
                for (const siblingFolderId of createdSiblingFolderIds) {
                  expect(returnedSubfolderIds).not.toContain(siblingFolderId);
                }

                // Verify: All returned files have correct folder_id
                const returnedFileIds = contents.files.map((f) => f.id);
                for (const fileId of createdFileIds) {
                  expect(returnedFileIds).toContain(fileId);
                }
                for (const file of contents.files) {
                  expect(file.folderId).toBe(targetFolderId);
                }

                // Verify: Root-level files are NOT included
                for (const rootFileId of createdRootFileIds) {
                  expect(returnedFileIds).not.toContain(rootFileId);
                }

                // Verify: Structure has folders appearing before files
                // The result structure itself guarantees this (folders array comes before files array)
                expect(contents).toHaveProperty('folders');
                expect(contents).toHaveProperty('files');
                expect(Array.isArray(contents.folders)).toBe(true);
                expect(Array.isArray(contents.files)).toBe(true);

                // Verify: Folders are sorted by created_at DESC (newest first)
                if (contents.folders.length > 1) {
                  for (let i = 0; i < contents.folders.length - 1; i++) {
                    const current = contents.folders[i].createdAt.getTime();
                    const next = contents.folders[i + 1].createdAt.getTime();
                    // Current should be >= next (newer or equal)
                    expect(current).toBeGreaterThanOrEqual(next);
                  }
                }

                // Verify: Files are sorted by uploaded_at DESC (newest first)
                if (contents.files.length > 1) {
                  for (let i = 0; i < contents.files.length - 1; i++) {
                    const current = contents.files[i].uploadedAt.getTime();
                    const next = contents.files[i + 1].uploadedAt.getTime();
                    // Current should be >= next (newer or equal)
                    expect(current).toBeGreaterThanOrEqual(next);
                  }
                }
              } finally {
                // Cleanup: Delete the test teacher (cascade will handle class, folders, files)
                await deleteTestTeacher(iterationTeacherId);
              }
            }
          ),
          { numRuns: 100 }
        );
      },
      120_000
    );
  });

  describe('getBreadcrumbPath', () => {
    it('should return correct path from root to current folder', async () => {
      // Create nested folder structure: root -> level1 -> level2 -> level3
      const level1 = await createFolder(classId, teacherId, 'Level 1');
      const level2 = await createFolder(classId, teacherId, 'Level 2', level1.id);
      const level3 = await createFolder(classId, teacherId, 'Level 3', level2.id);

      // Get breadcrumb path for level3
      const path = await getBreadcrumbPath(level3.id);

      // Verify path has 3 segments
      expect(path.length).toBe(3);

      // Verify order: level1 -> level2 -> level3
      expect(path[0].id).toBe(level1.id);
      expect(path[0].name).toBe('Level 1');
      expect(path[1].id).toBe(level2.id);
      expect(path[1].name).toBe('Level 2');
      expect(path[2].id).toBe(level3.id);
      expect(path[2].name).toBe('Level 3');

      // Clean up (cascade will handle children)
      await query('DELETE FROM folders WHERE id = $1', [level1.id]);
    });

    it('should return single segment for root-level folder', async () => {
      const rootFolder = await createFolder(classId, teacherId, 'Root Level Folder');

      const path = await getBreadcrumbPath(rootFolder.id);

      expect(path.length).toBe(1);
      expect(path[0].id).toBe(rootFolder.id);
      expect(path[0].name).toBe('Root Level Folder');

      await query('DELETE FROM folders WHERE id = $1', [rootFolder.id]);
    });

    it('should throw FOLDER_NOT_FOUND for non-existent folder', async () => {
      const nonExistentFolderId = '00000000-0000-0000-0000-000000000000';

      await expect(getBreadcrumbPath(nonExistentFolderId)).rejects.toThrow(
        'Klasör bulunamadı'
      );
    });
  });

  // Feature: klasor-hiyerarsi, Property 8: Breadcrumb Path Computation
  describe('Property 8: Breadcrumb Path Computation', () => {
    it(
      'should return all ancestor folders from root to current folder in correct order',
      async () => {
        /**
         * **Validates: Requirements 2.3**
         *
         * For any folder, the breadcrumb path should consist of all ancestor
         * folders from root to the current folder in order, computed by
         * recursively following parent_id references up to null.
         */
        await fc.assert(
          fc.asyncProperty(
            fc.integer({ min: 1, max: 8 }), // depth of folder hierarchy
            async (depth) => {
              // Setup: Create a fresh class for this test iteration
              const iterationTeacherId = await createTestTeacher();
              const iterationClassId = await createTestClass(iterationTeacherId);

              const createdFolderIds: string[] = [];
              const createdFolderNames: string[] = [];

              try {
                // Create a nested folder structure with the specified depth
                let currentParentId: string | null = null;

                for (let i = 0; i < depth; i++) {
                  const folderName = `Level${i}_${Math.random().toString(36).slice(2)}`;
                  const folder = await createFolder(
                    iterationClassId,
                    iterationTeacherId,
                    folderName,
                    currentParentId || undefined
                  );
                  createdFolderIds.push(folder.id);
                  createdFolderNames.push(folderName);
                  currentParentId = folder.id;
                }

                // The deepest folder is the last one created
                const targetFolderId = createdFolderIds[createdFolderIds.length - 1];

                // Execute: Get breadcrumb path for the deepest folder
                const path = await getBreadcrumbPath(targetFolderId);

                // Verify: Path length matches the depth
                expect(path.length).toBe(depth);

                // Verify: Path segments are in correct order (root to current)
                for (let i = 0; i < depth; i++) {
                  expect(path[i].id).toBe(createdFolderIds[i]);
                  expect(path[i].name).toBe(createdFolderNames[i]);
                }

                // Verify: Each segment (except the first) references the previous as parent
                for (let i = 1; i < depth; i++) {
                  const folderResult = await query<{ parent_id: string | null }>(
                    'SELECT parent_id FROM folders WHERE id = $1',
                    [createdFolderIds[i]]
                  );
                  expect(folderResult.rows[0].parent_id).toBe(createdFolderIds[i - 1]);
                }

                // Verify: First segment (root) has null parent_id
                const rootFolderResult = await query<{ parent_id: string | null }>(
                  'SELECT parent_id FROM folders WHERE id = $1',
                  [createdFolderIds[0]]
                );
                expect(rootFolderResult.rows[0].parent_id).toBeNull();

                // Additional verification: Test breadcrumb for intermediate folders
                if (depth > 2) {
                  // Pick a folder in the middle (not root, not leaf)
                  const middleIndex = Math.floor(depth / 2);
                  const middleFolderId = createdFolderIds[middleIndex];

                  const middlePath = await getBreadcrumbPath(middleFolderId);

                  // Verify: Path length is correct (from root to middle folder)
                  expect(middlePath.length).toBe(middleIndex + 1);

                  // Verify: Path is correct subset of the full path
                  for (let i = 0; i <= middleIndex; i++) {
                    expect(middlePath[i].id).toBe(createdFolderIds[i]);
                    expect(middlePath[i].name).toBe(createdFolderNames[i]);
                  }
                }

                // Additional verification: Test root-level folder
                const rootPath = await getBreadcrumbPath(createdFolderIds[0]);
                expect(rootPath.length).toBe(1);
                expect(rootPath[0].id).toBe(createdFolderIds[0]);
                expect(rootPath[0].name).toBe(createdFolderNames[0]);

              } finally {
                // Cleanup: Delete the test teacher (cascade will handle class, folders)
                await deleteTestTeacher(iterationTeacherId);
              }
            }
          ),
          { numRuns: 100 }
        );
      },
      120_000
    );
  });
});
