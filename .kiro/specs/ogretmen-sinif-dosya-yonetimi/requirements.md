# Gereksinimler Dökümanı

## Giriş

Bu sistem, öğretmenlerin her sınıf için ayrı klasörler oluşturabildiği, performans ve proje ödevlerini yükleyebildiği, yönetimleri yapabildiği web tabanlı bir dosya yönetim platformudur. Öğretmenler kod dosyalarını doğrudan tarayıcıda sözdizimi vurgulaması (syntax highlighting) ile görüntüleyebilir, video dosyalarını dahili oynatıcıyla izleyebilir ve TXT dosyaları oluşturup düzenleyebilir.

## Sözlük

- **Sistem**: Öğretmen Sınıf Dosya Yönetim Platformu (web uygulaması)
- **Öğretmen**: Sisteme giriş yapmış yetkili kullanıcı
- **Sınıf**: Öğretmenin oluşturduğu, dosyaları gruplayacağı mantıksal birim (örn. "10-A Matematik")
- **Klasör**: Bir sınıfa ait dosyaları içeren dizin yapısı
- **Dosya**: Sisteme yüklenen veya oluşturulan belge (kod, video, metin, PDF, görsel vb.)
- **Kod_Görüntüleyici**: Kod dosyalarını sözdizimi vurgulamasıyla tarayıcıda gösteren bileşen
- **Video_Oynatici**: Video dosyalarını dahili olarak oynatan medya bileşeni
- **Metin_Editoru**: TXT dosyalarını oluşturmak ve düzenlemek için kullanılan metin editörü bileşeni
- **Odev_Kategorisi**: "Performans Ödevi" veya "Proje Ödevi" sınıflandırması

---

## Gereksinimler

### Gereksinim 1: Sınıf Yönetimi

**Kullanıcı Hikayesi:** Öğretmen olarak, her sınıfım için ayrı bir klasör alanı oluşturabilmek istiyorum; böylece dosyalarımı sınıf bazında düzenli tutabilirim.

#### Kabul Kriterleri

1. THE Sistem SHALL öğretmenin giriş yaptıktan sonra kendi sınıf listesini görüntülemesine olanak tanımalıdır.
2. WHEN öğretmen yeni sınıf oluşturma formunu doldurup onayladığında, THE Sistem SHALL sınıf adı ve branş bilgisiyle yeni bir sınıf kaydı ve ona ait boş klasör yapısı oluşturmalıdır.
3. WHEN öğretmen mevcut bir sınıfın adını düzenlediğinde, THE Sistem SHALL sınıf adını ve ilişkili klasör görüntüsünü güncellenmiş adla yansıtmalıdır.
4. WHEN öğretmen bir sınıfı silmek istediğinde, THE Sistem SHALL silme işleminden önce öğretmenden onay almalı ve onay sonrasında sınıfı ile tüm ilişkili dosyaları kalıcı olarak silmelidir.
5. IF aynı öğretmen tarafından aynı adda iki sınıf oluşturulmaya çalışılırsa, THEN THE Sistem SHALL "Bu isimde bir sınıf zaten mevcut" hata mesajı göstermeli ve oluşturmayı reddetmelidir.

---

### Gereksinim 2: Dosya Yükleme

**Kullanıcı Hikayesi:** Öğretmen olarak, seçili sınıf klasörüne performans veya proje ödevi dosyaları yükleyebilmek istiyorum; böylece ödevleri dijital ortamda saklayabilirim.

#### Kabul Kriterleri

1. WHEN öğretmen bir sınıf klasörüne dosya yüklediğinde, THE Sistem SHALL dosyayı kabul edip kalıcı depolamaya kaydetmelidir.
2. THE Sistem SHALL yüklenen her dosya için ödev kategorisi (Performans Ödevi / Proje Ödevi) seçimini zorunlu tutmalıdır.
3. THE Sistem SHALL desteklenen dosya türleri olarak en az şunları kabul etmelidir: `.txt`, `.pdf`, `.jpg`, `.jpeg`, `.png`, `.mp4`, `.avi`, `.mov`, `.js`, `.ts`, `.py`, `.java`, `.c`, `.cpp`, `.cs`, `.html`, `.css`, `.json`, `.xml`.
4. IF yüklenen dosyanın boyutu 500 MB sınırını aşarsa, THEN THE Sistem SHALL "Dosya boyutu 500 MB sınırını aşıyor" hata mesajını göstermeli ve yüklemeyi reddetmelidir.
5. IF desteklenmeyen bir dosya uzantısıyla yükleme yapılmaya çalışılırsa, THEN THE Sistem SHALL desteklenmeyen format hata mesajı göstermeli ve yüklemeyi reddetmelidir.
6. WHILE dosya yükleniyorken, THE Sistem SHALL yükleme ilerleme durumunu (yüzde olarak) öğretmene göstermelidir.

---

### Gereksinim 3: Dosya Silme

**Kullanıcı Hikayesi:** Öğretmen olarak, yüklediğim dosyaları silebilmek istiyorum; böylece güncel olmayan içerikleri temizleyebilirim.

#### Kabul Kriterleri

1. WHEN öğretmen bir dosyayı silmek istediğinde, THE Sistem SHALL silme işleminden önce öğretmenden onay almalıdır.
2. WHEN öğretmen silme onayı verdiğinde, THE Sistem SHALL dosyayı kalıcı olarak silmeli ve dosya listesini güncellemelidir.
3. IF bir dosya silinirken depolama katmanından hata alınırsa, THEN THE Sistem SHALL "Dosya silinirken bir hata oluştu" mesajını göstermeli ve dosyayı listede bırakmalıdır.

---

### Gereksinim 4: Dosya Düzenleme (Meta Veri)

**Kullanıcı Hikayesi:** Öğretmen olarak, yüklediğim dosyaların adını veya kategori bilgisini düzenleyebilmek istiyorum; böylece yanlış girişleri düzeltebilirim.

#### Kabul Kriterleri

1. WHEN öğretmen bir dosyanın adını düzenlediğinde, THE Sistem SHALL yeni adı kaydedip dosya listesinde güncellenmiş adı göstermelidir.
2. WHEN öğretmen bir dosyanın ödev kategorisini değiştirdiğinde, THE Sistem SHALL yeni kategoriyi kaydedip dosya görüntüsünü güncellenmiş kategoriyle yansıtmalıdır.
3. IF dosya adı boş bırakılırsa, THEN THE Sistem SHALL "Dosya adı boş olamaz" hata mesajını göstermeli ve değişikliği kaydetmemelidir.

---

### Gereksinim 5: Kod Dosyalarını Görüntüleme

**Kullanıcı Hikayesi:** Öğretmen olarak, kod dosyalarını indirmeden doğrudan tarayıcıda sözdizimi vurgulamasıyla görüntüleyebilmek istiyorum; böylece içeriği hızlıca inceleyebilirim.

#### Kabul Kriterleri

1. WHEN öğretmen bir kod dosyasına (.js, .ts, .py, .java, .c, .cpp, .cs, .html, .css, .json, .xml) tıkladığında, THE Kod_Görüntüleyici SHALL dosya içeriğini sözdizimi vurgulamasıyla tarayıcıda göstermelidir.
2. THE Kod_Görüntüleyici SHALL satır numaralarını görüntülemelidir.
3. THE Kod_Görüntüleyici SHALL dosya uzantısına göre programlama dilini otomatik olarak tespit etmelidir.
4. IF görüntülenmeye çalışılan kod dosyası 1 MB boyutunu aşıyorsa, THEN THE Kod_Görüntüleyici SHALL "Dosya önizleme için çok büyük, lütfen indirin" uyarısını göstermelidir.

---

### Gereksinim 6: Video Dosyalarını Oynatma

**Kullanıcı Hikayesi:** Öğretmen olarak, yüklediğim video dosyalarını dahili bir oynatıcıyla oynatabilmek istiyorum; böylece dışarıdan bir uygulama açmadan izleyebilirim.

#### Kabul Kriterleri

1. WHEN öğretmen bir video dosyasına (.mp4, .avi, .mov) tıkladığında, THE Video_Oynatici SHALL videoyu dahili oynatıcıda oynatmalıdır.
2. THE Video_Oynatici SHALL oynat, duraklat, ileri/geri sarma ve ses seviyesi kontrolü işlevlerini sağlamalıdır.
3. THE Video_Oynatici SHALL tam ekran modunu desteklemelidir.
4. IF tarayıcı ilgili video formatını desteklemiyorsa, THEN THE Video_Oynatici SHALL "Bu video formatı tarayıcınızda desteklenmiyor, lütfen dosyayı indirin" mesajını göstermelidir.

---

### Gereksinim 7: TXT Dosyası Oluşturma ve Düzenleme

**Kullanıcı Hikayesi:** Öğretmen olarak, sınıf klasöründe yeni bir TXT dosyası oluşturup içerik yazabilmek ve mevcut TXT dosyalarını düzenleyebilmek istiyorum; böylece notlarımı veya açıklamalarımı dijital ortamda tutabilirim.

#### Kabul Kriterleri

1. WHEN öğretmen "Yeni TXT Dosyası Oluştur" seçeneğini kullandığında, THE Sistem SHALL bir ad alanı ve boş metin editörü içeren oluşturma arayüzünü açmalıdır.
2. WHEN öğretmen TXT dosyasını kaydettiğinde, THE Sistem SHALL dosyayı ilgili sınıf klasörüne .txt uzantısıyla kaydetmelidir.
3. WHEN öğretmen mevcut bir TXT dosyasını düzenlemek istediğinde, THE Metin_Editoru SHALL dosyanın mevcut içeriğini düzenlenebilir formda göstermelidir.
4. WHEN öğretmen TXT dosyasındaki değişiklikleri kaydettiğinde, THE Sistem SHALL güncellenmiş içeriği kalıcı olarak depolamalıdır.
5. IF TXT dosyası kaydedilirken dosya adı boş bırakılırsa, THEN THE Sistem SHALL "Dosya adı boş olamaz" hata mesajını göstermeli ve kaydetmeyi reddetmelidir.

---

### Gereksinim 8: Kimlik Doğrulama ve Yetkilendirme

**Kullanıcı Hikayesi:** Öğretmen olarak, sisteme güvenli giriş yapabilmek ve yalnızca kendi sınıf verilerime erişebilmek istiyorum; böylece diğer öğretmenlerin verilerine erişilmesinin önüne geçilmiş olur.

#### Kabul Kriterleri

1. THE Sistem SHALL öğretmenin sisteme erişmeden önce kimlik doğrulaması yapmasını zorunlu tutmalıdır.
2. WHEN kimlik doğrulama başarıyla tamamlandığında, THE Sistem SHALL öğretmeni yalnızca kendi sınıf ve dosyalarına erişebileceği panele yönlendirmelidir.
3. IF öğretmen geçersiz kimlik bilgileriyle giriş yapmaya çalışırsa, THEN THE Sistem SHALL "Kullanıcı adı veya şifre hatalı" mesajını göstermeli ve erişimi reddetmelidir.
4. WHILE oturum süresi dolmuşken, THE Sistem SHALL tüm korumalı kaynak isteklerini giriş sayfasına yönlendirmelidir.
5. THE Sistem SHALL her öğretmenin yalnızca kendi oluşturduğu sınıf ve dosyalara erişebildiğini sunucu tarafında doğrulamalıdır.

---

### Gereksinim 9: Dosya Listeleme ve Arama

**Kullanıcı Hikayesi:** Öğretmen olarak, bir sınıf klasöründeki dosyaları listeleyebilmek ve arama yapabilmek istiyorum; böylece aradığım dosyaya hızlıca ulaşabilirim.

#### Kabul Kriterleri

1. WHEN öğretmen bir sınıf klasörünü açtığında, THE Sistem SHALL ilgili klasördeki tüm dosyaları ad, kategori, tür ve yükleme tarihi bilgileriyle listelemeli'dir.
2. WHEN öğretmen arama kutusuna metin girdiğinde, THE Sistem SHALL dosya listesini girilen metinle eşleşen dosya adlarına göre filtrelemelidir.
3. THE Sistem SHALL dosyaları ada, kategoriye ve yükleme tarihine göre sıralama imkânı sunmalıdır.
