/**
 * Öğretmen Sınıf Dosya Yönetim Sistemi - Temel TypeScript Arayüzleri
 */

// Kullanıcı rolü
export type UserRole = 'teacher' | 'student';

// Birleşik kullanıcı tipi (teachers + students)
export interface User {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  createdAt: Date;
}

// Öğretmen kaydı isteği
export interface RegisterTeacherRequest {
  firstName: string;
  lastName: string;
  username?: string;
  password: string;
  subjects: string[];
  sections: string[];        // Şube listesi: ["11/D", "10/A"]
  registrationCode?: string;
}

// Öğrenci kaydı isteği
export interface RegisterStudentRequest {
  firstName: string;
  lastName: string;
  username?: string;
  password: string;
  grade?: string;            // 9, 10, 11, 12
  branch?: string;           // A, B, D ...
  className?: string;        // geriye dönük: "11/D"
  classId?: string;
}

// Kayıt / giriş yanıtı
export interface AuthResult {
  token: string;
  user: User;
}

export interface Teacher {
  id: string;
  username: string;
  fullName: string;
  createdAt: Date;
}

export interface Class {
  id: string;
  teacherId: string;
  name: string;
  branch?: string;
  createdAt: Date;
}

export type FileCategory = 'performans' | 'proje';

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

export interface FileRecord {
  id: string;
  classId: string;
  displayName: string;
  storagePath: string;
  fileExtension: string;
  mimeType?: string;
  sizeBytes: number;
  category: FileCategory;
  folderId: string | null;
  uploadedAt: Date;
  updatedAt: Date;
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

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  teacher: Teacher;
  user?: User;  // yeni format — rol bilgisi dahil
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

export interface UpdateFileContentRequest {
  content: string;
}

export interface FileContentResponse {
  content: string;
  fileExtension: string;
  displayName: string;
  sizeBytes: number;
  mimeType: string;
}

// JWT payload tip tanımı
export interface JwtPayload {
  userId: string;      // yeni alan
  username: string;
  role: UserRole;      // yeni alan
  teacherId?: string;  // geriye dönük uyumluluk
  iat?: number;
  exp?: number;
}

// Express Request genişletmesi
declare global {
  namespace Express {
    interface Request {
      userId?: string;      // yeni alan
      userRole?: UserRole;  // yeni alan
      teacherId?: string;   // geriye dönük uyumluluk
      classRecord?: Class;
      fileRecord?: FileRecord;
    }
  }
}
