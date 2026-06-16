# Uygulama Planı: Kullanıcı Kayıt Sistemi

## Genel Bakış

Mevcut tek öğretmenli sistem çok kullanıcılı platforma dönüştürülecek. Görevler şu sırayla ilerler: veritabanı migration'ları → backend servis ve middleware → route'lar → frontend kayıt/auth güncellemeleri → entegrasyon.

## Görevler

- [x] 1. Veritabanı migration'ları ve tip güncellemeleri
  - [x] 1.1 Yeni migration dosyaları oluştur
    - `006_create_users.sql`: `users` tablosu (id, username, password_hash, full_name, role CHECK IN ('teacher','student'), created_at); username üzerine UNIQUE index; mevcut öğretmeni `teachers` tablosundan `users`'a kopyalayan INSERT
    - `007_create_subjects.sql`: `subjects` tablosu (id, name UNIQUE, created_at)
    - `008_create_teacher_subjects.sql`: `teacher_subjects` tablosu (teacher_id → users, subject_id → subjects, folder_id → folders, PRIMARY KEY (teacher_id, subject_id))
    - `009_create_class_subject_access.sql`: `class_subject_access` tablosu (class_id → classes, subject_id → subjects, class_folder_id → folders, PRIMARY KEY (class_id, subject_id))
    - `010_create_student_enrollments.sql`: `student_enrollments` tablosu (student_id → users, class_id → classes, student_folder_id → folders, PRIMARY KEY (student_id, class_id))
    - _Gereksinimler: 7.1, 7.2_

  - [ ]* 1.2 Migration SQL testlerini güncelle
    - `migrations.test.ts`'de yeni tabloların oluşturulduğunu ve kısıtların doğru çalıştığını doğrula
    - `role` CHECK kısıtını test et (geçersiz rol → hata)
    - _Gereksinimler: 7.1_

  - [x] 1.3 Backend TypeScript tiplerini güncelle (`backend/src/types/index.ts`)
    - `UserRole = 'teacher' | 'student'` ekle
    - `User` arayüzü ekle (Teacher'ı genişletmeden bağımsız)
    - `RegisterTeacherRequest`, `RegisterStudentRequest`, `AuthResult` arayüzleri ekle
    - `JwtPayload`'ı `userId` + `role` alanlarıyla güncelle (mevcut `teacherId` geriye dönük uyumluluk için koru)
    - `Express.Request`'i `userId?: string; userRole?: UserRole` ile genişlet
    - _Gereksinimler: 7.2, 7.3_

  - [x] 1.4 Yeni hata kodlarını `constants/index.ts`'e ekle
    - `DUPLICATE_USERNAME`, `WEAK_PASSWORD`, `INVALID_REGISTRATION_CODE`, `CLASS_NOT_FOUND`, `SUBJECT_NOT_FOUND`, `UNAUTHORIZED_FOLDER_ACCESS`
    - _Gereksinimler: 1.5, 1.6, 1.7, 2.5, 2.6_

- [x] 2. `auth.service.ts` güncelleme
  - [x] 2.1 `auth.service.ts`'i `users` tablosunu kullanacak şekilde güncelle
    - `findUserByUsername(username)` fonksiyonu ekle — `users` tablosunu sorgular, lowercase normalize eder
    - `generateToken` fonksiyonunu `{ userId, role }` payload'ı üretecek şekilde güncelle
    - `login` fonksiyonunu `users` tablosundan sorgulamak ve `AuthResult` dönmek üzere güncelle
    - Mevcut `findTeacherByUsername` / `generateToken(teacher)` fonksiyonlarını koru (geriye dönük uyumluluk)
    - `hashPassword(password)` yardımcı fonksiyonu ekle (bcrypt, min. 10 salt round) — Gereksinim 7.1
    - _Gereksinimler: 3.1, 3.2, 7.1, 7.5_

  - [ ]* 2.2 `auth.service.test.ts`'e yeni login testleri ekle
    - `users` tablosundan geçerli öğretmen/öğrenci girişi başarılı
    - Hatalı şifre → `INVALID_CREDENTIALS`
    - Bilinmeyen kullanıcı adı → `INVALID_CREDENTIALS`
    - _Gereksinimler: 3.2_

- [x] 3. `authenticate.ts` middleware güncelleme
  - [x] 3.1 `authenticate.ts`'i yeni JWT payload'ına göre güncelle
    - `verifyToken` çıktısından `req.userId` ve `req.userRole` ata
    - `req.teacherId = payload.userId` geriye dönük uyumluluk için koru (mevcut route'lar kırılmasın)
    - _Gereksinimler: 7.2, 7.3_

- [x] 4. `registration.service.ts` oluşturma
  - [x] 4.1 `registration.service.ts`'i oluştur — öğretmen kaydı
    - `registerTeacher(data: RegisterTeacherRequest): Promise<AuthResult>` fonksiyonu
    - `process.env.TEACHER_REGISTRATION_CODE` ile kayıt kodu doğrulama → geçersizse `INVALID_REGISTRATION_CODE` / 403
    - Şifre uzunluğu ≥ 8 kontrolü → kısaysa `WEAK_PASSWORD` / 422
    - `username.toLowerCase()` normalizasyonu
    - PostgreSQL transaction içinde: `users`'a INSERT → her ders için `ensureSubjectFolder` → `teacher_subjects`'e INSERT
    - Kullanıcı adı çakışması (unique ihlali) → `DUPLICATE_USERNAME` / 409
    - Başarıda JWT token + `User` nesnesi dön
    - _Gereksinimler: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 6.1, 7.1, 7.6_

  - [x] 4.2 `registration.service.ts`'e öğrenci kaydı ekle
    - `registerStudent(data: RegisterStudentRequest): Promise<AuthResult>` fonksiyonu
    - Şifre uzunluğu ≥ 8 kontrolü → `WEAK_PASSWORD` / 422
    - `username.toLowerCase()` normalizasyonu
    - `classId` geçerliliği kontrolü → bulunamazsa `CLASS_NOT_FOUND` / 404
    - PostgreSQL transaction içinde: `users`'a INSERT → `class_subject_access`'ten o sınıfa açık dersleri sorgula → her ders için `ensureClassFolder` + `createStudentFolder` → `student_enrollments`'a INSERT
    - Kullanıcı adı çakışması → `DUPLICATE_USERNAME` / 409
    - Başarıda JWT token + `User` nesnesi dön
    - _Gereksinimler: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 6.2, 6.3_

  - [x] 4.3 `ensureSubjectFolder` ve `ensureClassFolder` yardımcı fonksiyonlarını ekle
    - `ensureSubjectFolder(subjectName, userId)`: `subjects`'a INSERT OR IGNORE, `folders`'a kök klasör oluştur (idempotent — aynı isimli klasör varsa mevcut id'yi dön), `teacher_subjects`'e ekle
    - `ensureClassFolder(subjectFolderId, classId)`: sınıf klasörü yoksa oluştur, `class_subject_access`'e ekle
    - _Gereksinimler: 1.3, 6.1, 6.2, 6.5_

  - [ ]* 4.4 `registration.service.test.ts` oluştur — birim testler
    - Geçerli öğretmen kaydı → token + user döner, klasörler oluşur
    - Geçersiz kayıt kodu → `INVALID_REGISTRATION_CODE`
    - Kısa şifre → `WEAK_PASSWORD`
    - Duplicate kullanıcı adı → `DUPLICATE_USERNAME`
    - Geçersiz classId ile öğrenci kaydı → `CLASS_NOT_FOUND`
    - _Gereksinimler: 1.2, 1.6, 1.7, 2.6_

  - [ ]* 4.5 `registration.service.pbt.test.ts` oluştur — property-based testler
    - **Özellik 1: Kullanıcı adı benzersizliği** — aynı username ile iki kayıt → `DUPLICATE_USERNAME` / 409, kullanıcı sayısı değişmez
    - **Validates: Gereksinimler 1.5, 2.5**
    - **Özellik 2: Zayıf şifre reddi** — `fc.string({maxLength: 7})` ile kayıt → `WEAK_PASSWORD` / 422, kullanıcı kaydedilmez
    - **Validates: Gereksinim 1.6**
    - **Özellik 3: Token'da doğru rol** — geçerli öğretmen kaydı sonrası token decode → `role === 'teacher'`; öğrenci → `role === 'student'`
    - **Validates: Gereksinimler 1.7, 2.7, 7.2**
    - **Özellik 4: Ders klasörü oluşturma** — `fc.array(fc.string())` ders listesi ile öğretmen kaydı → her ders için klasör var
    - **Validates: Gereksinimler 1.3, 6.1**
    - **Özellik 5: Ders klasörü idempotency** — aynı ders adıyla `fc.nat({max:5})` öğretmen kaydı → o ders adına sahip klasör sayısı 1
    - **Validates: Gereksinimler 1.4, 6.5**
    - **Özellik 6: Öğrenci klasörü oluşturma** — geçerli sınıfa öğrenci kaydı → her erişim açık ders için `{ders}/{sınıf}/{öğrenci}` klasörü var
    - **Validates: Gereksinimler 2.3, 2.4, 6.3**
    - **Özellik 11: Kullanıcı adı normalizasyonu** — büyük harfli username ile kayıt → küçük harfli versiyon kayıtlıysa `DUPLICATE_USERNAME`
    - **Validates: Gereksinim 7.5**
    - **Özellik 13: Öğretmen kayıt kodu doğrulaması** — `fc.string()` geçersiz kod → `INVALID_REGISTRATION_CODE`, DB'ye kayıt yok
    - **Validates: Gereksinim 1.2**
    - _Minimum 100 iterasyon, tag: `// Feature: kullanici-kayit-sistemi, Property N`_

- [x] 5. Checkpoint — Tüm testler geçmeli
  - Tüm testler geçmeli, sorunlar varsa kullanıcıya danış.

- [x] 6. `authorizeRole.ts` ve `authorizeFolder.ts` middleware'leri oluşturma
  - [x] 6.1 `authorizeRole.ts` oluştur
    - `requireRole(...roles: UserRole[])` factory fonksiyonu
    - `req.userRole` yoksa veya izin verilen roller arasında değilse → `FORBIDDEN` / 403
    - _Gereksinimler: 4.1, 5.1_

  - [x] 6.2 `authorizeFolder.ts` oluştur
    - `authorizeFolder` middleware: `req.userRole === 'teacher'` ise öğretmenin `teacher_subjects`'te folder'a erişimi var mı kontrol et; `req.userRole === 'student'` ise öğrencinin `student_enrollments.student_folder_id` hiyerarşisinde mi kontrol et
    - Öğrencinin kendi `Öğrenci_Klasörü`nü silmesini engelle
    - Erişim yoksa → `FORBIDDEN` / 403
    - _Gereksinimler: 4.1, 4.5, 5.1, 5.2, 5.3, 5.4_

  - [x] 6.3 `authorizeRole.test.ts` ve `authorizeFolder.test.ts` oluştur
    - `requireRole('teacher')` — öğrenci token'ı ile → 403
    - `authorizeFolder` — öğrenci başka öğrencinin klasörüne → 403
    - `authorizeFolder` — öğrenci kendi klasörüne → izin verir
    - `authorizeFolder` — öğretmen kendi dersinin klasörüne → izin verir
    - `authorizeFolder` — öğretmen başka dersin klasörüne → 403
    - _Gereksinimler: 4.5, 5.1, 5.3, 5.4_

  - [x] 6.4 Property-based testler — erişim izolasyonu
    - **Özellik 8: Öğretmen erişim izolasyonu** — iki farklı öğretmen, birinin ders klasörüne diğeri erişirse → 403
    - **Validates: Gereksinimler 4.1, 4.5**
    - **Özellik 10: Öğrenci erişim izolasyonu** — iki öğrenci, çapraz klasör erişimi → 403; kendi klasörünü silmeye çalışma → 403
    - **Validates: Gereksinimler 5.1, 5.2, 5.3, 5.4**

- [x] 7. `register.routes.ts` ve `subject.routes.ts` oluşturma
  - [x] 7.1 `register.routes.ts` oluştur
    - `POST /api/auth/register/teacher` → `registration.service.registerTeacher`
    - `POST /api/auth/register/student` → `registration.service.registerStudent`
    - Input validasyonu: zorunlu alanlar, `subjects` array boş olamaz (öğretmen için)
    - _Gereksinimler: 1.1, 2.1_

  - [x] 7.2 `subject.routes.ts` oluştur
    - `GET /api/subjects` — mevcut dersleri listeler (auth gerektirmez, kayıt formları için)
    - `GET /api/classes` — mevcut sınıfları listeler (kayıt formları için)
    - `POST /api/classes/:classId/subjects/:subjectId/access` — `requireRole('teacher')` + erişim aç → `ensureClassFolder` çağrısı
    - `DELETE /api/classes/:classId/subjects/:subjectId/access` — `requireRole('teacher')` + `class_subject_access` kaydını sil (klasörlere dokunma)
    - _Gereksinimler: 4.2, 4.3, 6.2, 6.4_

  - [x] 7.3 `backend/src/index.ts`'e yeni route'ları kaydet
    - `registerRoutes` ve `subjectRoutes`'u import et ve `app.use` ile bağla
    - _Gereksinimler: 1.1, 2.1, 3.1_

- [x] 8. Mevcut `auth.routes.ts` güncelleme
  - [x] 8.1 `POST /api/auth/login` route'unu `users` tabanlı `login`'e bağla
    - `auth.service.login` güncellendikten sonra route yanıtını `{ token, user }` formatına getir
    - Geriye dönük uyumluluk: `teacher` alanı da yanıtta dönsün (mevcut frontend bağımlılığı için)
    - _Gereksinimler: 3.1, 3.2_

  - [x] 8.2 Property-based test — JWT doğrulama zorunluluğu
    - **Özellik 7: Hatalı giriş kimlik bilgileri** — `fc.tuple(fc.string(), fc.string())` geçersiz kombinasyonlar → `INVALID_CREDENTIALS`
    - **Validates: Gereksinim 3.2**
    - **Özellik 12: JWT doğrulama zorunluluğu** — rastgele token string'leri ile korumalı endpoint'lere istek → 401
    - **Validates: Gereksinimler 7.3, 7.4**

- [x] 9. Checkpoint — Backend entegrasyon testleri geçmeli
  - Tüm backend testleri geçmeli, sorunlar varsa kullanıcıya danış.

- [x] 10. Frontend tip ve context güncellemeleri
  - [x] 10.1 `frontend/src/types/index.ts`'i güncelle
    - `UserRole = 'teacher' | 'student'` ekle
    - `User` arayüzü ekle (id, username, fullName, role, createdAt)
    - `RegisterTeacherRequest`, `RegisterStudentRequest` ekle
    - `AuthResult` ekle (`token`, `user`)
    - `LoginResponse`'u `{ token, user: User }` formatına güncelle
    - _Gereksinimler: 3.1, 3.3, 3.4_

  - [x] 10.2 `frontend/src/context/AuthContext.tsx`'i güncelle
    - `teacher` state'ini `user: User | null` olarak yeniden adlandır
    - `role` alanı ekle (`user?.role ?? null`)
    - `login` fonksiyonunu yeni `AuthResult` formatını okuyacak şekilde güncelle
    - `register(data, type)` fonksiyonu ekle — teacher veya student kaydı için
    - localStorage key'ini `auth_user` olarak güncelle (eski `auth_teacher` key'ini de temizle)
    - `AuthState` arayüzüne `role`, `register` ekle
    - _Gereksinimler: 3.1, 3.3, 3.4_

  - [x] 10.3 `frontend/src/api/auth.api.ts`'i güncelle
    - `registerTeacherApi(data)` ve `registerStudentApi(data)` fonksiyonları ekle
    - `getSubjectsApi()` ve `getClassesApi()` fonksiyonları ekle (kayıt formları için)
    - _Gereksinimler: 1.1, 2.1_

- [x] 11. `ProtectedRoute.tsx` ve `App.tsx` güncelleme
  - [x] 11.1 `ProtectedRoute.tsx`'i `requiredRole` prop'uyla güncelle
    - `requiredRole?: UserRole` prop ekle
    - Kullanıcı authenticate ama yanlış roldeyse `/dashboard`'a yönlendir
    - _Gereksinimler: 3.3, 3.4_

  - [x] 11.2 `App.tsx`'e `/register` route ekle
    - `RegisterPage` için lazy import
    - `/register` route'unu ekle (ProtectedRoute gerektirmez)
    - _Gereksinimler: 1.1, 2.1_

- [x] 12. `RegisterPage.tsx` oluşturma
  - [x] 12.1 `frontend/src/pages/RegisterPage.tsx` oluştur
    - Rol seçimi (öğretmen / öğrenci) ile başlayan form
    - Öğretmen formu: ad soyad, kullanıcı adı, şifre, ders seçimi (subjects API'den çekilir, çoklu seçim), öğretmen kayıt kodu alanı
    - Öğrenci formu: ad soyad, kullanıcı adı, şifre, sınıf seçimi (classes API'den çekilir, tekli seçim)
    - Hata mesajları: `DUPLICATE_USERNAME`, `WEAK_PASSWORD`, `INVALID_REGISTRATION_CODE`, `CLASS_NOT_FOUND`
    - Başarılı kayıt sonrası `AuthContext.register` çağrısı ve `/dashboard`'a yönlendirme
    - `LoginPage.tsx`'e "Kayıt Ol" linki, `LoginPage.tsx`'e geri dön linki
    - _Gereksinimler: 1.1, 1.2, 1.6, 1.7, 2.1, 2.6, 2.7_

  - [x] 12.2 `LoginPage.tsx`'e kayıt sayfasına yönlendirme linki ekle
    - "Hesabınız yok mu? Kayıt olun" linki ekle
    - _Gereksinimler: 1.1, 2.1_

- [x] 13. Rol bazlı yönlendirme
  - [x] 13.1 Giriş sonrası rol bazlı yönlendirme uygula
    - `AuthContext.login` başarılı olduktan sonra `user.role === 'teacher'` → `/dashboard`; `user.role === 'student'` → `/student` (veya erişilen dersler listesi)
    - `LoginPage.tsx` ve `RegisterPage.tsx`'te navigate mantığını rol bazlı yap
    - _Gereksinimler: 3.3, 3.4_

- [x] 14. Son checkpoint — Tüm testler geçmeli
  - Tüm backend ve frontend testleri geçmeli, sorunlar varsa kullanıcıya danış.

## Notlar

- `*` ile işaretli görevler isteğe bağlıdır, MVP için atlanabilir
- Her görev ilgili gereksinim numaralarına referans verir
- Property-based testler `fast-check` kütüphanesi ile yazılır (zaten TypeScript projesi)
- Transaction güvencesi: kullanıcı oluşturma + klasör oluşturma atomik olmalı, hata durumunda rollback
- Mevcut `teachers` tablosu ve `req.teacherId` geriye dönük uyumluluk için korunur
