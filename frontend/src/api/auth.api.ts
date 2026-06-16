import { get, post } from '../lib/api';
import type {
  LoginResponse,
  AuthResult,
  RegisterTeacherRequest,
  RegisterStudentRequest,
} from '../types';
import type { Class } from '../types';

export interface Subject {
  id: string;
  name: string;
  createdAt: string;
}

/**
 * POST /api/auth/login
 */
export async function loginApi(username: string, password: string): Promise<LoginResponse> {
  return post<LoginResponse>('/auth/login', { username, password });
}

/**
 * POST /api/auth/register/teacher
 */
export async function registerTeacherApi(data: RegisterTeacherRequest): Promise<AuthResult> {
  return post<AuthResult>('/auth/register/teacher', data);
}

/**
 * POST /api/auth/register/student
 */
export async function registerStudentApi(data: RegisterStudentRequest): Promise<AuthResult> {
  return post<AuthResult>('/auth/register/student', data);
}

/**
 * GET /api/subjects — kayıt formları için mevcut dersleri getirir
 */
export async function getSubjectsApi(): Promise<Subject[]> {
  return get<Subject[]>('/subjects');
}

/**
 * GET /api/classes — kayıt formları için mevcut sınıfları getirir
 */
export async function getClassesApi(): Promise<Class[]> {
  return get<Class[]>('/classes');
}
