/**
 * Sınıf Yönetim Route'ları
 * GET    /api/classes       — Öğretmenin sınıflarını listele
 * POST   /api/classes       — Yeni sınıf oluştur
 * PUT    /api/classes/:id   — Sınıf adını güncelle
 * DELETE /api/classes/:id   — Sınıfı ve dosyalarını sil
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/authenticate';
import { authorizeClass } from '../middleware/authorizeClass';
import {
  getClassesByTeacher,
  createClass,
  updateClass,
  deleteClass,
} from '../services/class.service';
import { ERROR_CODES } from '../constants';
import { CreateClassRequest, UpdateClassRequest } from '../types';

const router = Router();

/**
 * GET /api/classes
 * Öğretmenin sınıf listesini döner
 */
router.get('/', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const classes = await getClassesByTeacher(req.teacherId! || req.userId!);
    res.status(200).json(classes);
  } catch (err) {
    console.error('Sınıf listeleme hatası:', err);
    res.status(500).json({
      error: 'Sunucu hatası',
      code: ERROR_CODES.INTERNAL_ERROR,
    });
  }
});

/**
 * POST /api/classes
 * Body: { name: string, branch?: string }
 * Yeni sınıf oluşturur
 */
router.post('/', authenticate, async (req: Request, res: Response): Promise<void> => {
  const { name, branch } = req.body as CreateClassRequest;

  if (!name || !name.trim()) {
    res.status(400).json({
      error: 'Sınıf adı boş olamaz',
      code: ERROR_CODES.EMPTY_NAME,
    });
    return;
  }

  try {
    const newClass = await createClass(req.teacherId! || req.userId!, name, branch);
    res.status(201).json(newClass);
  } catch (err) {
    const error = err as Error & { code?: string };

    if (error.code === ERROR_CODES.EMPTY_NAME) {
      res.status(400).json({
        error: 'Sınıf adı boş olamaz',
        code: ERROR_CODES.EMPTY_NAME,
      });
      return;
    }

    if (error.code === ERROR_CODES.CLASS_NAME_CONFLICT) {
      res.status(409).json({
        error: 'Bu isimde bir sınıf zaten mevcut',
        code: ERROR_CODES.CLASS_NAME_CONFLICT,
      });
      return;
    }

    console.error('Sınıf oluşturma hatası:', error);
    res.status(500).json({
      error: 'Sunucu hatası',
      code: ERROR_CODES.INTERNAL_ERROR,
    });
  }
});

/**
 * PUT /api/classes/:id
 * Body: { name: string }
 * Sınıf adını günceller
 */
router.put(
  '/:id',
  authenticate,
  authorizeClass,
  async (req: Request, res: Response): Promise<void> => {
    const { name } = req.body as UpdateClassRequest;

    if (!name || !name.trim()) {
      res.status(400).json({
        error: 'Sınıf adı boş olamaz',
        code: ERROR_CODES.EMPTY_NAME,
      });
      return;
    }

    try {
      const updatedClass = await updateClass(req.params.id, req.teacherId! || req.userId!, name);
      res.status(200).json(updatedClass);
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.EMPTY_NAME) {
        res.status(400).json({
          error: 'Sınıf adı boş olamaz',
          code: ERROR_CODES.EMPTY_NAME,
        });
        return;
      }

      if (error.code === ERROR_CODES.CLASS_NAME_CONFLICT) {
        res.status(409).json({
          error: 'Bu isimde bir sınıf zaten mevcut',
          code: ERROR_CODES.CLASS_NAME_CONFLICT,
        });
        return;
      }

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Sınıf bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      console.error('Sınıf güncelleme hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

/**
 * DELETE /api/classes/:id
 * Sınıfı ve ilişkili dosyaları cascade siler
 */
router.delete(
  '/:id',
  authenticate,
  authorizeClass,
  async (req: Request, res: Response): Promise<void> => {
    try {
      await deleteClass(req.params.id, req.teacherId! || req.userId!);
      res.status(204).send();
    } catch (err) {
      const error = err as Error & { code?: string };

      if (error.code === ERROR_CODES.NOT_FOUND) {
        res.status(404).json({
          error: 'Sınıf bulunamadı',
          code: ERROR_CODES.NOT_FOUND,
        });
        return;
      }

      console.error('Sınıf silme hatası:', error);
      res.status(500).json({
        error: 'Sunucu hatası',
        code: ERROR_CODES.INTERNAL_ERROR,
      });
    }
  }
);

export default router;
