# Design Document

## Feature: ogrenci-ogretmen-dosya-goruntuleyici

---

## Overview

Bu özellik, mevcut Node.js/TypeScript + React/TypeScript monorepo uygulamasındaki birbirine bağlı sekiz sorunu giderir:

1. **Backend — Öğrenci içerik erişimi**: `getFileContent` servisi yalnızca `teacher_id` karşılaştırması yapıyor; öğrenciler kendi yükledikleri `.ino` ve kod dosyalarını okuyamıyor.
2. **Backend — DELETE koruması**: `authorizeFile` middleware'i öğrencilerin `DELETE` isteği atmasına izin veriyor; bu engellenmeli.
3. **Backend — PDF Content-Disposition**: İndirme endpoint'i bazı tarayıcılarda PDF'i `attachment` olarak sunuyor; `inline` olarak ayarlanmalı.
4. **Frontend — FilePreviewLib**: `.docx` ve diğer Office uzantıları `'download'` döndürüyor; `'office'` tipine haritalanmalı.
5. **Frontend — StudentPage**: Silme butonu kaldırılmalı, "Görüntüle" butonu çift-tıkla etkileşimiyle değiştirilmeli.
6. **Frontend — FileList (öğretmen)**: Önizlenebilen dosya türleri için "Görüntüle" butonu eklenmeli; çift tıkla modal açılmalı.
7. **Frontend — UI iyileştirmeleri**: Dosya listesinde ikon, kart layout, hover efekti, boş-durum mesajı eklenmeli.
8. **Frontend — LoginPage**: Kullanıcı adı alanındaki gerçek isim placeholder'ı temizlenmeli.

Tüm değişiklikler mevcut mimari kalıplarla uyumlu olacak, yeni bağımlılık veya veritabanı şema değişikliği gerektirmeyecek.

---

## Architecture

Uygulama mevcut katmanlı (layered) mimarisini korur:

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (React/TS)                    │
│  LoginPage  StudentPage  ClassPage  FileList  Modals          │
│  └──── lib/filePreview.ts ─────────────────────────────────  │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTP (JWT Bearer)
┌──────────────────────────────▼──────────────────────────────┐
│                      Backend (Express/TS)                     │
│  Routes ──► Middleware ──► Services ──► DB / Disk             │
│             authenticate                                      │
│             authorizeFile   fileAccess.service                │
│                             filePreview.service               │
└─────────────────────────────────────────────────────────────┘
```

Değişen bileşenler ve etki alanları:

| Katman | Bileşen | Değişiklik Türü |
|--------|---------|----------------|
| Backend | `filePreview.service.ts` | `getFileContent` içindeki sahiplik kontrolü öğrenciye genişletilir |
| Backend | `authorizeFile.ts` | `DELETE` + `student` kombinasyonu için erken 403 eklenir |
| Backend | `file.routes.ts` (download) | `Content-Disposition: inline` zaten mevcut; PDF MIME kontrolü doğrulanır |
| Frontend | `lib/filePreview.ts` | `'office'` tipi eklenir; Office uzantıları haritalanır |
| Frontend | `StudentPage.tsx` | Silme butonu kaldırılır; çift tık handler güncellenir; office önizleme eklenir |
| Frontend | `FileList.tsx` | "Görüntüle" butonu mantığı düzeltilir; ikon sütunu eklenir; hover efekti |
| Frontend | `ClassPage.tsx` | `'office'` tipi için handler eklenir |
| Frontend | `LoginPage.tsx` | Placeholder metni temizlenir; başlangıç state `""` doğrulanır |

---

## Changes for New Requirements (9 and 10)

### Requirement 9: İndirme Kayıt Yeri Seçimi

`openFileDownload` fonksiyonu güncellenir. `showSaveFilePicker` API'si tarayıcı tarafından destekleniyorsa kullanılır; desteklenmiyorsa mevcut blob fallback davranışına geçilir.

```typescript
// lib/filePreview.ts — openFileDownload güncellenmesi
export async function openFileDownload(file: FileRecord): Promise<void> {
  const url = getFileDownloadUrl(file.id);
  const suggestedName = `${file.displayName}${file.fileExtension}`;

  // showSaveFilePicker desteği kontrolü
  if (typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
    try {
      const handle = await (window as any).showSaveFilePicker({ suggestedName });
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const writable = await handle.createWritable();
      await res.body!.pipeTo(writable);
      return;
    } catch (err: unknown) {
      // Kullanıcı iptal ettiyse (AbortError) sessizce çık
      if (err instanceof Error && err.name === 'AbortError') return;
      // Diğer hatalar → fallback
    }
  }

  // Fallback: mevcut blob indirme davranışı
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = suggestedName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(objectUrl);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
```

### Requirement 10: Ortak Öğretmen Erişimi

**`authorizeClass` middleware:**
- `classes.teacher_id = teacherId` kontrolüne ek olarak `teacher_class_subjects WHERE teacher_id = $1 AND class_id = $2` sorgusu eklenir.
- Her iki kontrol OR mantığıyla değerlendirilir.

**`deleteFile` ve `updateFileMetadata` servisleri:**
- `classes.teacher_id !== teacherId` karşılaştırması kaldırılır.
- Yetki kontrolü `teacher_class_subjects` tablosu üzerinden yapılır.

```typescript
// authorizeClass.ts — genişletilmiş kontrol
const isClassOwner = row.teacher_id === teacherId;
if (!isClassOwner) {
  const subjectCheck = await query(
    'SELECT id FROM teacher_class_subjects WHERE teacher_id = $1 AND class_id = $2 LIMIT 1',
    [teacherId, classId]
  );
  if (subjectCheck.rows.length === 0) {
    res.status(403).json({ ... });
    return;
  }
}
```

```typescript
// file.service.ts — updateFileMetadata ve deleteFile yetki kontrolü
// Önceki: if (fileRow.teacher_id !== teacherId) { throw FORBIDDEN; }
// Sonraki:
const subjectCheck = await query(
  'SELECT id FROM teacher_class_subjects WHERE teacher_id = $1 AND class_id = $2 LIMIT 1',
  [teacherId, fileRow.class_id]
);
const isOwner = fileRow.teacher_id === teacherId;
const isAssigned = subjectCheck.rows.length > 0;
if (!isOwner && !isAssigned) {
  throw FORBIDDEN;
}
```

---

## Components and Interfaces

### Backend: `filePreview.service.ts` — `getFileContent`

Mevcut imza değişmez; sadece sahiplik kontrolü kısmı refactor edilir:

```typescript
// Önce (sadece öğretmen)
if (row.teacher_id !== teacherId) { throw FORBIDDEN; }

// Sonra (kullanıcı rolüne göre)
export async function getFileContent(
  fileId: string,
  userId: string,
  userRole?: string          // yeni parametre
): Promise<FileContentResponse>
```

Route katmanı `req.userId` ve `req.userRole`'u iletir; `authorizeFile` middleware zaten erişimi onaylamış olduğu için servis içinde tekrar DB sorgusu yapmak gerekmez — yetki kontrolü `authorizeFile`'a delege edilir ve servis yalnızca dosya varlığı + uzantı + boyut kontrollerini yapar.

### Backend: `authorizeFile.ts` — DELETE Koruması

```typescript
// authorizeFile içine eklenecek blok (hasAccess kontrolünden önce):
if (req.method === 'DELETE' && userRole === 'student') {
  res.status(403).json({ error: 'Bu kaynağa erişim izniniz yok', code: ERROR_CODES.FORBIDDEN });
  return;
}
```

### Frontend: `lib/filePreview.ts` — `FilePreviewType` ve `getFilePreviewType`

```typescript
// Yeni tip
export type FilePreviewType =
  | 'image' | 'video' | 'audio' | 'pdf' | 'code' | 'text' | 'office' | 'download';

// Yeni sabit
const OFFICE_EXTENSIONS = new Set(['.docx', '.doc', '.xls', '.xlsx', '.ppt', '.pptx']);

// Güncellenen fonksiyon (ext === '.pdf' kontrolünden önce)
if (OFFICE_EXTENSIONS.has(ext)) return 'office';
```

### Frontend: `FileList.tsx` — Görüntüle Butonu Düzeltmesi

Mevcut `getActionLabel` fonksiyonu yalnızca `'download'` tipi için `'İndir'` döner; diğer durumlarda `null` döner ve düğme gizlenir. Bu mantık tersine çevrilir:

```typescript
// Önce: download olmayan tipler için null → buton yok
// Sonra: download olmayan tipler için 'Görüntüle' butonu; download tipi için 'İndir'
```

`FileListProps`'a yeni isteğe bağlı prop eklenir:
```typescript
onView: (file: FileRecord) => void;   // mevcut
// onView artık her zaman çağrılır (download tipi dahil)
```

### Frontend: `FileList.tsx` — Dosya Tipi İkonu

```typescript
function getFileIcon(ext: string): string {
  if (IMAGE_EXTENSIONS.has(ext)) return '🖼️';
  if (VIDEO_EXTENSIONS.has(ext)) return '🎬';
  if (AUDIO_EXTENSIONS.has(ext)) return '🎵';
  if (ext === '.pdf') return '📄';
  if (CODE_EXTENSIONS.has(ext)) return '💻';
  if (OFFICE_EXTENSIONS.has(ext)) return '📝';
  if (ext === '.txt') return '📃';
  return '📎';
}
```

### Frontend: `StudentPage.tsx` — Office Önizleme

```typescript
case 'office':
  window.open(
    `https://docs.google.com/viewer?url=${encodeURIComponent(getFileDownloadUrl(file.id, false))}`,
    '_blank',
    'noopener,noreferrer'
  );
  break;
```

---

## Data Models

Bu feature kapsamında yeni bir veri modeli eklenmez. Mevcut modeller değişmez:

- `FileRecord` (backend + frontend `types/index.ts`) — değişmez
- `FileAccessRow` (`fileAccess.service.ts`) — değişmez
- `FileContentResponse` — değişmez
- `FilePreviewType` — `'office'` değeri eklenir (string union extension, breaking change değil)
- JWT payload (`JwtPayload`) — değişmez; `userRole` zaten mevcut

### Mevcut DB Şema Uyumluluğu

Tüm sorgu ve tablo referansları değişmez. `authorizeFile` middleware zaten `folder_id` ve `teacher_id` sütunlarını çekiyor ve `canUserAccessFile` fonksiyonu her iki rolü de destekliyor.

---

## Correctness Properties


*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Öğrenci erişim izni — 200 dönüşü

*For any* student and any file whose `folder_id` is within that student's authorized folder hierarchy, calling `GET /api/files/:fileId/content` with that student's token should return HTTP 200 and a response body containing `content`.

**Validates: Requirements 1.1, 1.4**

---

### Property 2: Öğrenci erişim reddi — 403 dönüşü

*For any* student and any file that is NOT in that student's authorized folder hierarchy, calling `GET /api/files/:fileId/content` with that student's token should return HTTP 403.

**Validates: Requirements 1.3**

---

### Property 3: `canStudentAccessFile` — ata klasör erişimi

*For any* student with assigned `student_folder_id` values, and any `folder_id` that is equal to or a descendant of one of those assigned folders, `canStudentAccessFile(studentId, { folder_id })` should return `true`. For all other folder IDs, it should return `false`.

**Validates: Requirements 1.4**

---

### Property 4: Office uzantıları → `'office'` tipi

*For any* file whose extension is one of `.docx`, `.doc`, `.xls`, `.xlsx`, `.ppt`, `.pptx`, the `getFilePreviewType` function should return `'office'` and never return `'download'`.

**Validates: Requirements 2.2, 2.4**

---

### Property 5: StudentPage — silme butonu yok

*For any* list of files rendered by StudentPage, the rendered output should not contain any element with a delete action (e.g. text "Sil" veya `data-action="delete"`).

**Validates: Requirements 4.1**

---

### Property 6: Öğrenci DELETE isteği — her zaman 403

*For any* student user and any file ID, sending `DELETE /api/files/:fileId` with a student JWT should return HTTP 403 with `code: "FORBIDDEN"`, regardless of whether the student owns the file or the file is in their folder.

**Validates: Requirements 4.2, 4.3**

---

### Property 7: StudentPage — `'download'` tipindeki dosyalar için `openFileDownload` çağrısı

*For any* file record whose `getFilePreviewType` returns `'download'`, double-clicking that file row in StudentPage should call `openFileDownload` (or equivalent `window.open`) rather than opening a modal.

**Validates: Requirements 5.4**

---

### Property 8: FileList — önizlenebilen dosyalar için "Görüntüle" butonu

*For any* list of files passed to the FileList component, every file whose `getFilePreviewType` result is NOT `'download'` should have a visible "Görüntüle" button rendered in its action column.

**Validates: Requirements 6.1**

---

### Property 9: FileList — tüm dosya türleri için indirme aksiyonu

*For any* list of files passed to the FileList component, regardless of preview type, every file should have a download action available in its action column.

**Validates: Requirements 6.4**

---

### Property 10: FileList — dosya tipi ikonu

*For any* file record rendered by FileList, the rendered row should contain an icon character appropriate to the file's extension (image, video, audio, PDF, code, office, or generic).

**Validates: Requirements 7.1**

---

### Property 11: StudentPage — dosya meta verisi gösterimi

*For any* file record rendered in StudentPage's file list, the rendered output should contain the file's display name, size, category, and upload date.

**Validates: Requirements 7.5**

---

## Error Handling

### Backend Hata Senaryoları

| Senaryo | HTTP Kodu | `code` Alanı |
|---------|-----------|--------------|
| Dosya bulunamadı | 404 | `NOT_FOUND` |
| Öğrenci başkasının dosyasına erişiyor | 403 | `FORBIDDEN` |
| Öğrenci DELETE isteği atıyor | 403 | `FORBIDDEN` |
| Desteklenmeyen uzantı (content endpoint) | 400 | `UNSUPPORTED_EXTENSION` |
| Dosya 1 MB'ı aşıyor (önizleme) | 400 | `PREVIEW_TOO_LARGE` |
| Disk okuma hatası | 500 | `STORAGE_ERROR` |
| Token eksik / geçersiz | 401 | `TOKEN_MISSING` / `TOKEN_INVALID` |

### Frontend Hata Senaryoları

- `CodeViewer`: HTTP 403 alınırsa "Bu dosyaya erişim izniniz yok" mesajı gösterilir.
- `PdfPreviewModal`: Token append başarısız olursa PDF yüklenmez; iframe boş kalır.
- Office önizleme: Google Docs Viewer URL'i dışarıya açılır; erişim hatası yeni sekmede görünür.
- `StudentPage` upload formu: Mevcut hata gösterimi korunur.

### Güvenlik Notları

- `authorizeFile` middleware her zaman önce çalışır; servis katmanı ikinci bir yetki kontrolü yapmaz.
- Öğrenci DELETE koruması middleware katmanında yapılır; `file.service` katmanına ulaşmaz.
- JWT token query parameter olarak download endpoint'ine gönderilebilir (mevcut davranış korunur).

---

## Testing Strategy

### Dual Testing Yaklaşımı

Bu feature için hem **birim testler** hem de **özellik tabanlı testler (property-based tests)** kullanılır.

**Birim testler** şunlara odaklanır:
- Belirli örnekler ve uç durumlar (örn. `.docx` → `'office'`, boş dosya listesi)
- Bileşen render testleri (delete butonu yok, Görüntüle butonu var/yok)
- Giriş ekranı placeholder ve başlangıç state kontrolü

**Özellik tabanlı testler** şunlara odaklanır:
- Rastgele üretilmiş (student, file, folder) kombinasyonlarında erişim kuralları
- Rastgele uzantı listelerinde `getFilePreviewType` davranışı
- Rastgele dosya listeleriyle FileList render çıktıları

### Property-Based Testing Kütüphanesi

- **Backend**: [`fast-check`](https://github.com/dubzzz/fast-check) (mevcut `vitest` + `fast-check` zaten proje genelinde kullanılıyor — `authorizeFolder.pbt.test.ts` referansı)
- **Frontend**: [`fast-check`](https://github.com/dubzzz/fast-check) (vitest uyumlu)

Her property testi minimum **100 iterasyon** çalıştırılır (`fc.assert(fc.property(...), { numRuns: 100 })`).

### Test Etiketleme Formatı

Her özellik testi şu yorum formatını kullanır:
```
// Feature: ogrenci-ogretmen-dosya-goruntuleyici, Property {N}: {property_text}
```

### Property Test Haritası

| Property | Test Dosyası | Kütüphane |
|----------|-------------|-----------|
| Property 1 — Öğrenci 200 | `backend/src/services/fileAccess.service.pbt.test.ts` | fast-check |
| Property 2 — Öğrenci 403 | `backend/src/services/fileAccess.service.pbt.test.ts` | fast-check |
| Property 3 — ata klasör erişimi | `backend/src/services/fileAccess.service.pbt.test.ts` | fast-check |
| Property 4 — office uzantıları | `frontend/src/lib/filePreview.pbt.test.ts` | fast-check |
| Property 5 — silme butonu yok | `frontend/src/pages/StudentPage.test.tsx` | vitest + RTL |
| Property 6 — DELETE 403 | `backend/src/middleware/authorizeFile.pbt.test.ts` | fast-check |
| Property 7 — download double-click | `frontend/src/pages/StudentPage.test.tsx` | vitest + RTL |
| Property 8 — Görüntüle butonu | `frontend/src/components/FileList.pbt.test.ts` | fast-check |
| Property 9 — indirme aksiyonu | `frontend/src/components/FileList.pbt.test.ts` | fast-check |
| Property 10 — dosya ikonu | `frontend/src/components/FileList.pbt.test.ts` | fast-check |
| Property 11 — meta veri gösterimi | `frontend/src/pages/StudentPage.pbt.test.ts` | fast-check |

### Birim Test Kapsamı (Örnekler ve Uç Durumlar)

| Senaryo | Test Dosyası |
|---------|-------------|
| `.docx` çift tıklama → Google Docs Viewer | `StudentPage.test.tsx` |
| `'office'` tipi → yeni sekme açılır (ClassPage) | `ClassPage.test.tsx` |
| PDF çift tıklama → PdfPreviewModal | `StudentPage.test.tsx` |
| İndirme endpoint PDF Content-Disposition | `file.routes.test.ts` |
| Boş dosya listesi → empty state | `StudentPage.test.tsx` |
| LoginPage başlangıç state `""` | `LoginPage.test.tsx` |
| LoginPage placeholder gerçek isim içermiyor | `LoginPage.test.tsx` |
