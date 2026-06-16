/**
 * Öğretmen Sınıf Dosya Yönetim Sistemi - Frontend TypeScript Arayüzleri
 */

export interface Teacher {
  id: string;
  username: string;
  fullName: string;
  createdAt: string; // ISO date string from API
}

export interface Class {
  id: string;
  teacherId: string;
  name: string;
  branch?: string;
  createdAt: string;
}

export type FileCategory = 'performans' | 'proje';

export interface Folder {
  id: string;
  classId: string;
  parentId: string | null;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface FolderContents {
  folders: Folder[];
  files: FileRecord[];
}

export interface BreadcrumbSegment {
  id: string;
  name: string;
}

export interface FileRecord {
  id: string;
  classId: string;
  displayName: string;
  storagePath: string;
  fileExtension: string;
  mimeType?: string;
  sizeBytes: number;
  category: FileCategory;
  folderId?: string | null;
  uploadedAt: string;
  updatedAt: string;
}

export interface FileListQuery {
  search?: string;
  sortBy?: 'displayName' | 'category' | 'uploadedAt';
  sortOrder?: 'asc' | 'desc';
}

export interface ApiError {
  error: string;
  code: string;
}

export type UserRole = 'teacher' | 'student';

export interface User {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

export interface RegisterTeacherRequest {
  firstName: string;
  lastName: string;
  username?: string;
  password: string;
  subjects: string[];
  sections: string[];
  registrationCode?: string;
}

export interface RegisterStudentRequest {
  firstName: string;
  lastName: string;
  username?: string;
  password: string;
  grade: string;
  branch: string;
  className?: string;
}

export interface AuthResult {
  token: string;
  user: User;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
  teacher?: Teacher; // geriye dönük uyumluluk
}

export interface CreateClassRequest {
  name: string;
  branch?: string;
}

export interface UpdateClassRequest {
  name: string;
}

export interface UpdateFileMetadataRequest {
  displayName?: string;
  category?: FileCategory;
}

export interface FileContentResponse {
  content: string;
  fileExtension: string;
  displayName: string;
  sizeBytes: number;
}
