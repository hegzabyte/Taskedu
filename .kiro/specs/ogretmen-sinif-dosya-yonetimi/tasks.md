# Uygulama Planı: Öğretmen Sınıf Dosya Yönetim Sistemi

## Genel Bakış

React (TypeScript) frontend ve Node.js + Express (TypeScript) backend üzerine kurulu, PostgreSQL veritabanı kullanan üç katmanlı bir mimari adım adım inşa edilecektir. Her görev bir öncekinin üzerine inşa edilir ve tüm bileşenler son adımda birbirine bağlanır.

## Görevler

- [x] 1. Proje iskeleti ve temel yapılandırma
  - Backend: `express`, `pg`, `bcrypt`, `jsonwebtoken`, `multer`, `cors` paketleriyle Node.js + TypeScript projesi oluştur
  - Frontend: `vite` + React + TypeScript projesi oluştur
  - PostgreSQL bağlantı katmanı ve migration dosyaları oluştur (`teachers`, `classes`, `files` tabloları)
  - TypeScript arayüzlerini tanımla: `Teacher`, `Class`, `FileRecord`, `FileCategory`, `FileListQuery`
  - Desteklenen uzantı, boyut sabitleri ve `SUPPORTED_EXTENSIONS`, `CODE_EXTENSIONS`, `VIDEO_EXTENSIONS` set'lerini oluştur
  - `fast-check` ve test framework'ü (Jest + Vitest) kur
  - _Gereksinimler: 1.1, 2.3, 2.4_

- [x] 2. Kimlik doğrulama (Auth) katmanı
  - [x] 2.1 `POST /api/auth/login` endpoint'ini ve `auth.service.ts` servisini yaz
    - bcrypt ile şifre doğrulama, JWT üretme/doğrulama
    - `authenticate` middleware'ini yaz (JWT kontrolü, `req.teacherId` ataması)
    - _Gereksinimler: 8.1, 8.2, 8.3, 8.4_
  - [ ]* 2.2 `auth.service` için birim testleri yaz
    - Başarılı giriş, geçersiz şifre, geçersiz kullanıcı adı, süresi dolmuş token senaryoları
    - _Gereksinimler: 8.3, 8.4_
  - [ ]* 2.3 Özellik 12 için property testi yaz (`auth.property.test.ts`)
    - **Özellik 12: Geçersiz Kimlik Bilgisi Reddi**
    - **Doğrular: Gereksinim 8.3**
  - [ ]* 2.4 Özellik 13 için property testi yaz (`auth.property.test.ts`)
    - **Özellik 13: Yetkisiz Erişim Engeli**
    - **Doğrular: Gereksinim 8.4, 8.5**

- [x] 3. Sınıf yönetimi backend
  - [x] 3.1 Sınıf CRUD servisini ve endpoint'lerini yaz (`class.service.ts`)
    - `GET /api/classes`, `POST /api/classes`, `PUT /api/classes/:id`, `DELETE /api/classes/:id`
    - `authorizeClass` middleware'ini ekle
    - Aynı öğretmende aynı isimde sınıf çakışmasını reddet
    - Sınıf silindiğinde cascade (dosyalar dahil) silme işlemini uygula
    - _Gereksinimler: 1.1, 1.2, 1.3, 1.4, 1.5_
  - [ ]* 3.2 `class.service` için birim testleri yaz (`class.service.test.ts`)
    - CRUD senaryoları, çakışan ad, boş ad, cascade silme
    - _Gereksinimler: 1.2, 1.3, 1.4, 1.5_
  - [ ]* 3.3 Özellikler 1–4 için property testleri yaz (`class.property.test.ts`)
    - **Özellik 1: Sınıf Oluşturma Round-Trip** — Doğrular: Gereksinim 1.2
    - **Özellik 2: Sınıf Adı Güncelleme Round-Trip** — Doğrular: Gereksinim 1.3
    - **Özellik 3: Sınıf Silme Cascade** — Doğrular: Gereksinim 1.4
    - **Özellik 4: Aynı Adda Sınıf Çakışma Reddi** — Doğrular: Gereksinim 1.5

- [ ] 4. Kontrol noktası — Tüm testler geçiyor mu?
  - Tüm testlerin geçtiğinden emin ol, sorular varsa kullanıcıya sor.

- [x] 5. Dosya yönetimi backend
  - [x] 5.1 Dosya yükleme, silme ve meta veri güncelleme servisini yaz (`file.service.ts`)
    - `POST /api/classes/:classId/files` — multer ile dosya kabul et, uzantı/boyut doğrulaması yap, DB'ye kaydet
    - `DELETE /api/files/:fileId` — depolama + DB atomik silme, hata durumunda DB kaydını koru
    - `PUT /api/files/:fileId` — ad ve kategori güncelleme, boş ad reddi
    - `authorizeFile` middleware'ini ekle
    - _Gereksinimler: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3_
  - [ ]* 5.2 `file.service` için birim testleri yaz (`file.service.test.ts`)
    - Yükleme, silme, meta veri güncelleme, uzantı/boyut edge-case'leri (tam 500 MB, 500 MB+1 byte, kategori eksik)
    - _Gereksinimler: 2.2, 2.4, 2.5, 3.3, 4.3_
  - [ ]* 5.3 Özellikler 5–9 için property testleri yaz (`file.property.test.ts`, `validation.property.test.ts`)
    - **Özellik 5: Desteklenen Uzantıyla Dosya Yükleme Round-Trip** — Doğrular: Gereksinim 2.1, 2.3
    - **Özellik 6: Desteklenmeyen Uzantı Reddi** — Doğrular: Gereksinim 2.5
    - **Özellik 7: Dosya Silme Round-Trip** — Doğrular: Gereksinim 3.2
    - **Özellik 8: Dosya Meta Veri Güncelleme Round-Trip** — Doğrular: Gereksinim 4.1, 4.2
    - **Özellik 9: Boş Ad Reddi** — Doğrular: Gereksinim 4.3, 7.5

- [x] 6. Dosya listeleme ve arama backend
  - [x] 6.1 `GET /api/classes/:classId/files` endpoint'ini yaz (`search.service.ts`)
    - `FileListQuery` parametrelerine göre arama (ada göre) ve sıralama (ad, kategori, yükleme tarihi) uygula
    - _Gereksinimler: 9.1, 9.2, 9.3_
  - [ ]* 6.2 `search.service` için birim testleri yaz (`search.service.test.ts`)
    - Arama filtresi, sıralama yönleri, boş sonuç senaryoları
    - _Gereksinimler: 9.2, 9.3_
  - [ ]* 6.3 Özellikler 14–15 için property testleri yaz (`search.property.test.ts`)
    - **Özellik 14: Arama Filtresi Tutarlılığı** — Doğrular: Gereksinim 9.2
    - **Özellik 15: Sıralama Kararlılığı** — Doğrular: Gereksinim 9.3

- [x] 7. Kod ve metin önizleme backend
  - [x] 7.1 `GET /api/files/:fileId/content` ve `PUT /api/files/:fileId/content` endpoint'lerini yaz
    - Kod dosyaları için 1 MB boyut sınırı kontrolü, `filePreview.service.ts`
    - TXT oluşturma/güncelleme, `textEditor.service.ts`
    - _Gereksinimler: 5.1, 5.2, 5.3, 5.4, 7.2, 7.3, 7.4, 7.5_
  - [ ]* 7.2 `filePreview.service` ve `textEditor.service` için birim testleri yaz
    - Boyut sınırı edge-case'leri (tam 1 MB, 1 MB+1 byte), içerik okuma/yazma
    - _Gereksinimler: 5.4, 7.2, 7.4_
  - [ ]* 7.3 Özellik 11 için property testi yaz (`textEditor.property.test.ts`)
    - **Özellik 11: TXT İçerik Round-Trip**
    - **Doğrular: Gereksinim 7.2, 7.3, 7.4**

- [ ] 8. Kontrol noktası — Tüm backend testleri geçiyor mu?
  - Tüm testlerin geçtiğinden emin ol, sorular varsa kullanıcıya sor.

- [x] 9. Frontend — Kimlik doğrulama ve yönlendirme
  - [x] 9.1 `LoginPage` bileşenini ve `useAuth` hook'unu yaz
    - JWT'yi `localStorage`'a kaydet, korumalı route'lar için yönlendirme ekle
    - _Gereksinimler: 8.1, 8.2, 8.3_
  - [ ]* 9.2 `LoginPage` için birim testleri yaz
    - Başarılı giriş yönlendirmesi, hata mesajı gösterimi
    - _Gereksinimler: 8.3_

- [x] 10. Frontend — Sınıf yönetimi arayüzü
  - [x] 10.1 `DashboardPage` ve `ClassCard` bileşenlerini, `useClasses` hook'unu yaz
    - Sınıf listeleme, oluşturma formu, ad düzenleme, silme onay modalı (`ConfirmDialog`)
    - _Gereksinimler: 1.1, 1.2, 1.3, 1.4, 1.5_
  - [ ]* 10.2 `ConfirmDialog` için birim testleri yaz
    - Onay/iptal akışı
    - _Gereksinimler: 1.4, 3.1_

- [x] 11. Frontend — Dosya listesi ve yükleme arayüzü
  - [ ] 11.1 `ClassPage`, `FileList` ve `FileUploadModal` bileşenlerini, `useFiles` hook'unu yaz
    - Dosya listeleme (ad, kategori, tür, tarih), arama kutusu, sıralama kontrolleri
    - Drag & drop yükleme, ilerleme çubuğu, kategori seçimi zorunluluğu
    - `FileEditModal` ile ad/kategori düzenleme
    - _Gereksinimler: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 4.1, 4.2, 4.3, 9.1, 9.2, 9.3_
  - [ ]* 11.2 `FileList` için birim testleri yaz (`FileList.test.tsx`)
    - Arama filtreleme, sıralama, dosya listesi render
    - _Gereksinimler: 9.2, 9.3_

- [ ] 12. Frontend — Kod görüntüleyici
  - [ ] 12.1 `CodeViewer` bileşenini yaz
    - Monaco Editor veya Prism.js ile sözdizimi vurgulama, satır numaraları, dil otomatik tespiti
    - 1 MB aşıldığında uyarı göster
    - _Gereksinimler: 5.1, 5.2, 5.3, 5.4_
  - [ ]* 12.2 `CodeViewer` için birim testleri yaz (`CodeViewer.test.tsx`)
    - Dil tespiti, satır numaraları, boyut uyarısı
    - _Gereksinimler: 5.1, 5.2, 5.3, 5.4_
  - [ ]* 12.3 Özellik 10 için property testi yaz (`codeViewer.property.test.ts`)
    - **Özellik 10: Kod Görüntüleyici Render Özellikleri**
    - **Doğrular: Gereksinim 5.1, 5.2, 5.3**

- [x] 13. Frontend — Video oynatıcı ve metin editörü
  - [x] 13.1 `VideoPlayer` bileşenini yaz
    - HTML5 `<video>` sarmalayıcı, oynat/duraklat/ileri-geri sarma/ses/tam ekran kontrolü
    - Desteklenmeyen format uyarısı
    - _Gereksinimler: 6.1, 6.2, 6.3, 6.4_
  - [x] 13.2 `TextEditor` bileşenini yaz
    - Yeni TXT oluşturma arayüzü (ad alanı + boş editör) ve mevcut TXT düzenleme
    - Kaydetme butonu, boş ad doğrulaması
    - _Gereksinimler: 7.1, 7.2, 7.3, 7.4, 7.5_
  - [ ]* 13.3 `TextEditor` için birim testleri yaz (`TextEditor.test.tsx`)
    - İçerik yükleme, kaydetme, boş ad reddi
    - _Gereksinimler: 7.3, 7.4, 7.5_

- [x] 14. Bileşenleri birbirine bağlama (wiring)
  - [x] 14.1 Frontend route'larını ve API çağrılarını tamamla
    - `useAuth`, `useClasses`, `useFiles` hook'larını backend endpoint'leriyle bağla
    - Token yenileme/sona erme durumunda giriş sayfasına yönlendirme
    - _Gereksinimler: 8.4, 8.5_
  - [x] 14.2 Hata yönetimi katmanını entegre et
    - Tüm API hataları `{ error: string, code: string }` formatında işle
    - Kullanıcıya dönük hata mesajlarını ilgili bileşenlerde göster
    - _Gereksinimler: 2.4, 2.5, 3.3, 4.3, 7.5, 8.3_
  - [ ]* 14.3 Entegrasyon testleri yaz
    - Tam dosya yükleme → listeleme → silme akışı
    - Sınıf oluşturma → dosya yükleme → sınıf silme cascade akışı
    - _Gereksinimler: 1.4, 2.1, 3.2_

- [x] 15. Son kontrol noktası — Tüm testler geçiyor mu?
  - Tüm testlerin geçtiğinden emin ol, sorular varsa kullanıcıya sor.

## Notlar

- `*` işaretli görevler isteğe bağlıdır; daha hızlı MVP için atlanabilir
- Her görev, izlenebilirlik için ilgili gereksinimlere atıfta bulunur
- Property testleri `fast-check` ile yazılır, her test en az 100 iterasyon çalıştırır
- Atomik işlem kuralı: DB kaydı ile dosya sistemi işlemi birlikte başarılı ya da birlikte başarısız olmalıdır
