/**
 * Temel API istemcisi — native fetch kullanır, token'ı otomatik ekler.
 */

import { API_BASE_URL } from '../constants';
import type { ApiError } from '../types';

const TOKEN_KEY = 'token';

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

function buildHeaders(extra?: HeadersInit): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(extra as Record<string, string>),
  };

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errorData: ApiError;
    try {
      errorData = await response.json();
    } catch {
      errorData = { error: `HTTP ${response.status}`, code: 'UNKNOWN_ERROR' };
    }
    const err = new Error(errorData.error || `HTTP ${response.status}`);
    (err as Error & { code?: string; status?: number }).code = errorData.code;
    (err as Error & { code?: string; status?: number }).status = response.status;

    // Token süresi dolmuş veya geçersiz — oturumu temizle ve login'e yönlendir
    if (
      response.status === 401 &&
      (errorData.code === 'TOKEN_EXPIRED' || errorData.code === 'TOKEN_INVALID' || errorData.code === 'TOKEN_MISSING')
    ) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem('auth_teacher'); // eski key
      localStorage.removeItem('auth_user');
      window.location.href = '/login';
    }

    throw err;
  }

  // 204 No Content
  if (response.status === 204) {
    return undefined as unknown as T;
  }

  return response.json() as Promise<T>;
}

export async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers: buildHeaders(),
  });
  return handleResponse<T>(response);
}

export async function post<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: buildHeaders(),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return handleResponse<T>(response);
}

export async function put<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PUT',
    headers: buildHeaders(),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return handleResponse<T>(response);
}

export async function patch<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PATCH',
    headers: buildHeaders(),
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return handleResponse<T>(response);
}

export async function del<T = void>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'DELETE',
    headers: buildHeaders(),
  });
  return handleResponse<T>(response);
}
