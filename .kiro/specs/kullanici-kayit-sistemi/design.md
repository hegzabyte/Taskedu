# Tasarım Belgesi: Kullanıcı Kayıt Sistemi

## Genel Bakış

Bu özellik, mevcut tek öğretmenli (sabit kimlik bilgileri) sistemi gerçek anlamda çok kullanıcılı bir platforma dönüştürür. Öğretmenler ve öğrenciler kayıt olabilecek, rol tabanlı JWT kimlik doğrulamasıyla her kullanıcı yalnızca yetkili kaynağa erişebilecek.

Mevcut sistemde `teachers` tablosu ve JWT altyapısı zaten mevcut. Bu tasarım:
- Öğrenci kullanıcı tipini ekler (`students` tablosu veya `users` birleşik tablosu)
- Kayıt endpoint'leri ekler
- JWT payload'ını `role` alanıyla genişletir
- Klasör hiyerarşisini (Ders → Sınıf → Öğrenci) otomatik yöneten servis katmanı ekler
- Rol bazlı yetkilendirme middleware'ini yeniden düzenler

### Temel Kararlar

**Tek tablo (users) vs. ayrı tablolar:** `teachers` ve `students` için ayrı tablolar yerine, tek bir `users` tablosu tercih edildi. Bu yaklaşım:
- Kullanıcı adı benzersizliğini tek kısıtla sağlar
- Giriş sorgusunu basitleştirir (iki tabloyu sorgulamak gerekmez)
- Gelecekte yeni roller eklemeyi kolaylaştırır

**Ders modeli:** Mevcut `classes` tablosu `{name, branch}` çiftleriyle sınıfları temsil ediyor (örn. "10-A", "10-B"). Bu yapı korunacak. Yeni `subjects` (dersler) tablosu eklenecek. Öğretmen-ders ilişkisi `teacher_subjects` junction tablosuyla yönetilecek.

**Klasör otomasyonu:** Kayıt ve erişim açma eylemleri sırasında klasör oluşturma işlemleri transaction içinde atomik yapılacak. Hata durumunda rollback uygulanacak.

---

## Mimari

```mermaid
flowchart TD
    FE[Frontend React/TS]
    subgraph Backend
        AR[auth.routes]
        RR[register.routes]
        MW[authenticate middleware]
        RMW[authorizeRole middleware]
        AS[auth.service]
        RS[registration.service]
        FS[folder.service]
        DB[(PostgreSQL)]
    end

    FE -->|POST /api/auth/login| AR
    FE -->|POST /api/auth/register/teacher| RR
    FE -->|POST /api/auth/register/student| RR
    AR --> AS --> DB
    RR --> RS
    RS --> AS
    RS --> FS --> DB
    MW -->|JWT doğrulama| AS
    RMW -->|rol kontrolü| MW
```

### Akış: Öğretmen Kaydı

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant RS as registration.service
    participant AS as auth.service
    participant FS as folder.service
    participant DB as PostgreSQL

    FE->>RS: registerTeacher({username, password, fullName, subjects[], registrationCode})
    RS->>RS: validateTeacherRegistrationCode(registrationCode)
    alt Kod geçersiz
        RS-->>FE: 403 INVALID_REGISTRATION_CODE
    end
    RS->>DB: BEGIN transaction
    RS->>AS: findByUsername(username)
    AS-->>RS: null (mevcut değil)
    RS->>DB: INSERT INTO users (role='teacher')
    loop Her ders için
        RS->>FS: ensureSubjectFolder(subjectName, userId)
        FS->>DB: INSERT OR IGNORE INTO folders
        RS->>DB: INSERT INTO teacher_subjects
    end
    RS->>DB: COMMIT
    RS->>AS: generateToken({userId, role})
    RS-->>FE: {token, user}
```

### Akış: Öğrenci Kaydı

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant RS as registration.service
    participant FS as folder.service
    participant DB as PostgreSQL

    FE->>RS: registerStudent({username, password, fullName, classId})
    RS->>DB: BEGIN transaction
    RS->>DB: INSERT INTO users (role='student')
    RS->>DB: SELECT subjects WHERE class has access
    loop Erişim açılmış her ders için
        RS->>FS: ensureClassFolder(subjectFolderId, classId)
        RS->>FS: createStudentFolder(classFolderId, studentName)
    end
    RS->>DB: COMMIT
    RS-->>FE: {token, user}
```

---

## Bileşenler ve Arayüzler

### Backend Yeni/Değiştirilen Bileşenler

**`registration.service.ts`** (yeni)
- `registerTeacher(data): Promise<AuthResult>` — kayıt kodu doğrulama + öğretmen kaydı + klasör oluşturma
- `registerStudent(data): Promise<AuthResult>` — öğrenci kaydı + klasör oluşturma
- `validateTeacherRegistrationCode(code: string): boolean` — `process.env.TEACHER_REGISTRATION_CODE` ile karşılaştırır

**`auth.service.ts`** (genişletilecek)
- `findUserByUsername(username): Promise<UserRow | null>` — `teachers` yerine `users` tablosundan
- `login(username, password): Promise<AuthResult>` — rol bilgisi dahil

**`authenticate.ts`** (güncellenecek)
- `req.userId` ve `req.userRole` alanları eklenecek (mevcut `req.teacherId` korunacak — geriye dönük uyumluluk)

**`authorizeRole.ts`** (yeni middleware)
- `requireRole('teacher' | 'student')` — rol bazlı erişim kontrolü

**`authorizeFolder.ts`** (yeni middleware)
- Öğrenci için: yalnızca kendi `Öğrenci_Klasörü` altındaki işlemlere izin verir
- Öğretmen için: yalnızca kendi derslerinin klasörlerine izin verir

**`register.routes.ts`** (yeni)
- `POST /api/auth/register/teacher`
- `POST /api/auth/register/student`

**`subject.routes.ts`** (yeni)
- `GET /api/subjects` — mevcut dersleri listeler
- `POST /api/classes/:classId/subjects/:subjectId/access` — erişim aç
- `DELETE /api/classes/:classId/subjects/:subjectId/access` — erişim kapat

### Frontend Yeni/Değiştirilen Bileşenler

**`RegisterPage.tsx`** (yeni)
- Öğretmen kayıt formu (ad, soyad, kullanıcı adı, şifre, **öğretmen kayıt kodu**, ders seçimi)
- Öğrenci kayıt formu (ad, soyad, kullanıcı adı, şifre, sınıf seçimi)

**`AuthContext.tsx`** (güncellenecek)
- `user` alanı `Teacher | Student` tipinde olacak
- `role` alanı eklenecek

**`ProtectedRoute.tsx`** (güncellenecek)
- `requiredRole` prop'u ile rol bazlı rota koruması

---

## Veri Modelleri

### Yeni `users` Tablosu

Mevcut `teachers` tablosunun yerini alacak birleşik kullanıcı tablosu:

```sql
-- Migration 006: users tablosu (teachers tablosunu genişletir)
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      VARCHAR(100) UNIQUE NOT NULL,  -- lowercase normalize edilmiş
  password_hash VARCHAR(255) NOT NULL,
  full_name     VARCHAR(200) NOT NULL,
  role          VARCHAR(20) NOT NULL CHECK (role IN ('teacher', 'student')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
```

> Not: `teachers` tablosu geriye dönük uyumluluk için bir süre korunacak. Migration sırasında mevcut öğretmen `users` tablosuna taşınacak.

### Yeni `subjects` Tablosu

```sql
-- Dersler (Matematik, Türkçe, Atölye vb.)
CREATE TABLE IF NOT EXISTS subjects (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(200) UNIQUE NOT NULL,  -- "Matematik", "Atölye"
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### Yeni `teacher_subjects` Tablosu

```sql
-- Öğretmen-ders atama ilişkisi
CREATE TABLE IF NOT EXISTS teacher_subjects (
  teacher_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id  UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  folder_id   UUID NOT NULL REFERENCES folders(id),  -- Ders_Klasörü
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (teacher_id, subject_id)
);
```

### Yeni `class_subject_access` Tablosu

```sql
-- Hangi sınıfın hangi derse erişimi var
CREATE TABLE IF NOT EXISTS class_subject_access (
  class_id        UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id      UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  class_folder_id UUID NOT NULL REFERENCES folders(id),  -- Sınıf_Klasörü
  granted_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (class_id, subject_id)
);
```

### Yeni `student_enrollments` Tablosu

```sql
-- Öğrenci-sınıf kayıt ilişkisi
CREATE TABLE IF NOT EXISTS student_enrollments (
  student_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_id        UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_folder_id UUID NOT NULL REFERENCES folders(id),  -- Öğrenci_Klasörü
  enrolled_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (student_id, class_id)
);
```

### Güncellenmiş TypeScript Tipleri

```typescript
// Kullanıcı rolü
export type UserRole = 'teacher' | 'student';

// Birleşik kullanıcı tipi
export interface User {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  createdAt: Date;
}

// Kayıt isteği tipleri
export interface RegisterTeacherRequest {
  username: string;
  password: string;
  fullName: string;
  subjects: string[];       // Ders adları listesi
  registrationCode: string; // Öğretmen kayıt kodu (env'den doğrulanır)
}

export interface RegisterStudentRequest {
  username: string;
  password: string;
  fullName: string;
  classId: string;  // Sınıf UUID
}

// Kayıt / giriş yanıtı
export interface AuthResult {
  token: string;
  user: User;
}

// Güncellenmiş JWT payload
export interface JwtPayload {
  userId: string;
  username: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

// Express Request genişletmesi
declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userRole?: UserRole;
      teacherId?: string;   // geriye dönük uyumluluk
      classRecord?: Class;
      fileRecord?: FileRecord;
    }
  }
}
```

### Klasör Hiyerarşisi

```
/                             (root — class_id bazlı, mevcut yapı)
└── {subject_name}/           (Ders_Klasörü — subjects tablosundan)
    └── {class_name}/         (Sınıf_Klasörü — class_subject_access)
        └── {student_name}/   (Öğrenci_Klasörü — student_enrollments)
```

Her klasör `folders` tablosunda mevcut yapıyla saklanmaya devam eder. Yeni tablolar bu klasörlere referans tutar.

---

## Doğruluk Özellikleri

*Bir özellik (property), bir sistemin tüm geçerli çalışmalarında doğru olması gereken bir karakteristik veya davranıştır — esasen, sistemin ne yapması gerektiğine dair resmi bir ifade. Özellikler, insan tarafından okunabilir spesifikasyonlar ile makine tarafından doğrulanabilir doğruluk güvenceleri arasında köprü görevi görür.*

### Özellik 1: Kullanıcı adı benzersizliği

*Herhangi bir* kullanıcı adıyla (öğretmen veya öğrenci fark etmeksizin) sistemde zaten kayıtlı bir kullanıcı varsa, aynı kullanıcı adıyla yapılan her kayıt denemesi `DUPLICATE_USERNAME` hata kodu ile 409 yanıtı döndürmelidir ve sistemdeki kullanıcı sayısı değişmemelidir.

**Validates: Requirements 1.5, 2.5**

### Özellik 2: Zayıf şifre reddi

*Herhangi bir* 8 karakterden kısa şifre ile yapılan kayıt denemesi `WEAK_PASSWORD` hata kodu ile 422 yanıtı döndürmelidir; kullanıcı kaydedilmemelidir.

**Validates: Requirements 1.6**

### Özellik 3: Başarılı kayıt sonrası token rolü

*Herhangi bir* geçerli öğretmen kaydı sonrası dönen JWT token'ı decode edildiğinde, `role` alanı `"teacher"` olmalıdır; geçerli öğrenci kaydı sonrası ise `"student"` olmalıdır.

**Validates: Requirements 1.2, 1.7, 2.2, 2.7, 7.2**

### Özellik 4: Öğretmen kaydında Ders_Klasörü oluşturma

*Herhangi bir* ders listesiyle öğretmen kaydı yapıldığında, seçilen her ders adı için `folders` tablosunda bir kök klasör oluşturulmuş olmalıdır.

**Validates: Requirements 1.3, 6.1**

### Özellik 5: Ders_Klasörü idempotency

*Herhangi bir* ders adı için, aynı ders seçilerek birden fazla öğretmen kayıt olduğunda, söz konusu ders adına sahip klasör sayısı 1'den fazla olmamalıdır.

**Validates: Requirements 1.4, 6.5**

### Özellik 6: Öğrenci kaydında Öğrenci_Klasörü oluşturma

*Herhangi bir* geçerli sınıfa öğrenci kaydolduğunda, o sınıfa erişim açılmış her ders için `{ders}/{sınıf}/{öğrenci}` yolunda bir `Öğrenci_Klasörü` oluşturulmuş olmalıdır.

**Validates: Requirements 2.3, 2.4, 6.3**

### Özellik 7: Hatalı giriş kimlik bilgileri

*Herhangi bir* geçersiz kullanıcı adı veya şifre kombinasyonuyla yapılan giriş denemesi `INVALID_CREDENTIALS` hata kodu ile 401 yanıtı döndürmelidir.

**Validates: Requirements 3.2**

### Özellik 8: Öğretmen erişim izolasyonu

*Herhangi iki farklı* öğretmen için, bir öğretmen diğerinin dersine ait klasöre erişmeye çalıştığında `FORBIDDEN` hata kodu ile 403 yanıtı döndürülmelidir.

**Validates: Requirements 4.1, 4.5**

### Özellik 9: Erişim kaldırma sonrası klasör korunması

*Herhangi bir* sınıfın ders erişimi kaldırıldığında, ilgili `Sınıf_Klasörü` ve içindeki `Öğrenci_Klasörü`'leri `folders` tablosundan silinmemelidir; yalnızca `class_subject_access` kaydı kaldırılmalıdır.

**Validates: Requirements 4.3, 6.4**

### Özellik 10: Öğrenci erişim izolasyonu

*Herhangi bir* öğrenci, kendi `Öğrenci_Klasörü` dışındaki bir klasöre dosya yükleme, silme veya düzenleme isteği gönderdiğinde `FORBIDDEN` hata kodu ile 403 yanıtı döndürülmelidir; kendi `Öğrenci_Klasörü`'nü silmeye çalışırken de aynı hata döndürülmelidir.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4**

### Özellik 11: Kullanıcı adı büyük/küçük harf normalizasyonu

*Herhangi bir* kullanıcı adı string'i için, büyük harf ve küçük harf versiyonları ile giriş yapıldığında aynı kullanıcıya ulaşılmalıdır; aynı zamanda büyük harfli versiyonla kayıt yapılması `DUPLICATE_USERNAME` hatası döndürmelidir (eğer küçük harfli versiyonu zaten kayıtlıysa).

**Validates: Requirements 7.5**

### Özellik 13: Öğretmen kayıt kodu doğrulaması

*Herhangi bir* geçersiz kayıt koduyla yapılan öğretmen kaydı denemesi `INVALID_REGISTRATION_CODE` hata kodu ile 403 yanıtı döndürmelidir ve veritabanına hiçbir kullanıcı kaydedilmemelidir.

**Validates: Requirements 1.2**

*Herhangi bir* korumalı endpoint'e geçersiz veya eksik JWT ile yapılan istek `TOKEN_INVALID` veya `TOKEN_MISSING` hata kodu ile 401 yanıtı döndürmelidir.

**Validates: Requirements 7.3**

---

## Hata Yönetimi

### Yeni Hata Kodları

`constants/index.ts`'e eklenecek yeni kodlar:

```typescript
DUPLICATE_USERNAME: 'DUPLICATE_USERNAME',
WEAK_PASSWORD: 'WEAK_PASSWORD',
INVALID_REGISTRATION_CODE: 'INVALID_REGISTRATION_CODE',
CLASS_NOT_FOUND: 'CLASS_NOT_FOUND',
SUBJECT_NOT_FOUND: 'SUBJECT_NOT_FOUND',
UNAUTHORIZED_FOLDER_ACCESS: 'UNAUTHORIZED_FOLDER_ACCESS',
```

### HTTP Yanıt Matrisi

| Durum | HTTP Kodu | Hata Kodu |
|-------|-----------|-----------|
| Kayıt — kullanıcı adı çakışması | 409 | `DUPLICATE_USERNAME` |
| Kayıt — kısa şifre | 422 | `WEAK_PASSWORD` |
| Kayıt — geçersiz öğretmen kayıt kodu | 403 | `INVALID_REGISTRATION_CODE` |
| Kayıt — sınıf bulunamadı | 404 | `CLASS_NOT_FOUND` |
| Giriş — hatalı kimlik bilgileri | 401 | `INVALID_CREDENTIALS` |
| Kaynak — başka kullanıcıya ait | 403 | `FORBIDDEN` |
| Token — eksik | 401 | `TOKEN_MISSING` |
| Token — geçersiz | 401 | `TOKEN_INVALID` |
| Token — süresi dolmuş | 401 | `TOKEN_EXPIRED` |

### Transaction Güvencesi

Kayıt işlemleri (kullanıcı oluşturma + klasör oluşturma) tek bir PostgreSQL transaction içinde gerçekleştirilecek. Klasör oluşturma başarısız olursa kullanıcı kaydı da geri alınacak; böylece yarım kalmış kayıtlar önlenecek.

---

## Test Stratejisi

### Birim Testleri (Unit Tests)

- `registration.service.ts` — geçerli/geçersiz input'larla kayıt fonksiyonları
- `auth.service.ts` — `findUserByUsername`, `login` (rol dahil)
- `authorizeRole.ts` middleware — doğru/yanlış rolle erişim
- `authorizeFolder.ts` middleware — sahiplik kontrolü
- Migration SQL'leri — tablo oluşturma ve kısıt doğrulama

Spesifik örnek testler:
- Aynı kullanıcı adıyla iki kayıt → 409
- Boş ders listesiyle öğretmen kaydı → validasyon hatası
- Geçersiz sınıf ID ile öğrenci kaydı → 404
- Mevcut öğretmen `users` tablosuna taşıma senaryosu

### Property-Based Testler (Özellik Tabanlı Testler)

**Kütüphane:** `fast-check` (frontend ve backend için — zaten TypeScript projesi)

Her property testi minimum **100 iterasyon** çalıştırılmalıdır.

**Tag formatı:** `// Feature: kullanici-kayit-sistemi, Property {N}: {property_text}`

| Property | Açıklama | fast-check Arbitraries |
|----------|----------|------------------------|
| P1 | Kullanıcı adı benzersizliği | `fc.string()` kullanıcı adları |
| P2 | Zayıf şifre reddi | `fc.string({maxLength: 7})` |
| P3 | Token'da doğru rol | `fc.record({username, password, ...})` |
| P4 | Ders klasörü oluşturma | `fc.array(fc.string())` ders listesi |
| P5 | Ders klasörü idempotency | Aynı ders adıyla `fc.nat({max: 5})` kayıt |
| P6 | Öğrenci klasörü oluşturma | Öğrenci + sınıf kombinasyonları |
| P7 | Hatalı giriş | `fc.tuple(fc.string(), fc.string())` |
| P8 | Öğretmen erişim izolasyonu | İki bağımsız öğretmen |
| P9 | Erişim kaldırma → klasör korunur | Erişim aç → kaldır → klasör sorgula |
| P10 | Öğrenci erişim izolasyonu | İki öğrenci, çapraz klasör erişimi |
| P11 | Kullanıcı adı normalizasyonu | `fc.string()` + `toUpperCase()` kombinasyonları |
| P12 | JWT doğrulama zorunluluğu | Geçersiz/rastgele token string'leri |
| P13 | Öğretmen kayıt kodu doğrulaması | `fc.string()` geçersiz kodlar, doğru kod ile karşılaştırma |

### Test Dosya Yapısı

```
backend/src/services/
  registration.service.test.ts    # Birim + integration testler
  registration.service.pbt.test.ts  # Property-based testler

backend/src/middleware/
  authorizeRole.test.ts
  authorizeFolder.test.ts
```
