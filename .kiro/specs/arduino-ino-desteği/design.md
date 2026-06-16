# Tasarım Dökümanı: Arduino .ino Dosya Desteği

## Genel Bakış

Bu tasarım, mevcut öğretmen dosya yönetim sistemine Arduino .ino uzantılı dosyaların yükleme, görüntüleme ve düzenleme desteğinin eklenmesini tanımlar. Arduino .ino dosyaları, Arduino IDE'de kullanılan düz metin tabanlı kaynak kod dosyalarıdır.

**Tasarım Prensibi:** .ino dosyaları, mevcut metin dosyası altyapısını kullanarak sisteme entegre edilecektir. Yeni bir dosya türü kategorisi oluşturmak yerine, .ino dosyaları kod dosyaları kategorisinde değerlendirilecek ve metin editörü servisleri ile uyumlu çalışacaktır.

**Kapsam:**
- Backend'de .ino uzantısının desteklenen uzantılar setine eklenmesi
- Frontend'de .ino dosyalarının kod görüntüleyicide gösterilmesi
- Metin editörü ile .ino dosyalarının düzenlenmesi
- Yeni .ino dosyası oluşturma işlevselliği

**Kapsam Dışı:**
- Arduino IDE entegrasyonu
- Syntax highlighting (mevcut kod görüntüleyici bunu desteklemiyor)
- Kod derleme veya doğrulama
- Arduino kartına yükleme özellikleri

## Mimari

### Sistem Bileşenleri

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend                              │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ constants/   │  │ CodeViewer   │  │ TextEditor   │      │
│  │ index.ts     │  │ .tsx         │  │ .tsx         │      │
│  │              │  │              │  │              │      │
│  │ + .ino ekle  │  │ + Arduino    │  │ Mevcut       │      │
│  │   SUPPORTED_ │  │   dil        │  │ işlevsellik  │      │
│  │   EXTENSIONS │  │   etiketi    │  │ kullanılacak │      │
│  │              │  │              │  │              │      │
│  │ + .ino ekle  │  │              │  │              │      │
│  │   CODE_      │  │              │  │              │      │
│  │   EXTENSIONS │  │              │  │              │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│                                                               │
└───────────────────────────────┬─────────────────────────────┘
                                │
                           HTTP REST API
                                │
┌───────────────────────────────┴─────────────────────────────┐
│                        Backend                               │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │ constants/   │  │ multer       │  │ filePreview  │      │
│  │ index.ts     │  │ .config.ts   │  │ .service.ts  │      │
│  │              │  │              │  │              │      │
│  │ + .ino ekle  │  │ Mevcut       │  │ + .ino       │      │
│  │   SUPPORTED_ │  │ yapı         │  │   kontrolü   │      │
│  │   EXTENSIONS │  │ kullanılır   │  │   ekle       │      │
│  │              │  │              │  │              │      │
│  │ + .ino ekle  │  │              │  │              │      │
│  │   CODE_      │  │              │  │              │      │
│  │   EXTENSIONS │  │              │  │              │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
│                                                               │
│  ┌──────────────┐                                            │
│  │ textEditor   │                                            │
│  │ .service.ts  │                                            │
│  │              │                                            │
│  │ + .ino       │                                            │
│  │   desteği    │                                            │
│  │   ekle       │                                            │
│  └──────────────┘                                            │
│                                                               │
└───────────────────────────────┬─────────────────────────────┘
                                │
                          File System
                                │
                      uploads/ dizini
```

### Veri Akışı

**1. Dosya Yükleme Akışı:**
```
Kullanıcı .ino seçer
    ↓
Frontend: Dosya kontrolü (SUPPORTED_EXTENSIONS)
    ↓
POST /api/files (FormData)
    ↓
Backend: multer.config.ts → SUPPORTED_EXTENSIONS kontrolü
    ↓
Backend: Dosya diske yazılır (uploads/)
    ↓
Backend: DB'ye kayıt (files tablosu)
    ↓
Frontend: Dosya listesi güncellenir
```

**2. Kod Görüntüleme Akışı:**
```
Kullanıcı .ino dosyasına tıklar
    ↓
Frontend: CODE_EXTENSIONS kontrolü → CodeViewer açılır
    ↓
GET /api/files/:id/content
    ↓
Backend: filePreview.service.ts
    ├─ Uzantı kontrolü (.ino CODE_EXTENSIONS'da mı?)
    ├─ Boyut kontrolü (MAX_CODE_PREVIEW_BYTES)
    └─ fs.readFileSync (UTF-8)
    ↓
Frontend: CodeViewer içeriği gösterir (Arduino etiketi)
```

**3. Dosya Düzenleme Akışı:**
```
Kullanıcı .ino dosyasını düzenle seçer
    ↓
Frontend: TextEditorEdit açılır
    ↓
GET /api/files/:id/content (içerik yükle)
    ↓
Kullanıcı düzenler ve kaydeder
    ↓
PUT /api/files/:id/content
    ↓
Backend: textEditor.service.ts
    ├─ Uzantı kontrolü (.ino veya .txt)
    ├─ fs.writeFileSync
    └─ DB güncelleme (size_bytes, updated_at)
    ↓
Frontend: Modal kapanır, liste güncellenir
```

**4. Yeni .ino Oluşturma Akışı:**
```
Kullanıcı "Yeni .ino" seçer
    ↓
Frontend: TextEditorCreate açılır
    ↓
Kullanıcı dosya adı ve içerik girer
    ↓
Frontend: Dosya adına ".ino" uzantısı eklenir
    ↓
POST /api/files (FormData: Blob olarak içerik)
    ↓
Backend: Standart dosya yükleme işlemi
    ↓
Frontend: Liste güncellenir
```

## Bileşenler ve Arayüzler

### Backend Değişiklikleri

#### 1. constants/index.ts

**Değişiklik:** SUPPORTED_EXTENSIONS ve CODE_EXTENSIONS setlerine `.ino` eklenir.

```typescript
export const SUPPORTED_EXTENSIONS = new Set([
  // ... mevcut uzantılar
  '.ino',  // YENİ
]);

export const CODE_EXTENSIONS = new Set([
  // ... mevcut uzantılar
  '.ino',  // YENİ
]);
```

**Etki Alanı:**
- `multer.config.ts`: Dosya yükleme kontrolü
- `filePreview.service.ts`: Önizleme uygunluk kontrolü
- Tüm dosya işlemleri bu setlere referans verir

#### 2. config/multer.config.ts

**Değişiklik:** Yok (mevcut yapı constants'tan SUPPORTED_EXTENSIONS okuyor)

**Mevcut Davranış:**
- `fileFilter` fonksiyonu SUPPORTED_EXTENSIONS setini kontrol eder
- .ino uzantısı eklendiğinde otomatik olarak kabul edilir
- Maksimum boyut: 500 MB (MAX_FILE_SIZE_BYTES)

#### 3. services/filePreview.service.ts

**Değişiklik:** .ino dosyaları için MIME türü belirleme mantığı eklenir.

**Mevcut Kod Analizi:**
```typescript
const ext = row.file_extension.toLowerCase();
const isCodeFile = CODE_EXTENSIONS.has(ext);
const isTxtFile = ext === '.txt';

if (!isCodeFile && !isTxtFile) {
  throw UNSUPPORTED_EXTENSION;
}
```

**Gerekli Değişiklik:** Yok - .ino CODE_EXTENSIONS'a eklendiğinde otomatik desteklenir.

**Ek İyileştirme (İsteğe Bağlı):**
DB'ye kayıt sırasında MIME türü için `text/x-arduino` değeri kullanılabilir. Bu değişiklik `file.routes.ts` veya `file.service.ts` içinde yapılacaktır.

```typescript
// Örnek: MIME türü belirleme fonksiyonu
function getMimeType(ext: string): string {
  const mimeMap: Record<string, string> = {
    '.txt': 'text/plain',
    '.ino': 'text/x-arduino',  // YENİ
    '.js': 'application/javascript',
    // ... diğer türler
  };
  return mimeMap[ext] ?? 'application/octet-stream';
}
```

#### 4. services/textEditor.service.ts

**Değişiklik:** `.txt` kontrolü `.txt` ve `.ino` içerecek şekilde genişletilir.

**Mevcut Kod:**
```typescript
if (row.file_extension.toLowerCase() !== '.txt') {
  const error = new Error('Bu dosya türü metin editörüyle düzenlenemiyor');
  error.code = ERROR_CODES.UNSUPPORTED_EXTENSION;
  throw error;
}
```

**Yeni Kod:**
```typescript
const editableExtensions = new Set(['.txt', '.ino']);
if (!editableExtensions.has(row.file_extension.toLowerCase())) {
  const error = new Error('Bu dosya türü metin editörüyle düzenlenemiyor');
  error.code = ERROR_CODES.UNSUPPORTED_EXTENSION;
  throw error;
}
```

**Fonksiyon İmzası:** Değişmez
```typescript
export async function updateFileContent(
  fileId: string,
  teacherId: string,
  content: string
): Promise<FileRecord>
```

### Frontend Değişiklikleri

#### 1. constants/index.ts

**Değişiklik:** SUPPORTED_EXTENSIONS ve CODE_EXTENSIONS setlerine `.ino` eklenir.

```typescript
export const SUPPORTED_EXTENSIONS = new Set([
  // ... mevcut uzantılar
  '.ino',  // YENİ
]);

export const CODE_EXTENSIONS = new Set([
  // ... mevcut uzantılar
  '.ino',  // YENİ
]);
```

#### 2. components/CodeViewer.tsx

**Değişiklik:** `detectLanguage` fonksiyonuna Arduino dil etiketi eklenir.

**Mevcut Kod:**
```typescript
function detectLanguage(ext: string): string {
  const map: Record<string, string> = {
    '.js': 'JavaScript',
    '.ts': 'TypeScript',
    // ...
  };
  return map[ext.toLowerCase()] ?? ext.replace('.', '').toUpperCase();
}
```

**Yeni Kod:**
```typescript
function detectLanguage(ext: string): string {
  const map: Record<string, string> = {
    '.js': 'JavaScript',
    '.ts': 'TypeScript',
    '.ino': 'Arduino',  // YENİ
    // ...
  };
  return map[ext.toLowerCase()] ?? ext.replace('.', '').toUpperCase();
}
```

**Component Arayüzü:** Değişmez
```typescript
export interface CodeViewerProps {
  file: FileRecord;
  onClose: () => void;
}
```

#### 3. components/TextEditor.tsx

**Değişiklik:** Mevcut `TextEditorEdit` ve `TextEditorCreate` bileşenleri .ino dosyalarını destekler.

**Gerekli Değişiklik:** Yok - Bileşenler uzantıya özgü mantık içermiyor.

**Kullanım Örneği (ClassPage.tsx veya benzeri):**
```typescript
// Yeni .ino oluşturma
<TextEditorCreate
  classId={classId}
  onCreated={async (fileName, content) => {
    // Dosya adına .ino uzantısı ekle
    const fullName = fileName.endsWith('.ino') ? fileName : `${fileName}.ino`;
    
    // Blob olarak FormData'ya ekle
    const blob = new Blob([content], { type: 'text/x-arduino' });
    const formData = new FormData();
    formData.append('file', blob, fullName);
    formData.append('category', 'proje');
    
    await uploadFile(classId, formData);
  }}
  onClose={() => setShowInoEditor(false)}
/>
```

**Not:** TextEditorCreate bileşeni dosya adı için `.txt` uzantısı gösteriyor. Yeni bir prop ekleyerek uzantıyı özelleştirilebilir hale getirilebilir:

```typescript
export interface TextEditorCreateProps {
  classId: string;
  extension?: string;  // YENİ: varsayılan '.txt', .ino için '.ino' geçilebilir
  onCreated: (fileName: string, content: string) => Promise<void>;
  onClose: () => void;
}
```

## Veri Modelleri

### Database Schema

**Değişiklik:** Yok - Mevcut `files` tablosu .ino dosyalarını destekliyor.

**Mevcut files Tablosu:**
```sql
CREATE TABLE files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_extension TEXT NOT NULL,  -- .ino buraya kaydedilir
  mime_type TEXT,                 -- text/x-arduino
  size_bytes BIGINT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('performans', 'proje')),
  folder_id UUID REFERENCES folders(id) ON DELETE CASCADE,
  uploaded_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Örnek Kayıt:**
```json
{
  "id": "uuid",
  "class_id": "uuid",
  "display_name": "blink.ino",
  "storage_path": "uploads/uuid.ino",
  "file_extension": ".ino",
  "mime_type": "text/x-arduino",
  "size_bytes": 1024,
  "category": "proje",
  "folder_id": null,
  "uploaded_at": "2025-01-15T10:00:00Z",
  "updated_at": "2025-01-15T10:00:00Z"
}
```

### API Veri Yapıları

**Değişiklik:** Yok - Mevcut API yanıt formatları .ino dosyalarını destekliyor.

**FileRecord Arayüzü (types/index.ts):**
```typescript
export interface FileRecord {
  id: string;
  classId: string;
  displayName: string;
  storagePath: string;
  fileExtension: string;  // '.ino' olabilir
  mimeType?: string;       // 'text/x-arduino' olabilir
  sizeBytes: number;
  category: FileCategory;
  folderId: string | null;
  uploadedAt: Date;
  updatedAt: Date;
}
```

**FileContentResponse Arayüzü:**
```typescript
export interface FileContentResponse {
  content: string;         // .ino dosya içeriği (UTF-8 text)
  fileExtension: string;   // '.ino'
  displayName: string;     // 'blink.ino'
  sizeBytes: number;
}
```



## Correctness Properties

*Property (özellik), bir sistemin tüm geçerli çalıştırmalarında doğru olması gereken bir davranış veya karakteristiktir. Property'ler, insan tarafından okunabilir spesifikasyonlar ile makine tarafından doğrulanabilir doğruluk garantileri arasındaki köprüdür.*

### Property 1: .ino Dosya Yükleme ve Kaydetme

*For any* valid .ino file content and category (performans or proje), when uploaded to the system, the file SHALL be stored on disk and recorded in the database with correct metadata (extension, MIME type, size, category).

**Validates: Requirements 1.2, 1.4, 5.3**

### Property 2: Desteklenmeyen Uzantı Reddi

*For any* file with an extension not in SUPPORTED_EXTENSIONS, when attempting to upload, the system SHALL reject the file and return an appropriate error code (UNSUPPORTED_EXTENSION).

**Validates: Requirements 1.3**

### Property 3: Arduino Dil Etiketi

*For any* file with .ino extension, the detectLanguage function SHALL return "Arduino" as the language label.

**Validates: Requirements 2.3**

### Property 4: Büyük Dosya Önizleme Reddi

*For any* .ino file with size exceeding MAX_CODE_PREVIEW_BYTES (1 MB), the File_Preview_Service SHALL reject the preview request with PREVIEW_TOO_LARGE error code.

**Validates: Requirements 2.4**

### Property 5: UTF-8 Kodlama Round Trip

*For any* .ino file content containing UTF-8 characters (including non-ASCII characters), writing the content to disk and reading it back SHALL preserve the exact content without data loss or encoding corruption.

**Validates: Requirements 2.5, 4.2**

### Property 6: .ino İçerik Güncelleme Round Trip

*For any* existing .ino file and new content string, updating the file content via Text_Editor_Service and then reading it back via File_Preview_Service SHALL return the exact updated content.

**Validates: Requirements 3.1, 3.2, 3.4**

### Property 7: Metadata Güncelleme

*For any* .ino file content update, the Text_Editor_Service SHALL update both size_bytes (to match new content byte length) and updated_at (to current timestamp) in the database.

**Validates: Requirements 3.3**

### Property 8: Metin Dosyası İşleme

*For any* .ino file, both File_Preview_Service and Code_Viewer SHALL process it as a text file (not binary), returning string content that can be displayed character-by-character.

**Validates: Requirements 2.2, 4.1, 4.3**

### Property 9: MIME Türü Ataması

*For any* .ino file uploaded or created in the system, the File_Management_System SHALL assign the MIME type as "text/x-arduino" in the database.

**Validates: Requirements 4.4**

### Property 10: Otomatik Uzantı Ekleme

*For any* filename string provided when creating a new .ino file (without .ino extension), the system SHALL automatically append ".ino" to the filename before storage.

**Validates: Requirements 5.2**

### Property 11: Kategori Zorunluluğu

*For any* new .ino file creation attempt without a category value, the File_Management_System SHALL reject the request with CATEGORY_REQUIRED error code.

**Validates: Requirements 5.4**

### Property 12: Boş Dosya Adı Reddi

*For any* filename string composed entirely of whitespace characters (or empty string), when attempting to create a new .ino file, the Text_Editor SHALL reject the request and return a validation error.

**Validates: Requirements 5.5**

## Error Handling

### Hata Kategorileri

**1. Yükleme Hataları:**
- `UNSUPPORTED_EXTENSION`: .ino dışında desteklenmeyen uzantı yüklenmeye çalışıldı
- `FILE_TOO_LARGE`: Dosya boyutu 500 MB sınırını aştı
- `CATEGORY_REQUIRED`: Kategori bilgisi eksik

**2. Önizleme Hataları:**
- `PREVIEW_TOO_LARGE`: Dosya 1 MB önizleme sınırını aştı
- `NOT_FOUND`: Dosya veritabanında bulunamadı
- `FORBIDDEN`: Dosya başka öğretmene ait
- `STORAGE_ERROR`: Dosya diskten okunamadı

**3. Düzenleme Hataları:**
- `NOT_FOUND`: Dosya bulunamadı
- `FORBIDDEN`: Dosya başka öğretmene ait
- `UNSUPPORTED_EXTENSION`: .txt veya .ino dışı uzantı düzenlenmeye çalışıldı
- `STORAGE_ERROR`: Dosya diske yazılamadı

**4. Oluşturma Hataları:**
- `EMPTY_NAME`: Dosya adı boş veya sadece whitespace
- `CATEGORY_REQUIRED`: Kategori bilgisi eksik
- `STORAGE_ERROR`: Dosya diske yazılamadı

### Hata Yanıt Formatı

Backend hata yanıtları standart formatta döner:

```typescript
{
  error: string;      // Kullanıcıya gösterilecek hata mesajı
  code?: string;      // ERROR_CODES enum değeri
  details?: unknown;  // İsteğe bağlı detay
}
```

**Örnek Hata Yanıtları:**

```json
// Desteklenmeyen uzantı
{
  "error": "Bu dosya formatı desteklenmiyor",
  "code": "UNSUPPORTED_EXTENSION"
}

// Önizleme için çok büyük
{
  "error": "Dosya önizleme için çok büyük, lütfen indirin",
  "code": "PREVIEW_TOO_LARGE"
}

// Boş dosya adı
{
  "error": "Dosya adı boş olamaz",
  "code": "EMPTY_NAME"
}
```

### Frontend Hata Yönetimi

Frontend, backend hata kodlarına göre kullanıcı dostu mesajlar gösterir:

```typescript
function handleUploadError(error: ApiError) {
  const messageMap: Record<string, string> = {
    UNSUPPORTED_EXTENSION: '.ino dosyası yükleyebilirsiniz.',
    FILE_TOO_LARGE: 'Dosya 500 MB limitini aşıyor.',
    CATEGORY_REQUIRED: 'Lütfen bir kategori seçin.',
    STORAGE_ERROR: 'Dosya yüklenirken bir hata oluştu. Lütfen tekrar deneyin.',
  };
  
  return messageMap[error.code] ?? error.error ?? 'Beklenmeyen bir hata oluştu.';
}
```

### Hata Logları

Backend, tüm kritik hataları console.error ile loglar:

```typescript
// filePreview.service.ts
try {
  content = fs.readFileSync(row.storage_path, 'utf-8');
} catch (readErr) {
  console.error('Dosya okuma hatası:', readErr);
  throw new StorageError('Dosya içeriği yüklenirken bir hata oluştu');
}

// textEditor.service.ts
try {
  fs.writeFileSync(row.storage_path, contentBuffer);
} catch (writeErr) {
  console.error('Dosya yazma hatası:', writeErr);
  throw new StorageError('Dosya kaydedilirken bir hata oluştu');
}
```

## Testing Strategy

### Test Yaklaşımı

Bu özellik için hem **unit test** hem de **property-based test** kullanılacaktır. Her iki test türü birbirini tamamlar ve kapsamlı test kapsama sağlar.

**Unit Tests:** Spesifik örnekler, edge case'ler ve hata koşulları için
**Property Tests:** Evrensel özellikler ve tüm girdilerde doğruluk için

### Property-Based Testing Kütüphanesi

**Backend (TypeScript/Node.js):** [fast-check](https://github.com/dubzzz/fast-check)
**Frontend (React/TypeScript):** [fast-check](https://github.com/dubzzz/fast-check)

**Kurulum:**
```bash
npm install --save-dev fast-check
```

### Property Test Yapılandırması

Her property test minimum **100 iterasyon** ile çalıştırılacaktır:

```typescript
import fc from 'fast-check';

it('property test name', () => {
  fc.assert(
    fc.property(
      fc.string(), // arbitrary generator
      (input) => {
        // test assertion
      }
    ),
    { numRuns: 100 }  // minimum 100 iterasyon
  );
});
```

### Test Etiketleme

Her property test, tasarım dökümanındaki property'ye referans eden bir yorum içerecektir:

```typescript
/**
 * Feature: arduino-ino-desteği
 * Property 5: UTF-8 Kodlama Round Trip
 * 
 * For any .ino file content containing UTF-8 characters,
 * writing to disk and reading back SHALL preserve exact content.
 */
it('preserves UTF-8 content in round trip', () => {
  fc.assert(
    fc.fullUnicode().chain(chars => fc.constant(chars.repeat(10))),
    (content) => {
      // test implementation
    },
    { numRuns: 100 }
  );
});
```

### Backend Test Planı

#### 1. constants/index.ts (Unit Test)

**Dosya:** `backend/src/constants/index.test.ts`

```typescript
describe('Arduino .ino support - Constants', () => {
  it('should include .ino in SUPPORTED_EXTENSIONS', () => {
    expect(SUPPORTED_EXTENSIONS.has('.ino')).toBe(true);
  });

  it('should include .ino in CODE_EXTENSIONS', () => {
    expect(CODE_EXTENSIONS.has('.ino')).toBe(true);
  });
});
```

#### 2. filePreview.service.ts (Property Test)

**Dosya:** `backend/src/services/filePreview.service.test.ts`

**Property 5: UTF-8 Round Trip**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 5: UTF-8 Kodlama Round Trip
 */
it('preserves UTF-8 content for .ino files', async () => {
  fc.assert(
    fc.property(
      fc.unicodeString({ minLength: 1, maxLength: 1000 }),
      async (content) => {
        // Mock file upload with UTF-8 content
        const file = await createTestFile('.ino', content);
        
        // Read back via filePreview service
        const result = await getFileContent(file.id, teacherId);
        
        expect(result.content).toBe(content);
      }
    ),
    { numRuns: 100 }
  );
});
```

**Property 4: Large File Rejection**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 4: Büyük Dosya Önizleme Reddi
 */
it('rejects .ino files exceeding 1 MB', async () => {
  const largeContent = 'a'.repeat(MAX_CODE_PREVIEW_BYTES + 1);
  const file = await createTestFile('.ino', largeContent);
  
  await expect(
    getFileContent(file.id, teacherId)
  ).rejects.toMatchObject({ code: ERROR_CODES.PREVIEW_TOO_LARGE });
});
```

**Property 8: Text Processing**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 8: Metin Dosyası İşleme
 */
it('returns string content for .ino files', async () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 1, maxLength: 500 }),
      async (content) => {
        const file = await createTestFile('.ino', content);
        const result = await getFileContent(file.id, teacherId);
        
        expect(typeof result.content).toBe('string');
        expect(result.content.length).toBeGreaterThan(0);
      }
    ),
    { numRuns: 100 }
  );
});
```

#### 3. textEditor.service.ts (Property Test)

**Dosya:** `backend/src/services/textEditor.service.test.ts`

**Property 6: Content Update Round Trip**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 6: .ino İçerik Güncelleme Round Trip
 */
it('round trips .ino content updates', async () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 1, maxLength: 1000 }),
      fc.string({ minLength: 1, maxLength: 1000 }),
      async (initialContent, updatedContent) => {
        // Create file with initial content
        const file = await createTestFile('.ino', initialContent);
        
        // Update content
        await updateFileContent(file.id, teacherId, updatedContent);
        
        // Read back
        const result = await getFileContent(file.id, teacherId);
        
        expect(result.content).toBe(updatedContent);
      }
    ),
    { numRuns: 100 }
  );
});
```

**Property 7: Metadata Update**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 7: Metadata Güncelleme
 */
it('updates size_bytes and updated_at on content change', async () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 10, maxLength: 100 }),
      fc.string({ minLength: 50, maxLength: 200 }),
      async (initialContent, newContent) => {
        fc.pre(initialContent.length !== newContent.length);
        
        const file = await createTestFile('.ino', initialContent);
        const initialUpdatedAt = file.updatedAt;
        
        await new Promise(resolve => setTimeout(resolve, 10)); // Ensure time difference
        
        const updated = await updateFileContent(file.id, teacherId, newContent);
        
        expect(updated.sizeBytes).toBe(Buffer.from(newContent, 'utf-8').length);
        expect(updated.updatedAt.getTime()).toBeGreaterThan(initialUpdatedAt.getTime());
      }
    ),
    { numRuns: 100 }
  );
});
```

#### 4. multer.config.ts (Unit Test)

**Property 2: Unsupported Extension Rejection**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 2: Desteklenmeyen Uzantı Reddi
 */
it('rejects unsupported extensions', async () => {
  const unsupportedExtensions = ['.exe', '.bin', '.dll', '.bat'];
  
  for (const ext of unsupportedExtensions) {
    await expect(
      uploadFile({ filename: `test${ext}` })
    ).rejects.toMatchObject({ code: ERROR_CODES.UNSUPPORTED_EXTENSION });
  }
});
```

**Property 1: .ino Upload Success**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 1: .ino Dosya Yükleme ve Kaydetme
 */
it('accepts and stores .ino files with correct metadata', async () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 1, maxLength: 500 }),
      fc.constantFrom('performans', 'proje'),
      async (content, category) => {
        const file = await uploadFile({
          filename: 'test.ino',
          content,
          category
        });
        
        expect(file.fileExtension).toBe('.ino');
        expect(file.mimeType).toBe('text/x-arduino');
        expect(file.category).toBe(category);
        expect(file.sizeBytes).toBe(Buffer.from(content, 'utf-8').length);
        
        // Verify disk storage
        expect(fs.existsSync(file.storagePath)).toBe(true);
      }
    ),
    { numRuns: 100 }
  );
});
```

### Frontend Test Planı

#### 1. constants/index.ts (Unit Test)

**Dosya:** `frontend/src/constants/index.test.ts`

```typescript
describe('Arduino .ino support - Constants', () => {
  it('should include .ino in SUPPORTED_EXTENSIONS', () => {
    expect(SUPPORTED_EXTENSIONS.has('.ino')).toBe(true);
  });

  it('should include .ino in CODE_EXTENSIONS', () => {
    expect(CODE_EXTENSIONS.has('.ino')).toBe(true);
  });
});
```

#### 2. CodeViewer.tsx (Unit Test)

**Dosya:** `frontend/src/components/CodeViewer.test.tsx`

**Property 3: Arduino Language Label**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 3: Arduino Dil Etiketi
 */
it('displays "Arduino" label for .ino files', () => {
  const mockFile: FileRecord = {
    id: '1',
    displayName: 'blink.ino',
    fileExtension: '.ino',
    sizeBytes: 500,
    // ... other fields
  };
  
  render(<CodeViewer file={mockFile} onClose={() => {}} />);
  
  expect(screen.getByText('Arduino')).toBeInTheDocument();
});
```

#### 3. TextEditor.tsx (Unit Test & Integration Test)

**Property 10: Automatic Extension Addition**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 10: Otomatik Uzantı Ekleme
 */
it('automatically adds .ino extension to filename', () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 1, maxLength: 20 }).filter(s => !s.includes('.')),
      (fileName) => {
        const result = addExtensionIfMissing(fileName, '.ino');
        expect(result).toBe(`${fileName}.ino`);
      }
    ),
    { numRuns: 100 }
  );
});
```

**Property 12: Empty Filename Rejection**
```typescript
/**
 * Feature: arduino-ino-desteği, Property 12: Boş Dosya Adı Reddi
 */
it('rejects whitespace-only filenames', () => {
  fc.assert(
    fc.property(
      fc.stringOf(fc.constantFrom(' ', '\t', '\n')),
      (whitespaceString) => {
        const error = validateFileName(whitespaceString);
        expect(error).toBeTruthy();
        expect(error).toContain('boş');
      }
    ),
    { numRuns: 100 }
  );
});
```

### Integration Test

**End-to-End .ino Workflow Test:**

```typescript
describe('Arduino .ino file workflow', () => {
  it('completes full lifecycle: upload -> view -> edit -> save', async () => {
    // 1. Upload .ino file
    const content = 'void setup() {}\nvoid loop() {}';
    const file = await uploadFile({
      filename: 'led_blink.ino',
      content,
      category: 'proje'
    });
    
    expect(file.fileExtension).toBe('.ino');
    
    // 2. View in CodeViewer
    const viewResult = await getFileContent(file.id);
    expect(viewResult.content).toBe(content);
    
    // 3. Edit content
    const updatedContent = 'void setup() { pinMode(13, OUTPUT); }\nvoid loop() {}';
    await updateFileContent(file.id, updatedContent);
    
    // 4. Verify update
    const finalResult = await getFileContent(file.id);
    expect(finalResult.content).toBe(updatedContent);
  });
});
```

### Test Coverage Hedefleri

- **Backend Services:** %90+ kod kapsama
- **Frontend Components:** %85+ kod kapsama
- **Property Tests:** Her özellik için minimum 100 iterasyon
- **Edge Cases:** Boyut limitleri, boş input, özel karakterler

### Test Execution

```bash
# Backend tests
cd backend
npm test -- --coverage

# Frontend tests
cd frontend
npm test -- --coverage

# Property tests only
npm test -- --grep "Property"
```

