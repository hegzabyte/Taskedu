# Tasks

## Task List

- [x] 1. Backend: `filePreview.service.ts` — Öğrenci içerik erişimi
  - [x] 1.1 `getFileContent` fonksiyonuna `userId` ve `userRole` parametreleri ekle
  - [x] 1.2 `row.teacher_id !== teacherId` karşılaştırmasını kaldır; `authorizeFile` middleware'ine delege et (servis yalnızca uzantı + boyut kontrolü yapar)
  - [x] 1.3 `file.routes.ts` içindeki `/content` route handler'ını `req.userId` ve `req.userRole` ile güncelle

- [x] 2. Backend: `authorizeFile.ts` — Öğrenci DELETE koruması
  - [x] 2.1 `authorizeFile` middleware içine `req.method === 'DELETE' && userRole === 'student'` kontrolü ekle; 403 / `FORBIDDEN` döndür
  - [x] 2.2 `backend/src/middleware/authorizeFile.pbt.test.ts` oluştur; Property 6'yı fast-check ile test et

- [x] 3. Backend: `fileAccess.service.ts` — Property testleri
  - [x] 3.1 `backend/src/services/fileAccess.service.pbt.test.ts` oluştur; Property 1, 2, 3'ü fast-check ile test et

- [x] 4. Frontend: `lib/filePreview.ts` — `'office'` tipi eklenmesi
  - [x] 4.1 `FilePreviewType` union tipine `'office'` değeri ekle
  - [x] 4.2 `OFFICE_EXTENSIONS` sabitini tanımla: `.docx`, `.doc`, `.xls`, `.xlsx`, `.ppt`, `.pptx`
  - [x] 4.3 `getFilePreviewType` fonksiyonuna `OFFICE_EXTENSIONS` kontrolünü ekle (image/video/audio kontrollerinden sonra, pdf'den önce)
  - [x] 4.4 `frontend/src/lib/filePreview.pbt.test.ts` oluştur; Property 4'ü fast-check ile test et

- [x] 5. Frontend: `FileList.tsx` — Görüntüle butonu ve ikon
  - [x] 5.1 `getActionLabel` mantığını tersine çevir: `'download'` dışı tipler için `'Görüntüle'` döndür, `'download'` tipi için `'İndir'` döndür
  - [x] 5.2 `getFileIcon(ext: string): string` yardımcı fonksiyonunu ekle; uzantıya göre emoji döndür
  - [x] 5.3 Dosya adı sütununa ikon ekle (`{getFileIcon(file.fileExtension)} {file.displayName}`)
  - [x] 5.4 Hover efekti için satır `onMouseEnter`/`onMouseLeave` event handler'larının doğru çalıştığını doğrula (zaten mevcut; `'office'` tipi için de geçerli olduğunu kontrol et)
  - [x] 5.5 `frontend/src/components/FileList.pbt.test.ts` oluştur; Property 8, 9, 10'u fast-check ile test et

- [x] 6. Frontend: `StudentPage.tsx` — Silme butonu kaldırma ve UX düzenlemeleri
  - [x] 6.1 Dosya listesindeki "Sil" butonunu kaldır (`handleDelete` ve ilgili `<button>` elementini kaldır)
  - [x] 6.2 "Görüntüle" butonunu kaldır (çift tıklama ile açma zaten mevcut; standalone butonu kaldır)
  - [x] 6.3 `handleFileDoubleClick` içine `'office'` case ekle: Google Docs Viewer URL'i ile `window.open` çağır
  - [x] 6.4 Dosya listesini tablo yerine kart tabanlı layout'a dönüştür (yuvarlak köşeler, gölge, padding)
  - [x] 6.5 Boş durum için ikon ve açıklama mesajı ekle
  - [x] 6.6 Dosya satırlarında ad, boyut, kategori badge ve tarih meta verisini göster
  - [x] 6.7 `frontend/src/pages/StudentPage.pbt.test.ts` oluştur; Property 11'i fast-check ile test et
  - [x] 6.8 `frontend/src/pages/StudentPage.test.tsx` güncelle; Property 5 ve 7 için birim testler ekle (delete butonu yok, download double-click, office double-click)

- [x] 7. Frontend: `ClassPage.tsx` — Office önizleme desteği
  - [x] 7.1 `handleView` ve `handleDoubleClick` fonksiyonlarına `'office'` case ekle: `window.open` ile Google Docs Viewer URL'i aç
  - [x] 7.2 `ClassPage.test.tsx` güncelle; office tipi için birim test ekle

- [x] 8. Frontend: `LoginPage.tsx` — Placeholder temizliği
  - [x] 8.1 Kullanıcı adı input `placeholder` değerini `"Kullanıcı adınızı girin"` olarak güncelle (gerçek isim kaldır)
  - [x] 8.2 `useState('')` başlangıç değerinin `""` olduğunu doğrula (zaten mevcut; test ekle)
  - [x] 8.3 `LoginPage.test.tsx` oluştur veya güncelle; başlangıç state ve placeholder için birim testler ekle

- [x] 9. Frontend: `lib/filePreview.ts` — İndir butonu kayıt yeri seçici
  - [x] 9.1 `openFileDownload` fonksiyonunu `showSaveFilePicker` API desteği için güncelle; `suggestedName` olarak `{displayName}{fileExtension}` kullan
  - [x] 9.2 `AbortError` yakalandığında (kullanıcı iptal etti) sessizce çık, indirme başlatma
  - [x] 9.3 `showSaveFilePicker` desteklenmiyorsa veya diğer hata durumlarında mevcut blob+anchor fallback davranışını koru
  - [x] 9.4 `frontend/src/lib/filePreview.test.ts` oluştur; `showSaveFilePicker` var/yok/abort senaryolarını birim test et

- [x] 10. Backend: `authorizeClass.ts` — Ortak öğretmen erişimi
  - [x] 10.1 `authorizeClass` middleware'ine `classes.teacher_id` kontrolüne ek olarak `teacher_class_subjects` tablosu sorgusu ekle; her iki koşuldan biri doğruysa erişim ver
  - [x] 10.2 `backend/src/middleware/authorizeClass.test.ts` güncelle veya oluştur; ortak öğretmen erişim ve red senaryolarını test et

- [x] 11. Backend: `file.service.ts` — Ortak öğretmen dosya yönetimi
  - [x] 11.1 `deleteFile` fonksiyonundaki `classes.teacher_id !== teacherId` yetki kontrolünü `teacher_class_subjects` tablosu sorgusuna çevir; hem sınıf sahibi hem de atanmış öğretmene izin ver
  - [x] 11.2 `updateFileMetadata` fonksiyonundaki aynı yetki kontrolünü aynı şekilde güncelle
  - [x] 11.3 `moveFile` fonksiyonundaki yetki kontrolünü de aynı şekilde güncelle (tutarlılık için)
  - [x] 11.4 `backend/src/services/file.service.test.ts` güncelle veya oluştur; ortak öğretmen silme/güncelleme/taşıma senaryolarını test et
