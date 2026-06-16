import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import type { AuthState } from '../context/AuthContext';

export type { AuthState };

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
