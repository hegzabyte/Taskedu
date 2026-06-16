import React, { useState, useCallback, createContext, useContext, useEffect } from 'react';
import type { User, UserRole, RegisterTeacherRequest, RegisterStudentRequest } from '../types';
import { post } from '../lib/api';
import type { LoginResponse, AuthResult } from '../types';

export const TOKEN_KEY = 'token';
const USER_KEY = 'auth_user';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export interface AuthState {
  user: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
  register: (
    data: RegisterTeacherRequest | RegisterStudentRequest,
    type: 'teacher' | 'student'
  ) => Promise<User>;
  // geriye dönük uyumluluk
  teacher: User | null;
}

export const AuthContext = createContext<AuthState | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Restore session from localStorage on mount
  useEffect(() => {
    const storedToken = getStoredToken();
    const storedUser = getStoredUser();
    if (storedToken && storedUser) {
      setUser(storedUser);
    }
    setIsLoading(false);
  }, []);

  const login = useCallback(async (username: string, password: string): Promise<User> => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await post<LoginResponse>('/auth/login', { username, password });

      const resolved: User = data.user ?? (data.teacher as unknown as User);

      localStorage.setItem(TOKEN_KEY, data.token);
      // Temizle eski key
      localStorage.removeItem('auth_teacher');
      localStorage.setItem(USER_KEY, JSON.stringify(resolved));

      setUser(resolved);
      return resolved;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Giriş başarısız';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(
    async (
      data: RegisterTeacherRequest | RegisterStudentRequest,
      type: 'teacher' | 'student'
    ): Promise<User> => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await post<AuthResult>(`/auth/register/${type}`, data);

        localStorage.removeItem('auth_teacher');
        localStorage.setItem(TOKEN_KEY, result.token);
        localStorage.setItem(USER_KEY, JSON.stringify(result.user));

        setUser(result.user);
        return result.user;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Kayıt başarısız';
        setError(message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const logout = useCallback((): void => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem('auth_teacher');
    setUser(null);
    setError(null);
  }, []);

  const value: AuthState = {
    user,
    role: user?.role ?? null,
    isAuthenticated: user !== null,
    isLoading,
    error,
    login,
    logout,
    register,
    // geriye dönük uyumluluk — teacher alanı bazı bileşenler hâlâ kullanıyor olabilir
    teacher: user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuthContext(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthContext must be used within AuthProvider');
  }
  return ctx;
}
