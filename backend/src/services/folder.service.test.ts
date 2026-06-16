/**
 * folder.service.ts property-based tests
 * Feature: klasor-hiyerarsi
 *
 * Uses a real test database (same DB as migrations tests).
 * Requires DB to be running and migrations to have been applied.
 */

import dotenv from 'dotenv';
import path from 'path';

// Load .env before any DB connections are made
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import { describe, it, beforeAll, afterAll } from 'vitest';
import fc from 'fast-check';
import { query, runMigrations, closePool } from '../db';
import { createFolder, getRootContents } from './folder.service';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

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

async function deleteTestClass(classId: string): Promise<void> {
  // Cascade will remove folders belonging to this class
  await query('DELETE FROM classes WHERE id = $1', [classId]);
}

async function deleteTestTeacher(teacherId: string): Promise<void> {
  // Cascade will remove classes (and their folders) belonging to this teacher
  await query('DELETE FROM teachers WHERE id = $1', [teacherId]);
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('Folder Service – Property-Based Tests', () => {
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

  // -------------------------------------------------------------------------
  // Feature: klasor-hiyerarsi, Property 2: Subfolder Creation
  // Validates: Requirements 1.2
  // -------------------------------------------------------------------------
  describe('Property 2: Subfolder Creation', () => {
    it(
      'should create a subfolder with parent_id pointing to the parent folder for any valid parent folder and folder name',
      async () => {
        /**
         * **Validates: Requirements 1.2**
         *
         * For any existing folder and valid folder name, creating a subfolder
         * should result in a new folder record with the correct parent_id
         * reference pointing to the parent folder.
         */
        const folderNameArb = fc
          .string({ minLength: 1, maxLength: 200 })
          .filter((s) => s.trim().length > 0);

        const createdParentIds: string[] = [];
        const createdChildIds: string[] = [];

        try {
          await fc.assert(
            fc.asyncProperty(fc.uuid(), folderNameArb, async (parentName, childName) => {
              // Create a parent folder first
              const parentFolder = await createFolder(classId, teacherId, parentName);
              createdParentIds.push(parentFolder.id);

              // Create a subfolder inside the parent
              const childFolder = await createFolder(classId, teacherId, childName, parentFolder.id);
              createdChildIds.push(childFolder.id);

              // Property: the subfolder's parentId must reference the parent folder's id
              if (childFolder.parentId !== parentFolder.id) {
                throw new Error(
                  `Expected parentId ${parentFolder.id}, got ${childFolder.parentId}`
                );
              }

              // Also verify the subfolder belongs to the same class
              if (childFolder.classId !== classId) {
                throw new Error(
                  `Expected classId ${classId}, got ${childFolder.classId}`
                );
              }

              // Clean up immediately to avoid unique constraint issues on next iterations
              await query('DELETE FROM folders WHERE id = $1', [childFolder.id]);
              createdChildIds.pop();
              await query('DELETE FROM folders WHERE id = $1', [parentFolder.id]);
              createdParentIds.pop();
            }),
            { numRuns: 100 }
          );
        } finally {
          // Cleanup any remaining folders in case of unexpected failure
          for (const folderId of createdChildIds) {
            await query('DELETE FROM folders WHERE id = $1', [folderId]).catch(() => {});
          }
          for (const folderId of createdParentIds) {
            await query('DELETE FROM folders WHERE id = $1', [folderId]).catch(() => {});
          }
        }
      },
      60_000
    );
  });

  // -------------------------------------------------------------------------
  // Feature: klasor-hiyerarsi, Property 3: Folder Name Uniqueness Within Parent
  // Validates: Requirements 1.5, 3.2, 8.6
  // -------------------------------------------------------------------------
  describe('Property 3: Folder Name Uniqueness Within Parent', () => {
    it(
      'should reject a second folder with the same name in the same root location, but allow the same name in different locations',
      async () => {
        /**
         * **Validates: Requirements 1.5, 3.2, 8.6**
         *
         * For any folder location (class root or parent folder):
         * - Attempting to create two folders with the same name in that
         *   location must result in the second creation being rejected
         *   with DUPLICATE_FOLDER_NAME.
         * - Creating two folders with the same name in DIFFERENT parent
         *   locations should succeed (same name is allowed in distinct
         *   locations).
         */
        const folderNameArb = fc
          .string({ minLength: 1, maxLength: 200 })
          .filter((s) => s.trim().length > 0);

        await fc.assert(
          fc.asyncProperty(folderNameArb, async (name) => {
            // ── Part A: duplicate at ROOT level must be rejected ──────────
            // Create the first folder at root level
            const first = await createFolder(classId, teacherId, name);

            let duplicateRejected = false;
            try {
              // Attempt to create a second folder with the exact same name
              // at the same root level – this MUST be rejected.
              const second = await createFolder(classId, teacherId, name);
              // If we reach here, the duplicate was NOT rejected – clean up
              // both before failing the property.
              await query('DELETE FROM folders WHERE id = $1', [second.id]);
            } catch (err) {
              const error = err as Error & { code?: string };
              if (error.code === 'DUPLICATE_FOLDER_NAME') {
                duplicateRejected = true;
              } else {
                // Unexpected error – clean up and re-throw
                await query('DELETE FROM folders WHERE id = $1', [first.id]).catch(() => {});
                throw error;
              }
            }

            if (!duplicateRejected) {
              await query('DELETE FROM folders WHERE id = $1', [first.id]).catch(() => {});
              throw new Error(
                `Expected DUPLICATE_FOLDER_NAME error when creating "${name}" twice in the same root location, but no error was thrown`
              );
            }

            // ── Part B: same name in a DIFFERENT parent location is allowed ─
            // Create a parent folder to serve as an alternative location
            const parentFolder = await createFolder(
              classId,
              teacherId,
              // Use a suffix to avoid clashing with the root-level folder
              `__parent_for_${name.slice(0, 170)}`
            );

            let allowedInChild = false;
            let childFolderId: string | null = null;
            try {
              // Creating a folder with the SAME name but INSIDE a parent
              // folder is a different location → must succeed.
              const childFolder = await createFolder(
                classId,
                teacherId,
                name,
                parentFolder.id
              );
              childFolderId = childFolder.id;
              allowedInChild = true;
            } catch (err) {
              const error = err as Error & { code?: string };
              // Any error here is unexpected – clean up and re-throw
              await query('DELETE FROM folders WHERE id = $1', [parentFolder.id]).catch(() => {});
              await query('DELETE FROM folders WHERE id = $1', [first.id]).catch(() => {});
              throw new Error(
                `Unexpected error creating "${name}" in a child location: ${error.message}`
              );
            } finally {
              // Clean up child folder
              if (childFolderId) {
                await query('DELETE FROM folders WHERE id = $1', [childFolderId]).catch(() => {});
              }
              // Clean up parent folder (cascade will remove child if still present)
              await query('DELETE FROM folders WHERE id = $1', [parentFolder.id]).catch(() => {});
              // Clean up root-level first folder
              await query('DELETE FROM folders WHERE id = $1', [first.id]).catch(() => {});
            }

            if (!allowedInChild) {
              throw new Error(
                `Expected same name "${name}" to be allowed in a different (child) location, but it was rejected`
              );
            }
          }),
          { numRuns: 100 }
        );
      },
      120_000
    );
  });

  // -------------------------------------------------------------------------
  // Feature: klasor-hiyerarsi, Property 4: Authorization for Folder Operations
  // Validates: Requirements 1.4, 3.5, 4.5, 10.1, 10.2, 10.3, 10.4, 10.5,
  //            10.6, 10.7
  // -------------------------------------------------------------------------
  describe('Property 4: Authorization for Folder Operations', () => {
    it(
      'should reject folder creation with FORBIDDEN for any teacher who does not own the class',
      async () => {
        /**
         * **Validates: Requirements 1.4, 10.1, 10.2, 10.7**
         *
         * For any createFolder call where the teacherId does not match the
         * class owner, the service MUST throw an error with code FORBIDDEN.
         */
        const folderNameArb = fc
          .string({ minLength: 1, maxLength: 200 })
          .filter((s) => s.trim().length > 0);

        // A second, unrelated teacher who does NOT own `classId`
        const otherTeacherId = await createTestTeacher();

        try {
          await fc.assert(
            fc.asyncProperty(folderNameArb, async (name) => {
              let threw = false;
              let errorCode: string | undefined;

              try {
                await createFolder(classId, otherTeacherId, name);
              } catch (err) {
                threw = true;
                errorCode = (err as Error & { code?: string }).code;
              }

              if (!threw) {
                throw new Error(
                  `Expected FORBIDDEN error when non-owner creates folder "${name}", but no error was thrown`
                );
              }
              if (errorCode !== 'FORBIDDEN') {
                throw new Error(
                  `Expected error code FORBIDDEN, got: ${errorCode}`
                );
              }
            }),
            { numRuns: 100 }
          );
        } finally {
          await deleteTestTeacher(otherTeacherId);
        }
      },
      60_000
    );

    it(
      'should reject folder creation with NOT_FOUND for any non-existent classId',
      async () => {
        /**
         * **Validates: Requirements 10.1, 10.2**
         *
         * For any createFolder call with a classId that does not exist in the
         * database, the service MUST throw an error with code NOT_FOUND.
         */
        const folderNameArb = fc
          .string({ minLength: 1, maxLength: 200 })
          .filter((s) => s.trim().length > 0);

        await fc.assert(
          fc.asyncProperty(fc.uuid(), folderNameArb, async (nonExistentClassId, name) => {
            let threw = false;
            let errorCode: string | undefined;

            try {
              await createFolder(nonExistentClassId, teacherId, name);
            } catch (err) {
              threw = true;
              errorCode = (err as Error & { code?: string }).code;
            }

            if (!threw) {
              throw new Error(
                `Expected NOT_FOUND error for non-existent class, but no error was thrown`
              );
            }
            if (errorCode !== 'NOT_FOUND') {
              throw new Error(
                `Expected error code NOT_FOUND, got: ${errorCode}`
              );
            }
          }),
          { numRuns: 100 }
        );
      },
      60_000
    );

    it(
      'should reject subfolder creation with FORBIDDEN when teacher does not own the class',
      async () => {
        /**
         * **Validates: Requirements 1.4, 10.2**
         *
         * For any createFolder call with a parentId where the teacherId does
         * not match the class owner, the service MUST throw FORBIDDEN.
         */
        const folderNameArb = fc
          .string({ minLength: 1, maxLength: 200 })
          .filter((s) => s.trim().length > 0);

        const otherTeacherId = await createTestTeacher();

        // Create a real parent folder in the owned class
        const parentFolder = await createFolder(classId, teacherId, `__auth_parent_${Date.now()}`);

        try {
          await fc.assert(
            fc.asyncProperty(folderNameArb, async (name) => {
              let threw = false;
              let errorCode: string | undefined;

              try {
                await createFolder(classId, otherTeacherId, name, parentFolder.id);
              } catch (err) {
                threw = true;
                errorCode = (err as Error & { code?: string }).code;
              }

              if (!threw) {
                throw new Error(
                  `Expected FORBIDDEN when non-owner creates subfolder "${name}", but no error was thrown`
                );
              }
              if (errorCode !== 'FORBIDDEN') {
                throw new Error(
                  `Expected error code FORBIDDEN, got: ${errorCode}`
                );
              }
            }),
            { numRuns: 100 }
          );
        } finally {
          await query('DELETE FROM folders WHERE id = $1', [parentFolder.id]).catch(() => {});
          await deleteTestTeacher(otherTeacherId);
        }
      },
      60_000
    );

    it(
      'should reject getRootContents with FORBIDDEN for any teacher who does not own the class',
      async () => {
        /**
         * **Validates: Requirements 3.5, 4.5, 10.1, 10.5, 10.7**
         *
         * For any getRootContents call where the teacherId does not match the
         * class owner, the service MUST throw an error with code FORBIDDEN.
         */
        const otherTeacherId = await createTestTeacher();

        try {
          // Use numRuns=50 since the class ownership is fixed; we just need
          // to confirm the rejection is consistent across invocations.
          await fc.assert(
            fc.asyncProperty(fc.constant(null), async () => {
              let threw = false;
              let errorCode: string | undefined;

              try {
                await getRootContents(classId, otherTeacherId);
              } catch (err) {
                threw = true;
                errorCode = (err as Error & { code?: string }).code;
              }

              if (!threw) {
                throw new Error(
                  `Expected FORBIDDEN when non-owner reads root contents, but no error was thrown`
                );
              }
              if (errorCode !== 'FORBIDDEN') {
                throw new Error(
                  `Expected error code FORBIDDEN, got: ${errorCode}`
                );
              }
            }),
            { numRuns: 50 }
          );
        } finally {
          await deleteTestTeacher(otherTeacherId);
        }
      },
      30_000
    );

    it(
      'should allow the owner to perform all folder operations without authorization errors',
      async () => {
        /**
         * **Validates: Requirements 10.1, 10.2, 10.5**
         *
         * For any folder operation (create, read root contents) performed by
         * the class owner, the operation MUST succeed without throwing
         * FORBIDDEN or NOT_FOUND.
         */
        const folderNameArb = fc
          .string({ minLength: 1, maxLength: 200 })
          .filter((s) => s.trim().length > 0);

        const createdIds: string[] = [];

        try {
          await fc.assert(
            fc.asyncProperty(folderNameArb, async (name) => {
              // Owner should always be able to create a folder
              const folder = await createFolder(classId, teacherId, name);
              createdIds.push(folder.id);

              // Owner should always be able to read root contents
              await getRootContents(classId, teacherId);

              // Clean up
              await query('DELETE FROM folders WHERE id = $1', [folder.id]);
              createdIds.pop();
            }),
            { numRuns: 100 }
          );
        } finally {
          for (const id of createdIds) {
            await query('DELETE FROM folders WHERE id = $1', [id]).catch(() => {});
          }
        }
      },
      60_000
    );
  });

  // -------------------------------------------------------------------------
  // Feature: klasor-hiyerarsi, Property 1: Folder Creation with Valid Input
  // Validates: Requirements 1.1, 1.6, 1.7, 1.8
  // -------------------------------------------------------------------------
  describe('Property 1: Folder Creation with Valid Input', () => {
    it(
      'should create a folder with a unique UUID, correct class_id, trimmed name, and valid timestamps for any valid folder name',
      async () => {
        // Generator: valid folder names (1-200 non-whitespace-only chars)
        const folderNameArb = fc
          .string({ minLength: 1, maxLength: 200 })
          .filter((s) => s.trim().length > 0);

        // Track folders created during this property run so we can clean them up
        const createdFolderIds: string[] = [];

        try {
          await fc.assert(
            fc.asyncProperty(folderNameArb, async (name) => {
              const folder = await createFolder(classId, teacherId, name);

              // Req 1.8 – unique UUID identifier
              fc.pre(typeof folder.id === 'string');
              if (!isUUID(folder.id)) {
                throw new Error(`Expected a UUID id, got: ${folder.id}`);
              }

              // Req 1.1 – folder belongs to the correct class
              if (folder.classId !== classId) {
                throw new Error(
                  `Expected classId ${classId}, got ${folder.classId}`
                );
              }

              // Req 1.6 – name stored with max 200 characters, matches trimmed input
              const expectedName = name.trim();
              if (folder.name !== expectedName) {
                throw new Error(
                  `Expected name "${expectedName}", got "${folder.name}"`
                );
              }
              if (folder.name.length > 200) {
                throw new Error(
                  `Folder name exceeds 200 characters: ${folder.name.length}`
                );
              }

              // Req 1.7 – valid creation timestamp
              if (!(folder.createdAt instanceof Date) || isNaN(folder.createdAt.getTime())) {
                throw new Error(`Invalid createdAt: ${folder.createdAt}`);
              }

              // updatedAt also present and valid
              if (
                !(folder.updatedAt instanceof Date) ||
                isNaN(folder.updatedAt.getTime())
              ) {
                throw new Error(`Invalid updatedAt: ${folder.updatedAt}`);
              }

              // Track for cleanup (unique constraint: same name in same class root
              // would fail on subsequent runs, so delete after verification)
              createdFolderIds.push(folder.id);

              // Clean up immediately so the next iteration with the same name won't
              // hit the unique constraint
              await query('DELETE FROM folders WHERE id = $1', [folder.id]);
              createdFolderIds.pop();
            }),
            { numRuns: 100 }
          );
        } finally {
          // Cleanup any remaining folders in case of unexpected failure
          for (const folderId of createdFolderIds) {
            await query('DELETE FROM folders WHERE id = $1', [folderId]).catch(
              () => {}
            );
          }
        }
      },
      // Generous timeout for 100 DB round-trips
      60_000
    );
  });

  // -------------------------------------------------------------------------
  // Unit Tests for Rename and Delete Operations
  // -------------------------------------------------------------------------

  describe('Unit Tests: Folder Rename', () => {
    it('should rename a folder successfully with valid input', async () => {
      // Import the rename function
      const { renameFolder } = await import('./folder.service');

      // Create a test folder
      const folder = await createFolder(classId, teacherId, 'Original Name');

      try {
        // Rename the folder
        const renamed = await renameFolder(folder.id, teacherId, 'New Name');

        // Verify the rename succeeded
        if (renamed.name !== 'New Name') {
          throw new Error(`Expected name "New Name", got "${renamed.name}"`);
        }
        if (renamed.id !== folder.id) {
          throw new Error(`Expected same id ${folder.id}, got ${renamed.id}`);
        }
        if (renamed.classId !== classId) {
          throw new Error(`Expected same classId ${classId}, got ${renamed.classId}`);
        }

        // Verify updated_at changed
        if (renamed.updatedAt <= folder.updatedAt) {
          throw new Error('Expected updatedAt to be updated');
        }
      } finally {
        await query('DELETE FROM folders WHERE id = $1', [folder.id]).catch(() => {});
      }
    });

    it('should reject rename with FOLDER_NAME_EMPTY for empty name', async () => {
      const { renameFolder } = await import('./folder.service');

      const folder = await createFolder(classId, teacherId, 'Test Folder');

      try {
        let threw = false;
        let errorCode: string | undefined;

        try {
          await renameFolder(folder.id, teacherId, '   ');
        } catch (err) {
          threw = true;
          errorCode = (err as Error & { code?: string }).code;
        }

        if (!threw || errorCode !== 'FOLDER_NAME_EMPTY') {
          throw new Error(`Expected FOLDER_NAME_EMPTY error, got: ${errorCode}`);
        }
      } finally {
        await query('DELETE FROM folders WHERE id = $1', [folder.id]).catch(() => {});
      }
    });

    it('should reject rename with FOLDER_NAME_TOO_LONG for name > 200 chars', async () => {
      const { renameFolder } = await import('./folder.service');

      const folder = await createFolder(classId, teacherId, 'Test Folder');

      try {
        let threw = false;
        let errorCode: string | undefined;

        const longName = 'a'.repeat(201);
        try {
          await renameFolder(folder.id, teacherId, longName);
        } catch (err) {
          threw = true;
          errorCode = (err as Error & { code?: string }).code;
        }

        if (!threw || errorCode !== 'FOLDER_NAME_TOO_LONG') {
          throw new Error(`Expected FOLDER_NAME_TOO_LONG error, got: ${errorCode}`);
        }
      } finally {
        await query('DELETE FROM folders WHERE id = $1', [folder.id]).catch(() => {});
      }
    });

    it('should reject rename with DUPLICATE_FOLDER_NAME when sibling has same name', async () => {
      const { renameFolder } = await import('./folder.service');

      const folder1 = await createFolder(classId, teacherId, 'Folder 1');
      const folder2 = await createFolder(classId, teacherId, 'Folder 2');

      try {
        let threw = false;
        let errorCode: string | undefined;

        try {
          // Try to rename folder2 to folder1's name
          await renameFolder(folder2.id, teacherId, 'Folder 1');
        } catch (err) {
          threw = true;
          errorCode = (err as Error & { code?: string }).code;
        }

        if (!threw || errorCode !== 'DUPLICATE_FOLDER_NAME') {
          throw new Error(`Expected DUPLICATE_FOLDER_NAME error, got: ${errorCode}`);
        }
      } finally {
        await query('DELETE FROM folders WHERE id = $1', [folder1.id]).catch(() => {});
        await query('DELETE FROM folders WHERE id = $1', [folder2.id]).catch(() => {});
      }
    });

    it('should reject rename with FORBIDDEN when teacher does not own class', async () => {
      const { renameFolder } = await import('./folder.service');

      const otherTeacherId = await createTestTeacher();
      const folder = await createFolder(classId, teacherId, 'Test Folder');

      try {
        let threw = false;
        let errorCode: string | undefined;

        try {
          await renameFolder(folder.id, otherTeacherId, 'New Name');
        } catch (err) {
          threw = true;
          errorCode = (err as Error & { code?: string }).code;
        }

        if (!threw || errorCode !== 'FORBIDDEN') {
          throw new Error(`Expected FORBIDDEN error, got: ${errorCode}`);
        }
      } finally {
        await query('DELETE FROM folders WHERE id = $1', [folder.id]).catch(() => {});
        await deleteTestTeacher(otherTeacherId);
      }
    });

    it('should reject rename with FOLDER_NOT_FOUND for non-existent folder', async () => {
      const { renameFolder } = await import('./folder.service');

      let threw = false;
      let errorCode: string | undefined;

      try {
        await renameFolder('00000000-0000-0000-0000-000000000000', teacherId, 'New Name');
      } catch (err) {
        threw = true;
        errorCode = (err as Error & { code?: string }).code;
      }

      if (!threw || errorCode !== 'FOLDER_NOT_FOUND') {
        throw new Error(`Expected FOLDER_NOT_FOUND error, got: ${errorCode}`);
      }
    });
  });

  describe('Unit Tests: Folder Delete', () => {
    it('should delete an empty folder successfully', async () => {
      const { deleteFolder } = await import('./folder.service');

      const folder = await createFolder(classId, teacherId, 'Test Folder');
      const folderId = folder.id;

      // Delete the folder
      await deleteFolder(folderId, teacherId);

      // Verify folder was deleted
      const result = await query('SELECT id FROM folders WHERE id = $1', [folderId]);
      if (result.rows.length > 0) {
        throw new Error('Folder was not deleted from database');
      }
    });

    it('should delete folder with subfolders (cascade)', async () => {
      const { deleteFolder } = await import('./folder.service');

      // Create parent folder and child folders
      const parent = await createFolder(classId, teacherId, 'Parent Folder');
      const child1 = await createFolder(classId, teacherId, 'Child 1', parent.id);
      const child2 = await createFolder(classId, teacherId, 'Child 2', parent.id);

      // Delete the parent
      await deleteFolder(parent.id, teacherId);

      // Verify all folders were deleted (cascade)
      const parentResult = await query('SELECT id FROM folders WHERE id = $1', [parent.id]);
      const child1Result = await query('SELECT id FROM folders WHERE id = $1', [child1.id]);
      const child2Result = await query('SELECT id FROM folders WHERE id = $1', [child2.id]);

      if (parentResult.rows.length > 0 || child1Result.rows.length > 0 || child2Result.rows.length > 0) {
        throw new Error('Cascade delete did not remove all folders');
      }
    });

    it('should reject delete with FORBIDDEN when teacher does not own class', async () => {
      const { deleteFolder } = await import('./folder.service');

      const otherTeacherId = await createTestTeacher();
      const folder = await createFolder(classId, teacherId, 'Test Folder');

      try {
        let threw = false;
        let errorCode: string | undefined;

        try {
          await deleteFolder(folder.id, otherTeacherId);
        } catch (err) {
          threw = true;
          errorCode = (err as Error & { code?: string }).code;
        }

        if (!threw || errorCode !== 'FORBIDDEN') {
          throw new Error(`Expected FORBIDDEN error, got: ${errorCode}`);
        }
      } finally {
        await query('DELETE FROM folders WHERE id = $1', [folder.id]).catch(() => {});
        await deleteTestTeacher(otherTeacherId);
      }
    });

    it('should reject delete with FOLDER_NOT_FOUND for non-existent folder', async () => {
      const { deleteFolder } = await import('./folder.service');

      let threw = false;
      let errorCode: string | undefined;

      try {
        await deleteFolder('00000000-0000-0000-0000-000000000000', teacherId);
      } catch (err) {
        threw = true;
        errorCode = (err as Error & { code?: string }).code;
      }

      if (!threw || errorCode !== 'FOLDER_NOT_FOUND') {
        throw new Error(`Expected FOLDER_NOT_FOUND error, got: ${errorCode}`);
      }
    });
  });
});
