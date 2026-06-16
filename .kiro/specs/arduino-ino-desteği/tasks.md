# Implementation Plan: Arduino .ino Dosya Desteği

## Genel Bakış

Bu plan, mevcut öğretmen dosya yönetim sistemine Arduino .ino uzantılı dosyaların yükleme, görüntüleme ve düzenleme desteğinin eklenmesini içerir. Mevcut metin dosyası altyapısı kullanılarak minimal değişikliklerle entegrasyon sağlanacaktır.

**Dil:** TypeScript (Backend), TypeScript/React (Frontend)

**Yaklaşım:** .ino dosyaları, mevcut kod dosyası kategorisinde işlenecek ve metin editörü servisleri ile uyumlu çalışacak şekilde entegre edilecektir.

## Görevler

- [x] 1. Backend constants modülünü güncelle
  - `backend/src/constants/index.ts` dosyasına `.ino` uzantısını ekle
  - `SUPPORTED_EXTENSIONS` setine `.ino` ekle
  - `CODE_EXTENSIONS` setine `.ino` ekle
  - _Gereksinimler: 1.1, 2.1_

- [ ]* 1.1 Backend constants için unit test yaz
  - `.ino` uzantısının SUPPORTED_EXTENSIONS'da olduğunu doğrula
  - `.ino` uzantısının CODE_EXTENSIONS'da olduğunu doğrula
  - _Gereksinimler: 1.1, 2.1_

- [x] 2. Backend filePreview.service.ts'i güncelle
  - [x] 2.1 MIME türü belirleme mantığı ekle
    - `.ino` dosyaları için `text/x-arduino` MIME türü döndür
    - getMimeType yardımcı fonksiyonu oluştur veya mevcut mantığı genişlet
    - _Gereksinimler: 4.4_
  
  - [x] 2.2 filePreview service için property test yaz
    - **Property 5: UTF-8 Kodlama Round Trip**
    - **Validates: Gereksinimler 2.5, 4.2**
    - fast-check ile rastgele UTF-8 içerik üret, diske yaz, oku, karşılaştır
  
  - [ ]* 2.3 Büyük dosya reddi için unit test yaz
    - **Property 4: Büyük Dosya Önizleme Reddi**
    - **Validates: Gereksinim 2.4**
    - 1 MB'dan büyük .ino dosyası için PREVIEW_TOO_LARGE hatası döndüğünü doğrula
  
  - [ ]* 2.4 Metin dosyası işleme için unit test yaz
    - **Property 8: Metin Dosyası İşleme**
    - **Validates: Gereksinimler 2.2, 4.1, 4.3**
    - .ino dosyasının string content döndürdüğünü doğrula

- [x] 3. Backend textEditor.service.ts'i güncelle
  - [x] 3.1 Düzenlenebilir uzantılar kontrolünü genişlet
    - `.txt` kontrolünü `.txt` ve `.ino` içerecek şekilde değiştir
    - `editableExtensions` seti oluştur: `new Set(['.txt', '.ino'])`
    - updateFileContent fonksiyonundaki kontrol mantığını güncelle
    - _Gereksinimler: 3.1, 3.2_
  
  - [ ]* 3.2 textEditor service için property test yaz
    - **Property 6: .ino İçerik Güncelleme Round Trip**
    - **Validates: Gereksinimler 3.1, 3.2, 3.4**
    - fast-check ile rastgele başlangıç ve güncelleme içeriği üret
    - Dosya oluştur, güncelle, oku, içeriğin eşleştiğini doğrula
  
  - [ ]* 3.3 Metadata güncelleme için property test yaz
    - **Property 7: Metadata Güncelleme**
    - **Validates: Gereksinim 3.3**
    - İçerik güncellendiğinde size_bytes ve updated_at'ın doğru güncellendiğini doğrula

- [x] 4. Backend file upload mantığını doğrula
  - [x] 4.1 Multer config'in constants'ı kullandığını kontrol et
    - `backend/src/config/multer.config.ts` dosyasını incele
    - SUPPORTED_EXTENSIONS'ı kullanıyorsa değişiklik gerekmez
    - _Gereksinimler: 1.1_
  
  - [ ]* 4.2 Dosya yükleme için property test yaz
    - **Property 1: .ino Dosya Yükleme ve Kaydetme**
    - **Validates: Gereksinimler 1.2, 1.4, 5.3**
    - fast-check ile rastgele içerik ve kategori üret
    - .ino dosyası yükle, metadata'nın doğru olduğunu ve diskte bulunduğunu doğrula
  
  - [ ]* 4.3 Desteklenmeyen uzantı reddi için unit test yaz
    - **Property 2: Desteklenmeyen Uzantı Reddi**
    - **Validates: Gereksinim 1.3**
    - `.exe`, `.bin` gibi desteklenmeyen uzantılarla yükleme yapıldığında hata döndüğünü doğrula

- [x] 5. Checkpoint - Backend testlerini çalıştır
  - Tüm backend testlerin geçtiğinden emin ol
  - Varsa sorunları düzelt, kullanıcıya bilgi ver

- [x] 6. Frontend constants modülünü güncelle
  - `frontend/src/constants/index.ts` dosyasına `.ino` uzantısını ekle
  - `SUPPORTED_EXTENSIONS` setine `.ino` ekle
  - `CODE_EXTENSIONS` setine `.ino` ekle
  - _Gereksinimler: 1.1, 2.1_

- [ ]* 6.1 Frontend constants için unit test yaz
  - `.ino` uzantısının SUPPORTED_EXTENSIONS'da olduğunu doğrula
  - `.ino` uzantısının CODE_EXTENSIONS'da olduğunu doğrula
  - _Gereksinimler: 1.1, 2.1_

- [x] 7. Frontend CodeViewer.tsx'i güncelle
  - [x] 7.1 detectLanguage fonksiyonuna Arduino etiketi ekle
    - `detectLanguage` fonksiyonuna `.ino: 'Arduino'` mapping'i ekle
    - _Gereksinimler: 2.3_
  
  - [ ]* 7.2 Arduino dil etiketi için unit test yaz
    - **Property 3: Arduino Dil Etiketi**
    - **Validates: Gereksinim 2.3**
    - .ino dosyası için "Arduino" etiketinin gösterildiğini doğrula

- [x] 8. Frontend TextEditor.tsx'i güncelle (isteğe bağlı)
  - [x] 8.1 TextEditorCreate'e extension prop ekle (opsiyonel iyileştirme)
    - `extension?: string` prop ekle (varsayılan '.txt')
    - Dosya adı gösteriminde bu extension'ı kullan
    - _Gereksinimler: 5.2_
  
  - [ ]* 8.2 Otomatik uzantı ekleme için property test yaz
    - **Property 10: Otomatik Uzantı Ekleme**
    - **Validates: Gereksinim 5.2**
    - fast-check ile uzantısız dosya adları üret
    - .ino'nun otomatik eklendiğini doğrula
  
  - [ ]* 8.3 Boş dosya adı reddi için property test yaz
    - **Property 12: Boş Dosya Adı Reddi**
    - **Validates: Gereksinim 5.5**
    - fast-check ile whitespace-only stringler üret
    - Validation error döndüğünü doğrula

- [x] 9. Frontend'de .ino dosyası oluşturma akışını entegre et
  - [x] 9.1 ClassPage.tsx'e "Yeni .ino Dosyası" butonu ekle (isteğe bağlı)
    - Buton tıklandığında TextEditorCreate açılsın
    - extension prop'u '.ino' olarak geç
    - onCreated callback'inde dosya adına .ino eklendiğinden emin ol
    - _Gereksinimler: 5.1, 5.2, 5.4_
  
  - Alternatif: Mevcut "Yeni Dosya" butonu kullanılabilir, kullanıcı manuel olarak .ino uzantısı ekler

- [x] 10. Checkpoint - Frontend testlerini çalıştır
  - Tüm frontend testlerin geçtiğinden emin ol
  - Varsa sorunları düzelt, kullanıcıya bilgi ver

- [x] 11. Integration test yaz
  - [ ]* 11.1 End-to-end .ino workflow testi
    - .ino dosyası yükle → görüntüle → düzenle → kaydet akışını test et
    - Tüm adımlarda içerik bütünlüğünü doğrula
    - _Gereksinimler: 1.2, 2.2, 3.1, 3.2_

- [x] 12. Final checkpoint - Tüm testleri çalıştır ve manuel doğrulama yap
  - Backend ve frontend testlerinin tümünün geçtiğinden emin ol
  - Manuel olarak bir .ino dosyası yükle, görüntüle, düzenle
  - Kullanıcıya varsa sorular sor, aksi halde tamamlandığını bildir

## Notlar

- `*` ile işaretli görevler opsiyoneldir ve hızlı MVP için atlanabilir
- Her property test minimum 100 iterasyon ile çalıştırılmalıdır (fast-check numRuns: 100)
- Backend ve frontend constants modülleri senkronize tutulmalıdır
- Mevcut metin editörü altyapısı .ino dosyaları için yeterlidir, yeni bileşen gerekmez
- MIME türü `text/x-arduino` olarak ayarlanmalıdır
