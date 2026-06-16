# Gereksinimler Belgesi

## Giriş

Bu özellik, mevcut tek öğretmenli sistemi çok kullanıcılı bir platforma dönüştürür. Öğretmenler ve öğrenciler kayıt olabilir, rol tabanlı erişim kontrolüyle her kullanıcı yalnızca kendine ait klasör ve dosyalara erişebilir. Öğretmenler ders klasörlerini yönetir; öğrenciler sınıf/şube seçip kaydolur ve kendi klasörlerine dosya yükler.

## Sözlük

- **Sistem**: Mevcut Node.js + TypeScript + React tabanlı dosya yönetim uygulaması.
- **Öğretmen**: Sisteme kayıt olmuş, belirli ders(ler) yöneten kullanıcı. Ders klasörlerini yönetir ve sınıflara erişim izni verir.
- **Öğrenci**: Sisteme kayıt olmuş, bir sınıf/şubeye ait kullanıcı. Yalnızca kendi klasörüne erişir.
- **Ders**: Bir öğretmenin sahip olduğu ve yönettiği üst düzey klasör (örn. "Matematik", "Atölye").
- **Ders_Klasörü**: Sistemde bir dersi temsil eden, öğretmene ait kök klasör.
- **Sınıf_Klasörü**: Ders_Klasörü altında her sınıf/şube için oluşturulan alt klasör.
- **Öğrenci_Klasörü**: Sınıf_Klasörü altında her öğrenciye özel oluşturulan klasör.
- **Kayıt_Servisi**: Kullanıcı kayıt işlemlerini gerçekleştiren backend servisi.
- **Yetkilendirme_Servisi**: Kullanıcı rollerine ve sahipliğe göre erişim kontrolü yapan servis.
- **Klasör_Servisi**: Klasör oluşturma, listeleme ve silme işlemlerini yürüten mevcut servis.
- **JWT**: JSON Web Token; kimlik doğrulamada kullanılan token.
- **Rol**: Kullanıcının sistemdeki yetkisini belirleyen değer: `teacher` veya `student`.
- **Öğretmen_Kayıt_Kodu**: Öğretmen kaydını yalnızca yetkili kişilere açmak için sistem yöneticisi tarafından belirlenen gizli kod. Backend ortam değişkeninde (`TEACHER_REGISTRATION_CODE`) saklanır.

---

## Gereksinimler

### Gereksinim 1: Öğretmen Kaydı

**Kullanıcı Hikayesi:** Bir öğretmen olarak, sistemde hesap oluşturmak istiyorum; böylece derslere ait klasörleri yönetebilecek ve öğrencilere erişim izni verebileceğim.

#### Kabul Kriterleri

1. THE Kayıt_Servisi SHALL ad, soyad, kullanıcı adı, şifre, en az bir ders seçimi ve öğretmen kayıt kodu içeren kayıt formunu kabul etmeli.
2. IF kayıt formundaki öğretmen kayıt kodu sistemde tanımlı kodla eşleşmiyorsa, THEN THE Kayıt_Servisi SHALL `INVALID_REGISTRATION_CODE` hata kodu ile 403 yanıtı dönmeli ve kayıt işlemi gerçekleştirilmemeli.
3. WHEN geçerli kayıt bilgileri gönderildiğinde, THE Kayıt_Servisi SHALL öğretmeni `teacher` rolüyle veritabanına kaydetmeli.
4. WHEN öğretmen bir veya daha fazla ders seçtiğinde, THE Kayıt_Servisi SHALL her seçili ders için bir Ders_Klasörü oluşturmalı.
5. WHERE o ders için Ders_Klasörü zaten mevcutsa, THE Kayıt_Servisi SHALL öğretmene mevcut klasöre erişim izni vermeli (yeni klasör oluşturmadan).
6. IF kullanıcı adı zaten sistemde kayıtlıysa, THEN THE Kayıt_Servisi SHALL `DUPLICATE_USERNAME` hata kodu ile 409 yanıtı dönmeli.
7. IF şifre 8 karakterden kısaysa, THEN THE Kayıt_Servisi SHALL `WEAK_PASSWORD` hata kodu ile 422 yanıtı dönmeli.
8. WHEN kayıt başarılı olduğunda, THE Kayıt_Servisi SHALL JWT token ve öğretmen bilgilerini dönmeli.

---

### Gereksinim 2: Öğrenci Kaydı

**Kullanıcı Hikayesi:** Bir öğrenci olarak, sisteme kayıt olup sınıfımı seçmek istiyorum; böylece öğretmenimin bana açtığı ders klasörlerine erişebileceğim.

#### Kabul Kriterleri

1. THE Kayıt_Servisi SHALL ad, soyad, kullanıcı adı, şifre ve sınıf/şube seçimi içeren öğrenci kayıt formunu kabul etmeli.
2. WHEN geçerli kayıt bilgileri gönderildiğinde, THE Kayıt_Servisi SHALL öğrenciyi `student` rolüyle veritabanına kaydetmeli.
3. WHEN öğrenci kayıt olduğunda, THE Kayıt_Servisi SHALL o öğrencinin seçtiği sınıf/şube için açılmış olan her Ders_Klasörü altında Sınıf_Klasörü oluşturmalı (eğer yoksa).
4. WHEN öğrenci kayıt olduğunda, THE Kayıt_Servisi SHALL her Sınıf_Klasörü içinde o öğrenciye ait bir Öğrenci_Klasörü oluşturmalı.
5. IF kullanıcı adı zaten sistemde kayıtlıysa, THEN THE Kayıt_Servisi SHALL `DUPLICATE_USERNAME` hata kodu ile 409 yanıtı dönmeli.
6. IF seçilen sınıf/şube sistemde tanımlı değilse, THEN THE Kayıt_Servisi SHALL `CLASS_NOT_FOUND` hata kodu ile 404 yanıtı dönmeli.
7. WHEN kayıt başarılı olduğunda, THE Kayıt_Servisi SHALL JWT token ve öğrenci bilgilerini dönmeli.

---

### Gereksinim 3: Giriş Sistemi (Çok Kullanıcılı)

**Kullanıcı Hikayesi:** Hem öğretmen hem öğrenci olarak sisteme kullanıcı adı ve şifremle giriş yapmak istiyorum; böylece rolüme uygun arayüze yönlendirileceğim.

#### Kabul Kriterleri

1. WHEN geçerli kullanıcı adı ve şifre ile giriş isteği geldiğinde, THE Kayıt_Servisi SHALL kullanıcı rolünü (`teacher` veya `student`) içeren JWT token dönmeli.
2. IF kullanıcı adı veya şifre hatalıysa, THEN THE Kayıt_Servisi SHALL `INVALID_CREDENTIALS` hata kodu ile 401 yanıtı dönmeli.
3. WHEN öğretmen girişi başarılı olduğunda, THE Sistem SHALL öğretmeni ders yönetim panosuna yönlendirmeli.
4. WHEN öğrenci girişi başarılı olduğunda, THE Sistem SHALL öğrenciyi erişebildiği ders klasörlerinin listesine yönlendirmeli.

---

### Gereksinim 4: Öğretmen — Ders Erişim Yönetimi

**Kullanıcı Hikayesi:** Bir öğretmen olarak, sınıflara ders erişimini açıp kapatmak istiyorum; böylece yalnızca ilgili sınıftaki öğrenciler o derse ait içeriklere ulaşabilsin.

#### Kabul Kriterleri

1. THE Yetkilendirme_Servisi SHALL öğretmenin yalnızca kendi derslerinin klasörlerine erişmesine izin vermeli.
2. WHEN öğretmen bir sınıfa ders erişimi açtığında, THE Klasör_Servisi SHALL o sınıf için Sınıf_Klasörü oluşturmalı (eğer yoksa).
3. WHEN öğretmen bir sınıfın ders erişimini kaldırdığında, THE Yetkilendirme_Servisi SHALL o sınıftaki öğrencilerin söz konusu Ders_Klasörünü görüntüleyememesini sağlamalı.
4. WHERE aynı derse birden fazla öğretmen atanmışsa (örn. atölye, edebiyat), THE Yetkilendirme_Servisi SHALL o derse atanmış tüm öğretmenlere Ders_Klasörüne okuma/yazma erişimi vermeli.
5. THE Yetkilendirme_Servisi SHALL öğretmenin başka bir öğretmenin dersinin klasörüne erişmesini engellemeli.

---

### Gereksinim 5: Öğrenci — Klasör Erişimi ve İzinleri

**Kullanıcı Hikayesi:** Bir öğrenci olarak, yalnızca kendi klasörümde dosya yükleyip silebilmek istiyorum; diğer öğrencilerin içeriklerine ise erişemeyeyim.

#### Kabul Kriterleri

1. THE Yetkilendirme_Servisi SHALL öğrencinin yalnızca kendi Öğrenci_Klasörü içinde dosya yükleme, silme ve düzenleme yapmasına izin vermeli.
2. THE Yetkilendirme_Servisi SHALL öğrencinin kendi Öğrenci_Klasörünü silmesini engellemeli.
3. THE Yetkilendirme_Servisi SHALL öğrencinin başka bir öğrencinin Öğrenci_Klasörüne erişmesini engellemeli.
4. WHEN öğrenci erişim yetkisi olmayan bir klasöre istek gönderdiğinde, THE Yetkilendirme_Servisi SHALL `FORBIDDEN` hata kodu ile 403 yanıtı dönmeli.
5. THE Yetkilendirme_Servisi SHALL öğrencinin yalnızca öğretmeni tarafından erişim açılmış olan ders klasörlerini görmesine izin vermeli.

---

### Gereksinim 6: Klasör Hiyerarşisi Otomasyonu

**Kullanıcı Hikayesi:** Sistem yöneticisi olarak, öğrenci kaydı ve öğretmenin erişim açma eylemleriyle klasör yapısının otomatik oluşmasını istiyorum; böylece manuel klasör yönetimine gerek kalmasın.

#### Kabul Kriterleri

1. WHEN öğretmen kayıt olup ders seçtiğinde, THE Klasör_Servisi SHALL `/{ders_adı}/` biçiminde kök Ders_Klasörü oluşturmalı.
2. WHEN öğretmen bir sınıfa ders erişimi açtığında, THE Klasör_Servisi SHALL `/{ders_adı}/{sınıf_şube}/` biçiminde Sınıf_Klasörü oluşturmalı.
3. WHEN öğrenci kayıt olduğunda, THE Klasör_Servisi SHALL erişim açılmış olan her ders için `/{ders_adı}/{sınıf_şube}/{öğrenci_adı}/` biçiminde Öğrenci_Klasörü oluşturmalı.
4. WHEN öğretmen bir sınıfın ders erişimini kaldırdığında, THE Klasör_Servisi SHALL ilgili Sınıf_Klasörü ve içeriğini silmemeli; yalnızca erişim iznini kaldırmalı.
5. IF aynı ada sahip Ders_Klasörü zaten mevcutsa, THEN THE Klasör_Servisi SHALL mevcut klasörü kullanmalı ve yeni klasör oluşturmamalı (idempotent davranış).

---

### Gereksinim 7: Veri Bütünlüğü ve Güvenlik

**Kullanıcı Hikayesi:** Sistem yöneticisi olarak, kullanıcı verilerinin güvenli saklandığını ve erişim kontrollerinin tutarlı uygulandığını bilmek istiyorum.

#### Kabul Kriterleri

1. THE Kayıt_Servisi SHALL şifreleri veritabanına kaydetmeden önce bcrypt (min. 10 salt round) ile hash'lemeli.
2. THE Sistem SHALL JWT payload'ında kullanıcı rolünü ve kullanıcı kimliğini taşımalı.
3. WHILE bir kullanıcı oturumu açıkken, THE Yetkilendirme_Servisi SHALL her istekte JWT'yi doğrulamalı ve rolü kontrol etmeli.
4. IF JWT süresi dolmuşsa, THEN THE Sistem SHALL `TOKEN_EXPIRED` hata kodu ile 401 yanıtı dönmeli.
5. THE Sistem SHALL kullanıcı adlarını büyük/küçük harf duyarlı şekilde saklamamalı (lowercase normalizasyon uygulamalı).
6. THE Kayıt_Servisi SHALL Öğretmen_Kayıt_Kodu'nu kaynak kodda sabit olarak değil, ortam değişkeni (`TEACHER_REGISTRATION_CODE`) olarak okumalı; böylece sistem yöneticisi kodu yeniden dağıtım gerektirmeden değiştirebilmeli.
