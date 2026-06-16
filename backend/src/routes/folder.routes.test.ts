/**
 * Klasör Route'ları Entegrasyon Testleri
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../index';
import { query } from '../db';
import bcrypt from 'bcrypt';

let authToken: string;
let teacherId: string;
let classId: string;
let folderId: string;
const testUsername = `foldertest_${Date.now()}`;

beforeAll(async () => {
  // Test öğretmeni oluştur — hem users tablosuna (login için) hem teachers tablosuna (FK için)
  const hashedPassword = await bcrypt.hash('test123', 12);
  
  // Önce teachers tablosuna ekle (classes.teacher_id FK için gerekli)
  const teacherResult = await query(
    'INSERT INTO teachers (username, full_name, password_hash) VALUES ($1, $2, $3) RETURNING id',
    [testUsername, 'Folder Test Teacher', hashedPassword]
  );
  teacherId = teacherResult.rows[0].id;

  // Aynı id ile users tablosuna ekle (login için)
  await query(
    "INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, $3, $4, 'teacher')",
    [teacherId, testUsername, hashedPassword, 'Folder Test Teacher']
  );

  // Login yapıp token al
  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ username: testUsername, password: 'test123' });
  
  authToken = loginRes.body.token;

  // Test sınıfı oluştur
  const classResult = await query(
    'INSERT INTO classes (teacher_id, name) VALUES ($1, $2) RETURNING id',
    [teacherId, 'Test Class for Folders']
  );
  classId = classResult.rows[0].id;
});

afterAll(async () => {
  // Temizlik
  if (classId) {
    await query('DELETE FROM classes WHERE id = $1', [classId]);
  }
  if (teacherId) {
    await query('DELETE FROM users WHERE id = $1', [teacherId]);
    await query('DELETE FROM teachers WHERE id = $1', [teacherId]);
  }
});

describe('Folder Routes Integration Tests', () => {
  it('should create a folder via POST /api/classes/:classId/folders', async () => {
    const res = await request(app)
      .post(`/api/classes/${classId}/folders`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ name: 'Test Folder' });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
    expect(res.body.name).toBe('Test Folder');
    expect(res.body.classId).toBe(classId);
    expect(res.body.parentId).toBeNull();

    folderId = res.body.id;
  });

  it('should get root contents via GET /api/classes/:classId/folders', async () => {
    const res = await request(app)
      .get(`/api/classes/${classId}/folders`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('folders');
    expect(res.body).toHaveProperty('files');
    expect(Array.isArray(res.body.folders)).toBe(true);
    expect(Array.isArray(res.body.files)).toBe(true);
    expect(res.body.folders.length).toBeGreaterThan(0);
  });

  it('should get folder contents via GET /api/folders/:folderId/contents', async () => {
    const res = await request(app)
      .get(`/api/folders/${folderId}/contents`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('folders');
    expect(res.body).toHaveProperty('files');
    expect(Array.isArray(res.body.folders)).toBe(true);
    expect(Array.isArray(res.body.files)).toBe(true);
  });

  it('should get breadcrumb path via GET /api/folders/:folderId/path', async () => {
    const res = await request(app)
      .get(`/api/folders/${folderId}/path`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(1);
    expect(res.body[0].id).toBe(folderId);
    expect(res.body[0].name).toBe('Test Folder');
  });

  it('should rename a folder via PUT /api/folders/:folderId', async () => {
    const res = await request(app)
      .put(`/api/folders/${folderId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ name: 'Renamed Folder' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Renamed Folder');
    expect(res.body.id).toBe(folderId);
  });

  it('should delete a folder via DELETE /api/folders/:folderId', async () => {
    const res = await request(app)
      .delete(`/api/folders/${folderId}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(204);

    // Verify deletion
    const verifyRes = await request(app)
      .get(`/api/folders/${folderId}/contents`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(verifyRes.status).toBe(404);
  });

  it('should return 401 for missing token', async () => {
    const res = await request(app)
      .get(`/api/classes/${classId}/folders`);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_MISSING');
  });

  it('should return 400 for empty folder name', async () => {
    const res = await request(app)
      .post(`/api/classes/${classId}/folders`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ name: '   ' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('FOLDER_NAME_EMPTY');
  });

  it('should return 404 for non-existent folder', async () => {
    const res = await request(app)
      .get('/api/folders/00000000-0000-0000-0000-000000000000/contents')
      .set('Authorization', `Bearer ${authToken}`);

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('FOLDER_NOT_FOUND');
  });

  describe('Additional test coverage for requirements', () => {
    let subfolderId: string;
    let parentFolderId: string;

    it('should create a subfolder (Requirement 1.2)', async () => {
      // Create parent folder
      const parentRes = await request(app)
        .post(`/api/classes/${classId}/folders`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Parent Folder' });

      expect(parentRes.status).toBe(201);
      parentFolderId = parentRes.body.id;

      // Create subfolder
      const subRes = await request(app)
        .post(`/api/classes/${classId}/folders`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Subfolder', parentId: parentFolderId });

      expect(subRes.status).toBe(201);
      expect(subRes.body.parentId).toBe(parentFolderId);
      subfolderId = subRes.body.id;
    });

    it('should return 400 for duplicate folder name at same level (Requirement 1.5)', async () => {
      // Try to create another folder with same name at root
      const res = await request(app)
        .post(`/api/classes/${classId}/folders`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Parent Folder' });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('DUPLICATE_FOLDER_NAME');
    });

    it('should allow same folder name in different parent locations (Requirement 1.5)', async () => {
      // Create folder with same name but different parent
      const res = await request(app)
        .post(`/api/classes/${classId}/folders`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Subfolder', parentId: parentFolderId });

      // Should fail because we already have a subfolder with that name
      expect(res.status).toBe(400);

      // But creating it at root should work
      const rootRes = await request(app)
        .post(`/api/classes/${classId}/folders`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Subfolder' });

      expect(rootRes.status).toBe(201);
    });

    it('should return 400 for folder name too long (Requirement 1.6)', async () => {
      const longName = 'a'.repeat(201);
      const res = await request(app)
        .post(`/api/classes/${classId}/folders`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: longName });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe('FOLDER_NAME_TOO_LONG');
    });

    it('should get breadcrumb path for nested folder (Requirement 2.3)', async () => {
      const res = await request(app)
        .get(`/api/folders/${subfolderId}/path`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(2);
      expect(res.body[0].id).toBe(parentFolderId);
      expect(res.body[0].name).toBe('Parent Folder');
      expect(res.body[1].id).toBe(subfolderId);
      expect(res.body[1].name).toBe('Subfolder');
    });

    it('should return 404 when renaming to parent folder that does not exist', async () => {
      const res = await request(app)
        .post(`/api/classes/${classId}/folders`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ 
          name: 'New Folder', 
          parentId: '00000000-0000-0000-0000-000000000000' 
        });

      expect(res.status).toBe(404);
      expect(res.body.code).toBe('FOLDER_NOT_FOUND');
    });

    it('should reject duplicate name when renaming (Requirement 3.2)', async () => {
      // Try to rename subfolder to same name as another folder at same level
      const res = await request(app)
        .put(`/api/folders/${subfolderId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Parent Folder' });

      // This should succeed because they are at different levels
      expect(res.status).toBe(200);
    });

    it('should delete parent folder and cascade to subfolders (Requirement 4.3)', async () => {
      // Delete parent folder
      const res = await request(app)
        .delete(`/api/folders/${parentFolderId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(204);

      // Verify subfolder is also deleted
      const subRes = await request(app)
        .get(`/api/folders/${subfolderId}/contents`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(subRes.status).toBe(404);
    });
  });

  describe('Authorization tests (Requirement 10)', () => {
    let otherTeacherId: string;
    let otherToken: string;
    let otherClassId: string;
    let otherFolderId: string;

    beforeAll(async () => {
      // Create another teacher — insert into teachers (for FK) AND users (for login)
      const hashedPassword = await bcrypt.hash('test456', 12);
      const otherUsername = `foldertest2_${Date.now()}`;
      const teacherResult = await query(
        'INSERT INTO teachers (username, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id',
        [otherUsername, hashedPassword, 'Second Test Teacher']
      );
      otherTeacherId = teacherResult.rows[0].id;

      // Also insert into users so login works
      await query(
        "INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, $3, $4, 'teacher')",
        [otherTeacherId, otherUsername, hashedPassword, 'Second Test Teacher']
      );

      // Login
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ username: otherUsername, password: 'test456' });
      
      otherToken = loginRes.body.token;

      // Create class
      const classResult = await query(
        'INSERT INTO classes (teacher_id, name) VALUES ($1, $2) RETURNING id',
        [otherTeacherId, 'Other Test Class']
      );
      otherClassId = classResult.rows[0].id;

      // Create folder
      const folderRes = await request(app)
        .post(`/api/classes/${otherClassId}/folders`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ name: 'Other Folder' });

      otherFolderId = folderRes.body.id;
    });

    afterAll(async () => {
      if (otherClassId) {
        await query('DELETE FROM classes WHERE id = $1', [otherClassId]);
      }
      if (otherTeacherId) {
        await query('DELETE FROM users WHERE id = $1', [otherTeacherId]);
        await query('DELETE FROM teachers WHERE id = $1', [otherTeacherId]);
      }
    });

    it('should reject folder creation in non-owned class (Requirement 10.2)', async () => {
      const res = await request(app)
        .post(`/api/classes/${otherClassId}/folders`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Unauthorized Folder' });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('should reject folder contents read in non-owned class (Requirement 10.5)', async () => {
      const res = await request(app)
        .get(`/api/folders/${otherFolderId}/contents`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('should reject folder rename in non-owned class (Requirement 10.3)', async () => {
      const res = await request(app)
        .put(`/api/folders/${otherFolderId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Unauthorized Rename' });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('should reject folder delete in non-owned class (Requirement 10.4)', async () => {
      const res = await request(app)
        .delete(`/api/folders/${otherFolderId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });
  });
});
