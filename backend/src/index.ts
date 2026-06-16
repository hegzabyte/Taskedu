/**
 * Öğretmen Sınıf Dosya Yönetim Sistemi - Backend Giriş Noktası
 */

import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import path from 'path';
import { UPLOAD_DIR } from './constants';
import authRoutes from './routes/auth.routes';
import registerRoutes from './routes/register.routes';
import classRoutes from './routes/class.routes';
import subjectRoutes from './routes/subject.routes';
import studentRoutes from './routes/student.routes';
import teacherRoutes from './routes/teacher.routes';
import { classFileRouter, fileRouter } from './routes/file.routes';
import { classFolderRouter, folderRouter } from './routes/folder.routes';
import { runMigrations } from './db';

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Statik dosya sunumu (yüklenen dosyalar)
app.use('/uploads', express.static(path.resolve(UPLOAD_DIR)));

// Sağlık kontrolü
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth route'ları
app.use('/api/auth', authRoutes);

// Kayıt route'ları (öğretmen + öğrenci)
app.use('/api/auth/register', registerRoutes);

// Ders ve sınıf-ders erişim route'ları (GET /api/subjects, GET /api/classes public, POST/DELETE access)
app.use('/api', subjectRoutes);

// Öğrenci route'ları
app.use('/api/student', studentRoutes);

// Öğretmen route'ları
app.use('/api/teacher', teacherRoutes);

// Sınıf route'ları
app.use('/api/classes', classRoutes);

// Dosya route'ları (class-scoped: POST /api/classes/:classId/files)
app.use('/api/classes', classFileRouter);

// Dosya route'ları (file-scoped: PUT/DELETE /api/files/:fileId)
app.use('/api/files', fileRouter);

// Klasör route'ları (class-scoped: POST/GET /api/classes/:classId/folders)
app.use('/api/classes', classFolderRouter);

// Klasör route'ları (folder-scoped: GET/PUT/DELETE /api/folders/:folderId)
app.use('/api/folders', folderRouter);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint bulunamadı', code: 'NOT_FOUND' });
});

// Global hata handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Sunucu hatası', code: 'INTERNAL_ERROR' });
});

if (require.main === module) {
  runMigrations()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Backend sunucu http://localhost:${PORT} adresinde çalışıyor`);
      });
    })
    .catch((err) => {
      console.error('Migration hatası:', err);
      process.exit(1);
    });
}

export default app;
