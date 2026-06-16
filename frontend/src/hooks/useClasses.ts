import { useState, useEffect, useCallback } from 'react';
import type { Class, CreateClassRequest, UpdateClassRequest } from '../types';
import { get, post, put, del } from '../lib/api';

export interface UseClassesReturn {
  classes: Class[];
  isLoading: boolean;
  error: string | null;
  fetchClasses: () => Promise<void>;
  createClass: (name: string, branch?: string) => Promise<void>;
  updateClass: (id: string, name: string) => Promise<void>;
  deleteClass: (id: string) => Promise<void>;
}

export function useClasses(): UseClassesReturn {
  const [classes, setClasses] = useState<Class[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchClasses = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await get<Class[]>('/classes');
      setClasses(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sınıflar yüklenirken hata oluştu';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const createClass = useCallback(async (name: string, branch?: string): Promise<void> => {
    const body: CreateClassRequest = { name };
    if (branch && branch.trim()) {
      body.branch = branch.trim();
    }
    const created = await post<Class>('/classes', body);
    setClasses((prev) => [...prev, created]);
  }, []);

  const updateClass = useCallback(async (id: string, name: string): Promise<void> => {
    const body: UpdateClassRequest = { name };
    const updated = await put<Class>(`/classes/${id}`, body);
    setClasses((prev) =>
      prev.map((cls) => (cls.id === id ? updated : cls))
    );
  }, []);

  const deleteClass = useCallback(async (id: string): Promise<void> => {
    await del(`/classes/${id}`);
    setClasses((prev) => prev.filter((cls) => cls.id !== id));
  }, []);

  useEffect(() => {
    fetchClasses();
  }, [fetchClasses]);

  return {
    classes,
    isLoading,
    error,
    fetchClasses,
    createClass,
    updateClass,
    deleteClass,
  };
}
