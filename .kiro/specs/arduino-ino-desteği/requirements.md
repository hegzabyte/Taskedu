# Gereksinimler Dökümanı

## Giriş

Bu döküman, mevcut öğretmen dosya yönetim sistemine Arduino .ino uzantılı dosyaların yükleme, görüntüleme ve düzenleme desteğinin eklenmesini tanımlar. Sistem halihazırda multer tabanlı dosya yükleme, kod görüntüleyici (CodeViewer), metin editörü (TextEditor) ve dosya önizleme (filePreview.service.ts) bileşenlerine sahiptir.

## Sözlük

- **File_Management_System**: Öğretmenlerin sınıf dosyalarını yükleyip yönettiği web tabanlı sistem
- **Arduino_File**: .ino uzantılı Arduino kaynak kod dosyası
- **Code_Viewer**: Frontend'de kod içeriğini satır numaraları ile gösteren bileşen
- **Text_Editor**: Frontend'de .txt dosyalarını düzenleyen bileşen
- **File_Preview_Service**: Backend'de dosya içeriğini distten okuyup döndüren servis
- **Text_Editor_Service**: Backend'de .txt dosyalarının içeriğini güncelleyen servis
- **Multer_Config**: Dosya yükleme için kabul edilen uzantı ve boyut sınırlarını tanımlayan yapılandırma
- **Constants_Module**: Backend ve frontend'de desteklenen dosya uzantıları ve boyut limitlerini tutan sabitler modülü

## Gereksinimler

### Gereksinim 1: .ino Dosyalarını Yükleme

**Kullanıcı Hikayesi:** Öğretmen olarak, Arduino .ino dosyalarını sistemime yükleyebilmem gerekiyor, böylece öğrencilerle Arduino projeleri paylaşabilirim.

#### Kabul Kriterleri

1. THE Multer_Config SHALL .ino uzantısını kabul edilebilir uzantılar listesine ekler
2. WHEN bir öğretmen .ino uzantılı dosya yüklediğinde, THE File_Management_System SHALL dosyayı sisteme kaydeder
3. WHEN bir öğretmen .ino dışında desteklenmeyen uzantı yüklemeye çalıştığında, THE File_Management_System SHALL hata mesajı döndürür
4. THE File_Management_System SHALL yüklenmiş .ino dosyalarını diğer dosya kategorileri (performans, proje) altında destekler

### Gereksinim 2: .ino Dosyalarını Kod Görüntüleyicide Gösterme

**Kullanıcı Hikayesi:** Öğretmen olarak, yüklediğim .ino dosyalarını kod görüntüleyicide açabilmem gerekiyor, böylece içeriğini satır numaraları ile birlikte inceleyebilirim.

#### Kabul Kriterleri

1. THE Constants_Module SHALL .ino uzantısını kod uzantıları setine ekler
2. WHEN bir öğretmen .ino dosyasına tıkladığında, THE Code_Viewer SHALL dosya içeriğini syntax highlighting olmaksızın gösterir
3. THE Code_Viewer SHALL .ino dosyası için dil etiketini "Arduino" olarak gösterir
4. IF .ino dosyası 1 MB boyutunu aşıyorsa, THEN THE File_Preview_Service SHALL uyarı mesajı döndürür
5. THE File_Preview_Service SHALL .ino dosyalarını UTF-8 kodlamasıyla okur

### Gereksinim 3: .ino Dosyalarını Metin Editöründe Düzenleme

**Kullanıcı Hikayesi:** Öğretmen olarak, yüklediğim .ino dosyalarını düzenleyebilmem gerekiyor, böylece küçük hata düzeltmeleri veya açıklamalar ekleyebilirim.

#### Kabul Kriterleri

1. THE Text_Editor_Service SHALL .ino uzantılı dosyaların içeriğini güncelleyebilir
2. WHEN bir öğretmen .ino dosyasını düzenleyip kaydettiğinde, THE Text_Editor_Service SHALL değişiklikleri diske yazar
3. THE Text_Editor_Service SHALL güncellenen .ino dosyasının size_bytes ve updated_at alanlarını günceller
4. WHEN bir öğretmen .ino dosyasını düzenlemeye açtığında, THE Text_Editor SHALL mevcut içeriği yükler
5. THE Text_Editor SHALL düzenleme sırasında içeriği monospace font ile gösterir

### Gereksinim 4: .ino Dosyalarının Metin Tabanlı Doğası

**Kullanıcı Hikayesi:** Sistem olarak, .ino dosyalarının düz metin dosyası olduğunu bilmem gerekiyor, böylece okuma ve yazma işlemlerini doğru şekilde gerçekleştirebilirim.

#### Kabul Kriterleri

1. THE File_Preview_Service SHALL .ino dosyalarını metin dosyası olarak işler
2. THE Text_Editor_Service SHALL .ino dosyalarını UTF-8 kodlamasıyla okur ve yazar
3. THE Code_Viewer SHALL .ino dosyalarını binary değil metin dosyası olarak görüntüler
4. WHEN sistem .ino dosyasını işlediğinde, THE File_Management_System SHALL MIME türünü "text/x-arduino" olarak ayarlar

### Gereksinim 5: Yeni .ino Dosyası Oluşturma

**Kullanıcı Hikayesi:** Öğretmen olarak, sıfırdan yeni .ino dosyası oluşturabilmem gerekiyor, böylece örnek Arduino kodlarını doğrudan sistemde yazabilirim.

#### Kabul Kriterleri

1. WHEN bir öğretmen yeni .ino dosyası oluşturmak istediğinde, THE Text_Editor SHALL dosya adı girişi ve boş editör alanı sağlar
2. THE Text_Editor SHALL .ino uzantısını dosya adına otomatik olarak ekler
3. WHEN öğretmen yeni .ino dosyasını kaydeder, THE File_Management_System SHALL dosyayı diske yazar ve veritabanına kaydeder
4. THE File_Management_System SHALL yeni oluşturulan .ino dosyasının kategori bilgisini (performans veya proje) ister
5. WHEN öğretmen boş dosya adı ile kaydetmeye çalışırsa, THE Text_Editor SHALL hata mesajı gösterir
