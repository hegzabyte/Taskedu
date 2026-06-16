# Tasarım Dökümanı: Öğretmen Sınıf Dosya Yönetim Sistemi

## Genel Bakış

Bu döküman, öğretmenler için geliştirilecek web tabanlı dosya yönetim sisteminin teknik tasarımını açıklar. Sistem; sınıf yönetimi, dosya yükleme/silme/düzenleme, dahili kod görüntüleyici, video oynatıcı, TXT editörü ve kimlik doğrulama bileşenlerini kapsamaktadır.

### Temel Hedefler

- Her öğretmene izole, güvenli bir dosya yönetim alanı sunmak
- Kod, video ve metin dosyalarını indirmeden tarayıcıda görüntülemek/düzenlemek
- Ödev kategorisi bazında (Performans Ödevi / Proje Ödevi) dosya organizasyonu sağlamak
- Yükleme, önizleme ve düzenleme işlemlerinde akıcı kullanıcı deneyimi sunmak

### Teknoloji Seçimleri

- **Frontend**: React (TypeScript) — bileşen tabanlı mimari, güçlü ekosistem
- **Backend**: Node.js + Express (TypeScript) — REST API, dosya yönetimi kolaylığı
- **Veritabanı**: PostgreSQL — ilişkisel veri modeli, öğretmen/sınıf/dosya ilişkileri
- **Dosya Depolama**: Yerel disk (multer) veya S3 uyumlu nesne depolama
- **Kimlik Doğrulama**: JWT (JSON Web Token) + bcrypt parola hash
- **Kod Görüntüleyici**: Monaco Editor veya Prism.js + React
- **Video Oynatıcı**: HTML5 `<video>` etiketi + React sarmalayıcı
- **Metin Editörü**: CodeMirror veya basit `<textarea>` tabanlı bileşen
- **Property-Based Testing**: fast-check (TypeScript)

---

## Mimari

Sistem üç katmanlı bir mimari (3-tier) üzerine kuruludur:

```
┌─────────────────────────────────────────────┐
│              Tarayıcı (React SPA)            │
│  Sınıf Yönetimi │ Dosya Listesi │ Görüntüle  │
└──────────────────────┬──────────────────────┘
                       │ HTTPS (REST API)
┌──────────────────────▼──────────────────────┐
│          Backend API (Express.js)            │
│  Auth │ Sınıf │ Dosya │ Önizleme Endpoint    │
└──────────────────────┬──────────────────────┘
                       │
          ┌────────────┴────────────┐
          │                         │
┌─────────▼──────────┐   ┌──────────▼─────────┐
│   PostgreSQL DB     │   │   Dosya Depolama    │
│ (meta veri, auth)   │   │  (disk / S3)        │
└─────────────────────┘   └────────────────────┘
```

### Mimari Kararlar

- **SPA + REST API**: Frontend ve backend'in bağımsız geliştirilmesi ve deploy edilmesi
- **JWT Stateless Auth**: Sunucuda oturum saklanmaz; token'lar her istekte doğrulanır
- **Meta veri DB + Dosya Depolama ayrımı**: Dosya içeriği disk/S3'te; ad, kategori, tarih bilgileri DB'de
- **Sunucu taraflı yetkilendirme**: Her API endpoint'i token'daki `teacherId` ile kaynak sahipliğini doğrular

---

## Bileşenler ve Arayüzler

### Frontend Bileşenleri

```
src/
├── pages/
│   ├── LoginPage          # Giriş formu
│   ├── DashboardPage      # Sınıf listesi
│   └── ClassPage          # Dosya listesi + işlemler
├── components/
│   ├── ClassCard          # Sınıf kartı
│   ├── FileList           # Dosya tablosu (listeleme + arama + sıralama)
│   ├── FileUploadModal    # Yükleme modalı (drag&drop + ilerleme çubuğu)
│   ├── CodeViewer         # Syntax highlight'lı kod görüntüleyici
│   ├── VideoPlayer        # Dahili video oynatıcı
│   ├── TextEditor         # TXT oluşturma/düzenleme editörü
│   ├── ConfirmDialog      # Silme onay modalı
│   └── FileEditModal      # Dosya meta veri düzenleme
└── hooks/
    ├── useAuth            # JWT yönetimi, oturum durumu
    ├── useClasses         # Sınıf CRUD
    └── useFiles           # Dosya CRUD + arama
```

### Backend API Endpoint'leri

#### Kimlik Doğrulama
| Method | Path | Açıklama |
|--------|------|----------|
| POST | `/api/auth/login` | Giriş, JWT döner |
| POST | `/api/auth/logout` | Oturum sonlandırma (client-side) |

#### Sınıf Yönetimi
| Method | Path | Açıklama |
|--------|------|----------|
| GET | `/api/classes` | Öğretmenin sınıflarını listele |
| POST | `/api/classes` | Yeni sınıf oluştur |
| PUT | `/api/classes/:id` | Sınıf adını güncelle |
| DELETE | `/api/classes/:id` | Sınıfı ve dosyaları sil |

#### Dosya Yönetimi
| Method | Path | Açıklama |
|--------|------|----------|
| GET | `/api/classes/:classId/files` | Dosyaları listele (arama + sıralama) |
| POST | `/api/classes/:classId/files` | Dosya yükle (multipart/form-data) |
| PUT | `/api/files/:fileId` | Meta veri güncelle (ad, kategori) |
| DELETE | `/api/files/:fileId` | Dosyayı sil |
| GET | `/api/files/:fileId/content` | Dosya içeriğini oku (kod/TXT önizleme) |
| PUT | `/api/files/:fileId/content` | TXT içeriğini güncelle |

### Middleware Katmanı

```
authenticate(req)     → JWT doğrula, req.teacherId'yi ata
authorizeClass(req)   → class.teacherId === req.teacherId kontrolü
authorizeFile(req)    → file'ın ait olduğu class üzerinden sahiplik kontrolü
```

---

## Veri Modelleri

### teachers (Öğretmenler)

```sql
CREATE TABLE teachers (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username    VARCHAR(100) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name   VARCHAR(200) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### classes (Sınıflar)

```sql
CREATE TABLE classes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id  UUID NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  name        VARCHAR(200) NOT NULL,
  branch      VARCHAR(100),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (teacher_id, name)   -- aynı öğretmen aynı isimde iki sınıf açamaz
);
```

### files (Dosyalar)

```sql
CREATE TABLE files (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id      UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  display_name  VARCHAR(255) NOT NULL,
  storage_path  TEXT NOT NULL,           -- disk/S3 yolu
  file_extension VARCHAR(20) NOT NULL,
  mime_type     VARCHAR(100),
  size_bytes    BIGINT NOT NULL,
  category      VARCHAR(50) NOT NULL     -- 'performans' | 'proje'
                CHECK (category IN ('performans', 'proje')),
  uploaded_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### TypeScript Arayüzleri

```typescript
interface Teacher {
  id: string;
  username: string;
  fullName: string;
  createdAt: Date;
}

interface Class {
  id: string;
  teacherId: string;
  name: string;
  branch?: string;
  createdAt: Date;
}

type FileCategory = 'performans' | 'proje';

interface FileRecord {
  id: string;
  classId: string;
  displayName: string;
  storagePath: string;
  fileExtension: string;
  mimeType?: string;
  sizeBytes: number;
  category: FileCategory;
  uploadedAt: Date;
  updatedAt: Date;
}

interface FileListQuery {
  search?: string;
  sortBy?: 'displayName' | 'category' | 'uploadedAt';
  sortOrder?: 'asc' | 'desc';
}
```

### Desteklenen Dosya Türleri

```typescript
const SUPPORTED_EXTENSIONS = new Set([
  // Metin/Döküman
  '.txt', '.pdf',
  // Görsel
  '.jpg', '.jpeg', '.png',
  // Video
  '.mp4', '.avi', '.mov',
  // Kod
  '.js', '.ts', '.py', '.java', '.c', '.cpp', '.cs',
  '.html', '.css', '.json', '.xml'
]);

const CODE_EXTENSIONS = new Set([
  '.js', '.ts', '.py', '.java', '.c', '.cpp', '.cs',
  '.html', '.css', '.json', '.xml'
]);

const VIDEO_EXTENSIONS = new Set(['.mp4', '.avi', '.mov']);

const MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024; // 500 MB
const MAX_CODE_PREVIEW_BYTES = 1 * 1024 * 1024; // 1 MB
```

---


## Doğruluk Özellikleri (Correctness Properties)

*Bir özellik (property), bir sistemin tüm geçerli çalışmalarında doğru olması gereken bir davranış veya karakteristiktir — temel olarak sistemin ne yapması gerektiğini anlatan biçimsel bir ifadedir. Özellikler, insan tarafından okunabilir spesifikasyonlar ile makine tarafından doğrulanabilir doğruluk garantileri arasındaki köprüyü oluşturur.*

---

### Özellik 1: Sınıf Oluşturma Round-Trip

*Her geçerli* (ad, branş) çifti için yeni sınıf oluşturulduğunda, ardından sınıf listesi sorgulandığında, oluşturulan sınıfın listede yer alması ve doğru ad/branş bilgisine sahip olması gerekir.

**Doğrular: Gereksinim 1.2**

---

### Özellik 2: Sınıf Adı Güncelleme Round-Trip

*Her geçerli* sınıf ve yeni ad değeri için, sınıf adı güncellendikten sonra sınıf listesinden okunduğunda güncellenmiş adın yansıtılması gerekir.

**Doğrular: Gereksinim 1.3**

---

### Özellik 3: Sınıf Silme Cascade

*Her* rastgele dosya içeren sınıf için, sınıf silindiğinde ne sınıfın ne de ona ait dosyaların listede görünmemesi gerekir.

**Doğrular: Gereksinim 1.4**

---

### Özellik 4: Aynı Adda Sınıf Çakışma Reddi

*Her geçerli* sınıf adı için, aynı öğretmen tarafından aynı isimde ikinci bir sınıf oluşturulma girişimi reddedilmeli ve hata mesajı döndürülmelidir.

**Doğrular: Gereksinim 1.5**

---

### Özellik 5: Desteklenen Uzantıyla Dosya Yükleme Round-Trip

*Her* desteklenen dosya uzantısı (.txt, .pdf, .jpg, .jpeg, .png, .mp4, .avi, .mov, .js, .ts, .py, .java, .c, .cpp, .cs, .html, .css, .json, .xml) için, dosya yüklendiğinde sınıf dosya listesinde görünmesi gerekir.

**Doğrular: Gereksinim 2.1, 2.3**

---

### Özellik 6: Desteklenmeyen Uzantı Reddi

*Her* desteklenmeyen dosya uzantısı için yükleme girişimi reddedilmeli; dosya sisteme eklenmemelidir.

**Doğrular: Gereksinim 2.5**

---

### Özellik 7: Dosya Silme Round-Trip

*Her* var olan dosya için, dosya silindiğinde sınıf dosya listesinde artık görünmemesi gerekir.

**Doğrular: Gereksinim 3.2**

---

### Özellik 8: Dosya Meta Veri Güncelleme Round-Trip

*Her geçerli* ad ve kategori çifti için, dosya meta verisi güncellendiğinde listeleme/sorgulama sonucunda güncellenmiş değerlerin döndürülmesi gerekir.

**Doğrular: Gereksinim 4.1, 4.2**

---

### Özellik 9: Boş Ad Reddi

*Her* whitespace'ten oluşan ya da boş string olan ad değeri için, sınıf veya dosya oluşturma/düzenleme işlemi reddedilmeli ve kayıt oluşturulmamalıdır.

**Doğrular: Gereksinim 4.3, 7.5**

---

### Özellik 10: Kod Görüntüleyici Render Özellikleri

*Her* desteklenen kod uzantısına (.js, .ts, .py, .java, .c, .cpp, .cs, .html, .css, .json, .xml) sahip dosya için, Kod_Görüntüleyici'nin döndürdüğü çıktı hem içeriği hem satır numaralarını hem de dosya uzantısına karşılık gelen dil bilgisini içermelidir.

**Doğrular: Gereksinim 5.1, 5.2, 5.3**

---

### Özellik 11: TXT İçerik Round-Trip

*Her geçerli* metin içeriği için, içerik TXT dosyasına kaydedilip ardından okunduğunda özdeş içeriğin geri alınması gerekir.

**Doğrular: Gereksinim 7.2, 7.3, 7.4**

---

### Özellik 12: Geçersiz Kimlik Bilgisi Reddi

*Her* geçersiz kullanıcı adı/şifre kombinasyonu için, giriş girişimi başarısızlıkla sonuçlanmalı ve kimlik doğrulanmamalıdır.

**Doğrular: Gereksinim 8.3**

---

### Özellik 13: Yetkisiz Erişim Engeli

*Her* korumalı API endpoint'i için; süresi dolmuş token ile yapılan istek veya başka bir öğretmene ait kaynağa erişim girişimi reddedilmeli ve erişim verilmemelidir.

**Doğrular: Gereksinim 8.4, 8.5**

---

### Özellik 14: Arama Filtresi Tutarlılığı

*Her* arama sorgusu ve dosya listesi için, filtreleme sonucunda dönen tüm dosyaların adlarının arama terimiyle eşleşmesi (içermesi) gerekir.

**Doğrular: Gereksinim 9.2**

---

### Özellik 15: Sıralama Kararlılığı

*Her* geçerli sıralama kriteri (ad, kategori, yükleme tarihi) ve sıralama yönü (artan/azalan) için, dönen dosya listesinin ilgili kritere göre doğru sıralanmış olması gerekir.

**Doğrular: Gereksinim 9.3**

---

## Hata Yönetimi

### Doğrulama Hataları (422 Unprocessable Entity)

| Durum | Mesaj |
|-------|-------|
| Boş sınıf/dosya adı | "Dosya adı boş olamaz" |
| Aynı isimde sınıf | "Bu isimde bir sınıf zaten mevcut" |
| Desteklenmeyen uzantı | "Bu dosya formatı desteklenmiyor" |
| Kategori belirtilmemiş | "Ödev kategorisi seçilmeli" |

### Boyut Hataları (413 Payload Too Large)

| Durum | Mesaj |
|-------|-------|
| Dosya > 500 MB | "Dosya boyutu 500 MB sınırını aşıyor" |
| Kod önizleme > 1 MB | "Dosya önizleme için çok büyük, lütfen indirin" |

### Kimlik Doğrulama/Yetkilendirme Hataları

| Durum | HTTP Kodu | Mesaj |
|-------|-----------|-------|
| Geçersiz kimlik bilgisi | 401 | "Kullanıcı adı veya şifre hatalı" |
| Token eksik/geçersiz | 401 | Giriş sayfasına yönlendirme |
| Süresi dolmuş token | 401 | Giriş sayfasına yönlendirme |
| Başka öğretmenin kaynağı | 403 | "Bu kaynağa erişim izniniz yok" |

### Depolama Hataları (500 Internal Server Error)

| Durum | Mesaj |
|-------|-------|
| Dosya silinirken hata | "Dosya silinirken bir hata oluştu" |
| Dosya okunurken hata | "Dosya içeriği yüklenirken bir hata oluştu" |
| Dosya yazılırken hata | "Dosya kaydedilirken bir hata oluştu" |

### Hata Yönetimi İlkeleri

1. **Tutarlı hata formatı**: Tüm API hataları `{ error: string, code: string }` formatında döner
2. **Atomik işlemler**: DB kaydı ile dosya sistemi işlemi birlikte başarılı ya da birlikte başarısız olmalı
3. **Kısmi silme koruması**: Dosya silme depolama hatasında DB kaydı silinmez
4. **Kullanıcıya dönük mesajlar**: Teknik hata detayları kullanıcıya iletilmez; loglanır

---

## Test Stratejisi

### Çift Katmanlı Test Yaklaşımı

Sistem **birim testleri** ve **özellik tabanlı testler (property-based testing)** ile kapsamlı biçimde test edilmelidir. Bu iki yaklaşım birbirini tamamlayıcı niteliktedir:

- **Birim testleri**: Belirli örnekler, edge-case'ler ve hata koşulları için
- **Özellik testleri**: Rastgele üretilen girdiler üzerinde evrensel doğruluk kuralları için

### Özellik Tabanlı Test Konfigürasyonu

**Kullanılacak kütüphane**: `fast-check` (TypeScript için property-based testing)

```bash
npm install --save-dev fast-check
```

Her özellik testi:
- Minimum **100 iterasyon** çalıştırılmalıdır (`numRuns: 100`)
- Test başında özelliği referans eden bir yorum içermelidir
- Etiket formatı: `// Özellik: ogretmen-sinif-dosya-yonetimi, Özellik {N}: {açıklama}`

```typescript
// Özellik: ogretmen-sinif-dosya-yonetimi, Özellik 1: Sınıf Oluşturma Round-Trip
test('sınıf oluşturma round-trip', () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 1 }),
      fc.option(fc.string()),
      (name, branch) => {
        const cls = createClass({ name: name.trim(), branch });
        expect(listClasses()).toContainEqual(expect.objectContaining({ name, branch }));
      }
    ),
    { numRuns: 100 }
  );
});
```

### Birim Test Kapsamı

**Backend Birim Testleri** (Jest):

- `auth.service.test.ts` — giriş, token doğrulama, süresi dolmuş token
- `class.service.test.ts` — CRUD, çakışan ad, boş ad
- `file.service.test.ts` — yükleme, silme, meta veri güncelleme, uzantı/boyut validasyonu
- `filePreview.service.test.ts` — kod içeriği okuma, boyut sınırı
- `textEditor.service.test.ts` — TXT oluşturma, güncelleme, round-trip
- `search.service.test.ts` — arama filtresi, sıralama

**Frontend Birim Testleri** (Vitest + Testing Library):

- `CodeViewer.test.tsx` — dil tespiti, satır numaraları
- `FileList.test.tsx` — arama, sıralama
- `ConfirmDialog.test.tsx` — onay/iptal akışı
- `TextEditor.test.tsx` — içerik yükleme ve kaydetme

### Edge-Case Testleri

Aşağıdaki edge-case'ler birim testleri ile özel olarak kapsanmalıdır:

| Gereksinim | Edge-Case |
|------------|-----------|
| 2.2 | Kategori seçilmeden yükleme girişimi |
| 2.4 | Tam olarak 500 MB ve 500 MB + 1 byte boyutlu dosya |
| 5.4 | Tam olarak 1 MB ve 1 MB + 1 byte boyutlu kod dosyası |
| 3.3 | Depolama katmanı hatası simülasyonu (mock) |

### Özellik Test Listesi

Her özellik (1–15), tek bir property-based test ile kapsanmalıdır:

| Özellik | Test Dosyası |
|---------|-------------|
| 1 — Sınıf Oluşturma Round-Trip | `class.property.test.ts` |
| 2 — Sınıf Adı Güncelleme Round-Trip | `class.property.test.ts` |
| 3 — Sınıf Silme Cascade | `class.property.test.ts` |
| 4 — Çakışan Ad Reddi | `class.property.test.ts` |
| 5 — Desteklenen Uzantı Round-Trip | `file.property.test.ts` |
| 6 — Desteklenmeyen Uzantı Reddi | `file.property.test.ts` |
| 7 — Dosya Silme Round-Trip | `file.property.test.ts` |
| 8 — Meta Veri Güncelleme Round-Trip | `file.property.test.ts` |
| 9 — Boş Ad Reddi | `validation.property.test.ts` |
| 10 — Kod Görüntüleyici Render | `codeViewer.property.test.ts` |
| 11 — TXT İçerik Round-Trip | `textEditor.property.test.ts` |
| 12 — Geçersiz Kimlik Reddi | `auth.property.test.ts` |
| 13 — Yetkisiz Erişim Engeli | `auth.property.test.ts` |
| 14 — Arama Filtresi Tutarlılığı | `search.property.test.ts` |
| 15 — Sıralama Kararlılığı | `search.property.test.ts` |
