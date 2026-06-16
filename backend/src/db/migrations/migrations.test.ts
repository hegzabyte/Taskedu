/**
 * Migration Tests
 * Verifies database migrations create correct schema structure
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { query, runMigrations, closePool } from '../index';

describe('Database Migrations', () => {
  beforeAll(async () => {
    // Run all migrations
    await runMigrations();
  });

  afterAll(async () => {
    await closePool();
  });

  describe('Migration 004: folders table', () => {
    it('should create folders table with correct columns', async () => {
      const result = await query(`
        SELECT column_name, data_type, character_maximum_length, is_nullable
        FROM information_schema.columns
        WHERE table_name = 'folders'
        ORDER BY ordinal_position
      `);

      expect(result.rows.length).toBeGreaterThan(0);

      const columns = result.rows.reduce((acc, row) => {
        acc[row.column_name] = row;
        return acc;
      }, {} as Record<string, any>);

      // Verify all required columns exist
      expect(columns.id).toBeDefined();
      expect(columns.id.data_type).toBe('uuid');
      expect(columns.id.is_nullable).toBe('NO');

      expect(columns.class_id).toBeDefined();
      expect(columns.class_id.data_type).toBe('uuid');
      // Migration 011 made class_id nullable to support subject-level root folders
      expect(columns.class_id.is_nullable).toBe('YES');

      expect(columns.parent_id).toBeDefined();
      expect(columns.parent_id.data_type).toBe('uuid');
      expect(columns.parent_id.is_nullable).toBe('YES'); // nullable for root folders

      expect(columns.name).toBeDefined();
      expect(columns.name.data_type).toBe('character varying');
      expect(columns.name.character_maximum_length).toBe(200);
      expect(columns.name.is_nullable).toBe('NO');

      expect(columns.created_at).toBeDefined();
      expect(columns.created_at.data_type).toBe('timestamp with time zone');
      expect(columns.created_at.is_nullable).toBe('NO');

      expect(columns.updated_at).toBeDefined();
      expect(columns.updated_at.data_type).toBe('timestamp with time zone');
      expect(columns.updated_at.is_nullable).toBe('NO');
    });

    it('should create primary key on id column', async () => {
      const result = await query(`
        SELECT constraint_name, constraint_type
        FROM information_schema.table_constraints
        WHERE table_name = 'folders' AND constraint_type = 'PRIMARY KEY'
      `);

      expect(result.rows.length).toBe(1);
    });

    it('should create foreign key constraint on class_id with CASCADE DELETE', async () => {
      const result = await query(`
        SELECT 
          tc.constraint_name,
          rc.delete_rule
        FROM information_schema.table_constraints tc
        JOIN information_schema.referential_constraints rc
          ON tc.constraint_name = rc.constraint_name
        WHERE tc.table_name = 'folders' 
          AND tc.constraint_type = 'FOREIGN KEY'
          AND tc.constraint_name LIKE '%class_id%'
      `);

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].delete_rule).toBe('CASCADE');
    });

    it('should create foreign key constraint on parent_id with CASCADE DELETE', async () => {
      const result = await query(`
        SELECT 
          tc.constraint_name,
          rc.delete_rule
        FROM information_schema.table_constraints tc
        JOIN information_schema.referential_constraints rc
          ON tc.constraint_name = rc.constraint_name
        WHERE tc.table_name = 'folders' 
          AND tc.constraint_type = 'FOREIGN KEY'
          AND tc.constraint_name LIKE '%parent_id%'
      `);

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].delete_rule).toBe('CASCADE');
    });

    it('should create unique indexes for folder name uniqueness (partial indexes after migration 011)', async () => {
      // Migration 011 replaced the original UNIQUE constraint with two partial unique indexes:
      // 1. idx_folders_unique_with_class  — for rows where class_id IS NOT NULL
      // 2. idx_folders_unique_subject_root — for subject-root rows where class_id IS NULL

      const result = await query(`
        SELECT indexname
        FROM pg_indexes
        WHERE tablename = 'folders'
          AND indexname IN ('idx_folders_unique_with_class', 'idx_folders_unique_subject_root')
        ORDER BY indexname
      `);

      const indexNames = result.rows.map((r: any) => r.indexname as string);
      expect(indexNames).toContain('idx_folders_unique_with_class');
      expect(indexNames).toContain('idx_folders_unique_subject_root');
    });

    it('should create index on class_id column', async () => {
      const result = await query(`
        SELECT indexname
        FROM pg_indexes
        WHERE tablename = 'folders' AND indexname = 'idx_folders_class_id'
      `);

      expect(result.rows.length).toBe(1);
    });

    it('should create index on parent_id column', async () => {
      const result = await query(`
        SELECT indexname
        FROM pg_indexes
        WHERE tablename = 'folders' AND indexname = 'idx_folders_parent_id'
      `);

      expect(result.rows.length).toBe(1);
    });
  });

  describe('Migration 005: folder_id column in files table', () => {
    it('should add folder_id column to files table', async () => {
      const result = await query(`
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_name = 'files' AND column_name = 'folder_id'
      `);

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].data_type).toBe('uuid');
      expect(result.rows[0].is_nullable).toBe('YES'); // nullable for root-level files
    });

    it('should create foreign key constraint on folder_id with CASCADE DELETE', async () => {
      const result = await query(`
        SELECT 
          tc.constraint_name,
          rc.delete_rule
        FROM information_schema.table_constraints tc
        JOIN information_schema.referential_constraints rc
          ON tc.constraint_name = rc.constraint_name
        WHERE tc.table_name = 'files' 
          AND tc.constraint_type = 'FOREIGN KEY'
          AND tc.constraint_name LIKE '%folder_id%'
      `);

      expect(result.rows.length).toBe(1);
      expect(result.rows[0].delete_rule).toBe('CASCADE');
    });

    it('should create index on folder_id column', async () => {
      const result = await query(`
        SELECT indexname
        FROM pg_indexes
        WHERE tablename = 'files' AND indexname = 'idx_files_folder_id'
      `);

      expect(result.rows.length).toBe(1);
    });
  });
});
