# Sinyal

**Kaydırma yok, form yok. Sosyal medyada tanışmaya açık sinyalleri tek komutla yakala.**

**Yayın adresi:** <https://www.androforge.online/> · **Depo:** [`arasnebi/familyguard_web`](https://github.com/arasnebi/familyguard_web) (kök dizin, GitHub Pages)

Sinyal; Instagram, X/Twitter, Reddit, Threads, TikTok, Facebook, Telegram ve YouTube üzerinde insanların kendi profillerine eklediği `#sinyal` etiketlerini keşfetmek için geliştirilmiş, sunucusuz ve açık bir sosyal keşif protokolüdür. Klasik bir tanışma uygulamasının üyelik, profil veritabanı, eşleştirme algoritması veya kaydırma ekranı yoktur. Sinyal yalnızca üç şey yapar:

1. Şehir, ilgi alanı, platform ve zaman filtresinden gelişmiş bir arama komutu derler.
2. Kullanıcının biyografisine ekleyeceği standart `#sinyal` kodunu tarayıcı içinde üretir.
3. Eşleşen herkese açık profilleri Google Custom Search JSON API üzerinden sitenin içinde özel profil kartları olarak listeler.

Arama sonrasında iletişim, kullanıcının seçtiği sosyal medya platformunun kendi kanalları üzerinden yürür. Sinyal hiçbir kullanıcı hesabı, mesaj veya profil verisi barındırmaz.

---

## İçindekiler

- [Özellikler](#özellikler)
- [#sinyal protokol standardı](#sinyal-protokol-standardı)
- [Arama modu ve kurulum](#arama-modu-ve-kurulum)
- [Arama motoru nasıl çalışır?](#arama-motoru-nasıl-çalışır)
- [Güvenlik ve kullanım ilkeleri](#güvenlik-ve-kullanım-ilkeleri)
- [Yerel veri ve gizlilik](#yerel-veri-ve-gizlilik)
- [Kayıtsız ve anonim kullanım](#kayıtsız-ve-anonim-kullanım)
- [Topluluk defteri (yorum ve öneri)](#topluluk-defteri-yorum-ve-öneri)
- [Dosya yapısı](#dosya-yapısı)
- [Yerelde çalıştırma](#yerelde-çalıştırma)
- [GitHub Pages ile yayınlama](#github-pages-ile-yayınlama)
- [Özelleştirme](#özelleştirme)
- [Sınırlılıklar](#sınırlılıklar)

## Özellikler

- **Sunucusuz:** Backend, veritabanı veya build adımı gerektirmez. Arama, Google Custom Search JSON API'ye doğrudan tarayıcıdan yapılan bir `fetch` isteğiyle çalışır; günlük ücretsiz kota (mevcut müşteriler için 100 sorgu/gün) tüm ziyaretçilerle paylaşılır.
- **Site içi sonuçlar:** Arama butonu `https://customsearch.googleapis.com/customsearch/v1` adresine JSON isteği gönderir; dönen `items` dizisi dış sekmeye yönlendirmeden **"Yakalanan Sinyaller"** başlığı altında cam efektli profil kartları olarak listelenir.
- **Google Custom Search JSON API:** HTML Element widget'ı, `cse.js` betiği veya `window.__gcse` köprüsü yoktur. `app.js` içindeki `CONFIG.GOOGLE_CSE_ID` ve `CONFIG.GOOGLE_API_KEY` değerleriyle doğrudan JSON API çağrılır; kota aşımında kullanıcıya özel bilgilendirme paneli gösterilir.
- **Sekiz platform:** Instagram, X/Twitter, Reddit, Threads, TikTok, Facebook, Telegram, YouTube veya tamamında arama. Kartlarda platform rozeti ve ikonu bulunur.
- **81 il listesi:** Şehir önerileri Türkiye'nin 81 ilini eksiksiz içerir (İzmit takma adıyla birlikte 82 seçenek); aynı liste kod üreticisinin şehir alanında da açılır.
- **Geniş etiket listesi:** İlgi alanı önerilerinde 40'tan fazla etiket vardır; `aşk arıyorum`, `sevgili arıyorum`, `arkadaş arıyorum` gibi 30 arayış ifadesi ile `kahve`, `konser`, `kitap` gibi ilgi alanları bir arada sunulur.
- **Kullanıcı adı çıkarımı:** Profil bağlantısından `@kullaniciadi` otomatik çıkarılır ve kartta kalın gösterilir.
- **Vurgulama:** Biyografi özetinde `#sinyal`, şehir ve ilgi alanı Türkçe harf duyarlı biçimde vurgulanır.
- **Spam ve tekrar filtresi:** Başlık/özet içinde spam ifadeleri bulunan sonuçlar gizlenir; aynı kullanıcıya ait birden fazla sonuçtan yalnızca en güncel olanı gösterilir.
- **Günlük profil sınırı:** Kayıtsız kullanımda aynı tarayıcıdan günde en fazla 10 farklı profil açılabilir; sayaç 10/10'a ulaştığında uyarı kutusu görünür (varsayılan olarak gizlidir).
- **Sonuç karıştırma:** Eşleşen sonuçların sırası her aramada hafifçe karıştırılır; aynı profillerin sürekli en üstte çıkması engellenir.
- **Aktif sinyal filtresi:** İsteğe bağlı `Son 30 gün` filtresi JSON API isteğine `dateRestrict=d30`, dış Google bağlantısına `&tbs=qdr:m` ekler.
- **Türkçe normalizasyon:** `İzmir → izmir`, `Eskişehir → eskisehir`, `koşu → kosu` gibi ASCII uyumlu protokol etiketleri üretir.
- **Canlı etiket üretici:** Şehir ve ilgi alanı yazıldıkça `#sinyal` kodunu günceller; kopyalanan metnin sonuna marka adresi (`| androforge.online`) eklenir.
- **Niyet rozetleri:** `Sohbet & Kahve`, `Etkinlik & Konser`, `Spor & Yürüyüş` rozetleri koda eklenebilir.
- **Tek tıkla kopyalama:** Clipboard API desteklenmeyen ortamlarda alternatif kopyalama yöntemi kullanır.
- **Son aramalar:** Son üç arama yalnızca kullanıcının tarayıcısında saklanır ve tek tıkla tekrar çalıştırılabilir.
- **Favori komutlar:** En fazla altı arama komutu yerel olarak kaydedilebilir.
- **Giriş spam koruması:** Bağlantı, e-posta, kullanıcı adı, telefon numarası, HTML ve arama operatörü gibi alanlar protokol etiketinden ayıklanır.
- **İskelet yükleme:** Sonuçlar beklenirken "Sinyaller taranıyor…" nabız animasyonu ve iskelet kartlar gösterilir.
- **Erişilebilir ve responsive:** Mobilde tek sütun, masaüstünde iki sütun kart ızgarası; klavye odakları, ARIA canlı bölgeleri ve azaltılmış hareket desteği içerir.
- **Kayıtsız ve anonim kullanım:** Üyelik, Gmail, telefon numarası, şifre veya doğrulama yoktur; tüm sayfa hesap açmadan kullanılır.
- **Zengin tanıtım:** Inline SVG radar hero illüstrasyonu, güven çipleri, **Ağa Katıl** adımları, platform kartları, **Uygulama Önizlemesi** vektör illüstrasyonu ve **SSS** bölümü.
- **Topluluk defteri:** Ziyaretçiler rumuzla yorum veya öneri yazar; gönderi önceden doldurulmuş GitHub Issues taslağına dönüşür, son kayıtlar GitHub API'den anonim okunur ve cihazda önbelleğe alınır.
- **Harici kütüphane yok:** Saf HTML5, Modern CSS3 ve Vanilla JavaScript.

## #sinyal protokol standardı

### Temel biçim

```text
#sinyal [sehir] [ilgi_alani] | androforge.online
```

Örnekler:

```text
#sinyal izmir kahve | androforge.online
#sinyal istanbul konser | androforge.online
#sinyal ankara masaoyunu | androforge.online
#sinyal eskisehir kitap | androforge.online
```

Niyet rozeti eklenmiş biçim:

```text
#sinyal izmir kahve [Sohbet & Kahve] | androforge.online
#sinyal istanbul konser [Etkinlik & Konser] [Spor & Yürüyüş] | androforge.online
```

> Üretici, marka koruması ve siteye trafik için kopyalanan metnin sonuna `| androforge.online` ekler. Arama sorgusu yalnızca `#sinyal` ve alan kelimelerine baktığı için bu ek aramayı etkilemez.

### Alan kuralları

| Alan | Kural | Örnek |
|---|---|---|
| Protokol etiketi | Her zaman küçük harf ve başta `#sinyal` | `#sinyal` |
| Şehir | Küçük harf, Türkçe karakterler ASCII karşılığına çevrilir, boşluklar kaldırılır | `Eskişehir → eskisehir` |
| İlgi alanı | Küçük harf, ASCII ve tek protokol kelimesi | `Masa Oyunu → masaoyunu` |
| Niyet rozeti | Köşeli parantez içinde, isteğe bağlı | `[Sohbet & Kahve]` |

Uygulamanın normalizasyon davranışı:

```text
ç → c    ğ → g    ı / İ → i    ö → o    ş → s    ü → u
â → a    î → i    û → u
```

Şehir veya ilgi alanında şunlar bulunmamalıdır:

- Telefon numarası, e-posta veya açık adres
- `@kullaniciadi` biçiminde hesap bilgisi
- `http://`, `https://` veya `www.` bağlantıları
- HTML, tırnak, `site:` gibi arama operatörleri
- Reklam, spam veya konuyla ilgisiz ifadeler

> **Not:** İlgi alanı birden fazla kelime içeriyorsa üretici bunları tek protokol kelimesinde birleştirir: `masa oyunu → masaoyunu`. Böylece temel sinyal üç parçalı ve aranabilir kalır.

## Arama modu ve kurulum

Sinyal 3.0 tek bir arama yolu kullanır: Google Custom Search JSON API.

- İstek adresi: `https://customsearch.googleapis.com/customsearch/v1`.
- Sorgu parametreleri: `key`, `cx`, `q`, `num=10`, `hl=tr`, `safe=active`; `Son 30 gün` seçilirse `dateRestrict=d30`.
- Sonuçlar `fetch()` ile JSON olarak alınır (`credentials: "omit"`, `cache: "no-store"`), `CONFIG.SEARCH_TIMEOUT_MS` (varsayılan `12000` ms) dolunca `AbortController` ile iptal edilir.
- `items` dizisi kart hattına aktarılır; HTML Element widget'ı, `cse.js` betiği veya `window.__gcse` köprüsü kullanılmaz.
- Hata sınıflandırması: günlük kota → **"Google arama kotası doldu."**; dakika/hız sınırı → **"Arama hızı sınırı aşıldı."**; anahtar/yetki hatası → **"Arama servisine erişilemedi."**; eksik yapılandırma → **"Arama yapılandırması eksik."**; zaman aşımı/ağ → **"Sonuçlar şu an alınamadı."**

> **Not:** Yeni Programmable Search Engine'lerde "Search the entire web" seçeneği yoktur; en fazla 50 alan adı eklenebilir. Motorun **Sites to search** listesinde `instagram.com`, `x.com`, `twitter.com`, `reddit.com`, `threads.net`, `threads.com`, `tiktok.com`, `facebook.com`, `t.me` ve `youtube.com` bulunmalıdır.

> **API anahtarı:** Statik sitede `CONFIG.GOOGLE_API_KEY` herkese açıktır. Anahtarı Google Cloud Console'da **Custom Search API** ve **HTTP referrer** kısıtıyla yalnızca `https://www.androforge.online/*` adresine kısıtla.

> **Servis durumu:** Google Custom Search JSON API 20 Ocak 2026'dan itibaren yeni müşterilere kapalıdır ve 1 Ocak 2027'de kullanımdan kalkacaktır. Projenin API'ye erişimi yoksa istek `403` ile reddedilir ve arayüz "Arama servisine erişilemedi." panelini gösterir.

Adım adım kurulum için: **[SETUP_CSE.md](SETUP_CSE.md)**

Özet:

```js
const CONFIG = {
  GOOGLE_CSE_ID: "4538487a101944674",
  GOOGLE_API_KEY: "AIza...",
  MAX_DAILY_PROFILE_VIEWS: 10,
  SEARCH_TIMEOUT_MS: 12000
};
```

## Arama motoru nasıl çalışır?

### Tek platform

Instagram, `izmir` ve `kahve` için derlenen komut:

```text
site:instagram.com "#sinyal" "izmir" "kahve"
```

Dış bağlantı için oluşturulan Google adresi:

```text
https://www.google.com/search?q=site%3Ainstagram.com%20%22%23sinyal%22%20%22izmir%22%20%22kahve%22&hl=tr
```

### Tüm platformlar

`Tüm platformlar` seçildiğinde arama, desteklenen alan adlarıyla sınırlandırılır:

```text
(site:instagram.com OR site:x.com OR site:reddit.com OR site:threads.net OR site:tiktok.com OR site:facebook.com OR site:t.me OR site:youtube.com) "#sinyal" "izmir" "kahve"
```

### Son 30 gün filtresi

`Son 30 gün (Aktif Sinyaller)` seçildiğinde:

- JSON API isteğine `dateRestrict=d30` eklenir.
- Dış Google bağlantısına `&tbs=qdr:m` eklenir.

Bu parametre Google'ın tarih filtresidir. Bir hesabın gerçekten aktif olduğunu veya etiketi hâlâ biyografisinde tuttuğunu garanti etmez; yalnızca Google'ın sonuçlarını son bir aya göre filtreler.

### Sonuç işleme hattı

1. **Yükleme:** Sonuç alanı açılır, **Google JSON API** etiketi ve kota çubuğu güncellenir, iskelet kartlar gösterilir; `fetch()` ile `customsearch.googleapis.com/customsearch/v1` adresine istek gönderilir.
2. **Profil ayrıştırma:** Her sonucun bağlantısından platform ve kullanıcı adı çıkarılır; yalnızca desteklenen platformlardaki geçerli profil adresleri kabul edilir.
3. **Spam filtresi:** Başlık ve özet metninde spam kökleri/ifadeleri bulunan sonuçlar gizlenir.
4. **Tekrar filtresi:** Aynı platform + kullanıcı adına ait sonuçlardan, zaman damgası en yeni olanı bırakılır (zaman damgası yoksa ilk sıradaki korunur).
5. **Karıştırma:** Kalan kartlar her aramada rastgele sıraya sokulur.
6. **Kart çizimi:** Platform rozeti, `@kullanıcıadı`, başlık, özet (vurgulu), tür etiketi ve **Profili Aç / Mesaj At** bağlantısı oluşturulur. Metinler `textContent` ile basılır; HTML çalıştırılmaz.
7. **Hata durumu:** JSON API 12 saniye içinde yanıt vermezse "Sonuçlar şu an alınamadı." mesajı gösterilir. Günlük kota dolduğunda "Google arama kotası doldu." paneli (Pasifik saatiyle sıfırlanma bilgisiyle), hız sınırında "Arama hızı sınırı aşıldı.", anahtar/yetki hatasında "Arama servisine erişilemedi." paneli gösterilir.

### Çalıştırma davranışı

- Şehir veya ilgi alanından en az biri yazılabilir; ancak standart bir sinyal için ikisi birlikte önerilir.
- Hızlı komut baloncukları formu doldurur, aramayı kullanıcı başlatır.
- `Sinyalleri Yakala` düğmesi veya son arama/favori çipi aramayı sayfanın içinde çalıştırır; dış sekmeye otomatik yönlendirme yapmaz.
- `Profili Aç / Mesaj At` bağlantısı ilgili profili yeni sekmede açar ve günlük görüntüleme sayacına yazılır.
- Boş durumdaki **Aynı aramayı Google'da aç** bağlantısı yalnızca kullanıcı tıkladığında yeni sekme açar.

### Günlük profil görüntüleme sınırı

- Kayıtsız kullanıcı, aynı tarayıcıda günde en fazla **10 farklı profil** açabilir.
- Aynı profile tekrar tıklamak kotayı artırmaz.
- Sınır dolduğunda kartlardaki yeni profil bağlantıları engellenir ve şu uyarı gösterilir:

  > Topluluk güvenliği için günlük profil görüntüleme sınırına ulaştınız. Yarın tekrar deneyebilir veya kendi sinyal kodunuzu ekleyerek topluluğa katılabilirsiniz.

- Sayaç gece yarısı (yerel tarihe göre) sıfırlanır.
- Bu sınır tamamen tarayıcı tarafında çalışır; geliştirici araçları veya site verilerini silmekle aşılabilir. Caydırıcı bir topluluk önlemidir, sunucu taraflı bir güvenlik kontrolü değildir.

## Güvenlik ve kullanım ilkeleri

### 1. Tersine doğrulama

Protokolün temel güven modeli, etiketin kişi tarafından kendi profiline eklenmesidir. Başka birinin gönderisinde adınızın veya hesabınızın geçmesi sizin adınıza geçerli bir sinyal oluşturmaz. Google her tür herkese açık sayfayı dizine alabileceğinden, bulunan etiketin gerçekten hedef profilin biyografisinde olduğu kullanıcı tarafından kontrol edilmelidir. Kartlar bu doğrulamayı kolaylaştırır; yerine geçmez.

### 2. Anında çıkış

Sinyal kullanıcıya aittir. Etiket biyografiden kaldırıldığında protokoldeki sinyal kapatılmış olur. Ancak Google'ın dizini ve önbelleği hemen güncellenmeyebilir; eski bir arama sonucuna rastlanırsa profilin güncel hâli esas alınmalıdır.

### 3. Güncellik

`Son 30 gün` filtresi ölü veya terk edilmiş hesapları azaltmaya yardımcı olur; kesin bir aktiflik doğrulaması değildir.

### 4. Spam yok, saygı var

- Aynı sinyali veya mesajı tekrar tekrar göndermeyin.
- Toplu mesaj, reklam, scraping veya izinsiz veri toplama amacıyla kullanmayın.
- Telefon, e-posta ve açık adres gibi kişisel verileri etikete eklemeyin.
- Karşı taraf ilgilenmiyorsa iletişimi sürdürmeyin.
- Şüpheli veya üçüncü taraf sonuçlarını kaynak profilinde doğrulayın.
- Günlük profil sınırını aşmak için tarayıcı verilerini silmek gibi yöntemlere başvurmayın.

### 5. İstemci tarafı filtrelerin sınırı

Spam filtresi, tekrar filtresi ve günlük profil sınırı tarayıcıda çalışır. Amaç, zararlı içeriği ve aşırı tıklamayı caydırmaktır. Yanlış pozitifler (geçerli bir profilin gizlenmesi) veya filtrelerin atlatılması mümkündür. Kritik doğrulama her zaman kaynak platformda yapılmalıdır.

## Yerel veri ve gizlilik

Sinyal'in sunucusu olmadığı için arama geçmişi, favoriler ve günlük profil sayacı yalnızca tarayıcının `localStorage` alanında tutulur:

| Anahtar | İçerik | Sınır |
|---|---|---|
| `sinyal:recent-searches:v1` | Son arama kriterleri | 3 kayıt |
| `sinyal:favorite-searches:v1` | Kaydedilen arama komutları | 6 kayıt |
| `sinyal:profile-views:v1` | Bugün açılan farklı profiller | 10 profil / gün |
| `sinyal:feedback-cache:v1` | Topluluk defteri kayıtlarının önbelleği | 30 kayıt / 10 dakika |

- Kayıtlar başka bir tarayıcıya veya cihaza gönderilmez.
- `Son Aramaların → Temizle` düğmesi yerel arama geçmişini siler.
- Favoriler, ilgili çipin `×` düğmesiyle tek tek kaldırılabilir.
- Tarayıcı site verilerini temizlemek tüm yerel kayıtları (arama geçmişi, favoriler ve günlük sayaç) siler.
- `localStorage` engellenirse uygulama çalışmaya devam eder; arama/favori kayıtları kalıcı olmaz, günlük sınır ise oturum boyunca bellekte uygulanır.
- Arama başlatıldığında sorgu, CSE kimliği ve API anahtarı `customsearch.googleapis.com` adresine iletilir; istek `credentials: "omit"` ile yapıldığından Google'a çerez gönderilmez. Sinyal bu isteğe analitik veya takip kodu eklemez.
- Topluluk defteri açıldığında tarayıcı yalnızca `api.github.com` adresine anonim bir GET isteği yapar; bu istek GitHub'ın kendi gizlilik koşullarına tabidir.

## Kayıtsız ve anonim kullanım

Sinyal'in hiçbir üyelik sistemi yoktur. Sayfayı kullanmak için kayıt olmak, Gmail adresi, telefon numarası, şifre veya doğrulama kodu vermek gerekmez; arama yapmak, `#sinyal` etiketi üretmek ve topluluk defterine rumuzla yorum bırakmak tamamen anonimdir.

- **Üyelik yok:** Hesap oluşturma veya giriş ekranı bulunmaz.
- **Gmail / telefon istenmez:** Hiçbir form e-posta adresi ya da telefon numarası istemez.
- **Veri toplama yok:** Analitik, takip pikseli veya reklam kimliği yoktur; arama geçmişi, favoriler ve günlük sayaç yalnızca cihazın `localStorage` alanında tutulur.
- **Anonim ağa katılım:** `#sinyal [şehir] [ilgi alanı]` etiketini Instagram, X, Reddit, Threads, TikTok, Facebook, Telegram veya YouTube biyografine ekleyen herkes açık ağın parçası olur; sen de etiketi kullanarak ağa dahil olabilirsin.

Sayfadaki tanıtım bölümleri bu ilkeleri görünür kılar: hero güven çipleri (`Kayıt yok`, `Gmail yok`, `Telefon yok`, `%100 anonim`), **Ağa Katıl** adımları, **Platformlar** kartları, **Uygulama Önizlemesi** illüstrasyonu ve **SSS** bölümü.

## Topluluk defteri (yorum ve öneri)

`#topluluk` bölümü, ziyaretçilerin Sinyal hakkında yorum ve öneri paylaşabildiği bir defter içerir:

- **Form:** İsteğe bağlı rumuz (32 karakter), tür seçimi (`Yorum` veya `Öneri`) ve en fazla 500 karakterlik mesaj.
- **GitHub Issues köprüsü:** "GitHub'da Paylaş" düğmesi, mesajı önceden doldurulmuş bir issue taslağı açar (`[Yorum]` → `question`, `[Öneri]` → `enhancement` etiketiyle). Gönderiyi tamamlamak için ücretsiz bir GitHub hesabı gerekir; GitHub oturumu yoksa giriş sayfasına yönlendirir. Hesabı olmayanlar "Metni Kopyala" ile mesajı alabilir.
- **Defter listesi:** `arasnebi/familyguard_web` deposundaki `[Yorum]` ve `[Öneri]` başlıklı issue'lar GitHub REST API üzerinden anahtarsız okunur, en fazla 30 kayıt gösterilir ve 10 dakika boyunca `localStorage` içinde önbelleğe alınır. "Yenile" düğmesi önbelleği atlayıp yeniden çeker.
- **Güvenli çizim:** Tüm kayıtlar `textContent` ile düz metin olarak basılır; bağlantılar yalnızca `https://github.com/...` adresleri için oluşturulur.
- **Boş durum:** Henüz kayıt yoksa "Henüz yorum yok. İlk yorumu sen bırak." mesajı görünür.

## Dosya yapısı

Depo kökü (`arasnebi/familyguard_web`) şu dosyalardan oluşur:

```text
familyguard_web/
├── index.html                  # Arayüz, tanıtım bölümleri, sonuç alanı, topluluk formu, SEO/OG etiketleri
├── style.css                   # Mobil öncelikli, koyu glassmorphism tasarım, kart ve bölüm stilleri
├── app.js                      # CONFIG, arama modları, kart üretimi, filtreler, kota, topluluk defteri
├── assets/
│   ├── hero-signal.svg         # Hero radar illüstrasyonu (index.html içine inline SVG olarak gömülü)
│   └── app-preview.svg         # Sonuç ekranı önizleme illüstrasyonu (inline SVG; bağımsız kopya)
├── SETUP_CSE.md                # Google Custom Search JSON API kurulum rehberi
├── og-cover.png                # Sosyal medya paylaşım görseli (1200 × 630)
├── favicon.svg                 # Site ikonu
├── 404.html                    # Özel 404 sayfası (GitHub Pages otomatik kullanır)
├── robots.txt                  # Arama motoru izinleri + sitemap adresi
├── sitemap.xml                 # Site haritası
├── CNAME                       # Özel alan adı: www.androforge.online
├── .nojekyll                   # Jekyll işlemeyi kapatır (GitHub Pages için gerekli)
└── README.md                   # Proje ve protokol dokümantasyonu
```

## Yerelde çalıştırma

Derleme veya paket kurulumu gerekmez. Dosyaları bir klasöre koyup `index.html` dosyasını modern bir tarayıcıda açabilirsin. Clipboard API bazı tarayıcılarda yalnızca güvenli bağlamda çalıştığından ve API anahtarı kısıtları HTTP referrer'a bağlı olduğundan, en doğru test için küçük bir yerel HTTP sunucusu önerilir.

Python kuruluysa proje klasöründe:

```bash
python -m http.server 8080
```

Windows'ta `python` komutu yoksa:

```bash
py -m http.server 8080
```

Ardından:

```text
http://localhost:8080
```

Node.js kullanan bir ortamda alternatif olarak:

```bash
npx serve .
```

`app.js` içindeki `CONFIG.GOOGLE_CSE_ID` (`4538487a101944674`) ve `CONFIG.GOOGLE_API_KEY` dolu gelir; arama butonu JSON API isteğini gönderir ve sonuçlar sayfa içinde kart olarak listelenir. API anahtarı geçersizse, projenin erişimi yoksa veya sonuç 12 saniye içinde gelmezse hata paneli gösterilir (kota dolduğunda özel "Google arama kotası doldu." mesajı). Değerleri değiştirmek için [SETUP_CSE.md](SETUP_CSE.md) rehberine bak.

## GitHub Pages ile yayınlama

Sinyal, `arasnebi/familyguard_web` deposunun **kök dizininden** yayınlanır ve `www.androforge.online` özel alan adını kullanır.

### Mevcut kurulum

| Bileşen | Değer |
|---|---|
| Depo | `arasnebi/familyguard_web` (`main` dalı) |
| Yayın klasörü | `/` (kök) |
| Yayın yöntemi | Deploy from a branch — `main` / (root) |
| Özel alan adı | `www.androforge.online` (`CNAME`) |
| Canlı adres | <https://www.androforge.online/> |
| Apex yönlendirmesi | `androforge.online` → `https://www.androforge.online/` |

`index.html` içindeki canonical, Open Graph ve Twitter görsel adresleri `https://www.androforge.online/` köküne göre ayarlıdır.

### Güncelleme yayınlama

1. Değişikliği `main` dalına gönder:

   ```bash
   git add -A
   git commit -m "Sinyal: guncelleme"
   git push origin main
   ```

2. GitHub Pages, **Settings → Pages → Build and deployment → Deploy from a branch → main / (root)** ayarıyla her push'ta siteyi otomatik derler (genellikle 1–2 dakika).
3. `https://www.androforge.online/` adresini sert yenileme (`Ctrl + F5`) ile aç.

Depoda ayrıca bir GitHub Actions iş akışı (`pages.yml`) yoktur; yayın yalnızca dal tabanlı Pages derlemesiyle yapılır.

### Canlı kartlar ve API ayarları

`app.js` içindeki `CONFIG.GOOGLE_CSE_ID` (`4538487a101944674`) ve `CONFIG.GOOGLE_API_KEY` alanları Custom Search JSON API isteklerinde kullanılır; `index.html` içinde arama betiği tutulmaz. Değerleri değiştirmek için `app.js` içindeki `CONFIG` alanını güncelle ve `main` dalına gönder. API anahtarı istemciye açık geldiğinden Google Cloud Console'da yalnızca Custom Search API ve site adresinizle kısıtlanmalıdır. Rehber: [SETUP_CSE.md](SETUP_CSE.md).

### Yayın geçmişi

Depo kökü 17 Aralık 2026'da Sinyal ile değiştirildi. Önceki FamilyGuard & AndroForge tanıtım sitesi (HTML sayfaları, görseller, indirilebilir APK'lar) Git geçmişinde önceki commit'te durur; geri dönmek için o commit'e revert yeterlidir.

Özel alan adı değiştirilirse canonical, `og:url`, `og:image`, `og:image:secure_url`, `twitter:image` ve `sitemap.xml` adresleri de yeni alan adına göre güncellenmelidir.

## Özelleştirme

### Renkler

Ana renkler `style.css` dosyasının başındaki CSS değişkenlerindedir:

```css
--color-bg: #090d16;
--color-blue: #38bdf8;
--color-green: #10b981;
```

Platform kartı vurguları `style.css` içindeki `.signal-card[data-platform="..."]` ve `.platform-badge--...` kurallarından değiştirilebilir.

### Arama ve CSE ayarları

Tüm arama ayarları `app.js` içindeki `CONFIG` nesnesindedir:

| Alan | Açıklama |
|---|---|
| `GOOGLE_CSE_ID` | Programmable Search Engine kimliği (`cx`). JSON API isteğindeki `cx` parametresidir. |
| `GOOGLE_API_KEY` | Google Cloud API anahtarı. Custom Search API bu projede etkin olmalıdır; statik sitede herkese açıktır, HTTP referrer kısıtı uygulanmalıdır. |
| `MAX_DAILY_PROFILE_VIEWS` | Günlük farklı profil görüntüleme sınırı (varsayılan `10`). |
| `SEARCH_TIMEOUT_MS` | JSON API yanıt bekleme süresi (varsayılan `12000` ms; 4000–30000 arası). |

### Spam filtresi

Spam kökleri `SPAM_STEMS`, ifadeleri `SPAM_PHRASES` sabitleriyle `app.js` içinde tanımlıdır. Yeni bir kelimeyi listeye eklemek için Türkçe karakterleri ASCII karşılığıyla yaz (filtre karşılaştırmayı ASCII küçük harfe çevirerek yapar). Filtre başlık ve özet metninde eşleşme arar.

### Şehir ve ilgi alanı önerileri

Otomatik tamamlama seçenekleri `index.html` içindeki `city-suggestions` ve `interest-suggestions` `<datalist>` alanlarından düzenlenir. `city-suggestions` Türkiye'nin 81 ilini ve İzmit takma adını içerir; `interest-suggestions` ise `aşk arıyorum`, `sevgili arıyorum`, `arkadaş arıyorum` dâhil 30 arayış ifadesi ile temel ilgi alanlarını bir arada sunar. Çok kelimeli bir etiket protokol kodunda tek kelimeye sıkıştırılır (`aşk arıyorum → askariyorum`).

### Platformlar

Platform adları ve alan adları `app.js` içindeki `PLATFORMS` nesnesinde tanımlıdır (Instagram, X/Twitter, Reddit, Threads, TikTok, Facebook, Telegram, YouTube). Yeni bir platform eklenirse `ALL_PLATFORM_QUERY`, `PLATFORM_BADGES`, `ICONS`, `RESERVED_SEGMENTS`, `HANDLE_FALLBACK`, `getPlatformForHost`, `isValidHandle`, `profilePageUrl`, `parseProfile` dalları, `style.css` içindeki platform renkleri, `index.html` içindeki `<select>` seçenekleri ve platform kartları ile CSE motorunun **Sites to search** listesi de güncellenmelidir.

### Depolama sınırları

Son arama ve favori sınırları `app.js` içindeki `LIMITS` nesnesinden değiştirilebilir. Günlük profil sınırı `CONFIG.MAX_DAILY_PROFILE_VIEWS` alanındadır.

### Topluluk defteri

Defterin bağlı olduğu depo, karakter sınırları, önbellek süresi ve başlık önekleri `app.js` içindeki `FEEDBACK` sabitinde tanımlıdır:

```js
const FEEDBACK = Object.freeze({
  owner: "arasnebi",
  repo: "familyguard_web",
  maxLength: 500,
  nameMax: 32,
  cacheKey: "sinyal:feedback-cache:v1",
  cacheTtlMs: 10 * 60 * 1000,
  listLimit: 30,
  types: {
    yorum: { label: "Yorum", titlePrefix: "[Yorum]", issueLabel: "question" },
    oneri: { label: "Öneri", titlePrefix: "[Öneri]", issueLabel: "enhancement" }
  }
});
```

Defter yalnızca başlığı `[Yorum]` veya `[Öneri]` ile başlayan issue'ları listeler; diğer issue ve pull request'ler yok sayılır. Rumuz ve mesaj, GitHub kaydının gövdesindeki `---` / `Rumuz:` satırından ayrıştırılır.

## Sınırlılıklar

- Sinyal bağımsız bir arama indeksi oluşturmaz; Google'ın Custom Search dizinine bağlıdır.
- Google her profili veya biyografiyi dizine almayabilir. Sonuç bulunmaması, ilgili şehirde kimse olmadığı anlamına gelmez.
- Yeni Programmable Search Engine'ler yalnızca eklenen alan adlarında (en fazla 50) arayabilir; "Search the entire web" yeni motorlarda kullanılamaz.
- Arama, `customsearch.googleapis.com` üzerinden Google Custom Search JSON API ile yapılır; istek `credentials: "omit"` ile gönderilir. API anahtarı statik sayfada herkese açıktır ve HTTP referrer kısıtı olmadan üçüncü taraflarca kullanılabilir.
- Google Custom Search JSON API 20 Ocak 2026'dan itibaren yeni müşterilere kapalıdır ve 1 Ocak 2027'de kullanımdan kalkacaktır. Projenin API'ye erişimi yoksa veya API etkin değilse istek `403` ile reddedilir; arayüz "Arama servisine erişilemedi." panelini gösterir.
- Günlük arama kotası (mevcut müşteriler için 100 sorgu/gün) tüm ziyaretçilerle paylaşılır; kota dolduğunda "Google arama kotası doldu." paneli gösterilir.
- Arama operatörleri biyografi alanını kesin olarak yalıtamaz. Üçüncü taraf gönderileri veya eski sayfalar sonuçlarda görünebilir.
- Spam ve tekrar filtreleri istemci tarafında sezgisel çalışır; yanlış pozitif/negatif üretebilir.
- Günlük 10 profil sınırı istemci tarafındadır ve tarayıcı verileri temizlenerek aşılabilir; sunucu taraflı bir güvenlik kontrolü değildir.
- `Son 30 gün` filtresi hesap aktifliğini kanıtlamaz.
- Sinyal kimlik, yaş veya niyet doğrulaması yapmaz. Çevrim içi tanışmalarda kaynak profili ve kişisel güvenlik kontrolü kullanıcıya aittir.
- Sosyal medya platformlarının sayfalarını Google'a kapatması veya Google'ın operatör davranışını değiştirmesi arama kalitesini etkileyebilir.
- Topluluk defterine yeni yorum göndermek GitHub hesabı gerektirir; GitHub oturumu olmayan ziyaretçiler giriş sayfasına yönlendirilir ve yalnızca "Metni Kopyala" seçeneğini kullanabilir. Defter listesi kimlik doğrulamasız GitHub API'sine bağlıdır; IP başına saatlik istek sınırı aşılırsa kayıtlar önbellekten gösterilir veya "Yenile" ile tekrar denenir.

---

**Sinyal'i yayına al, kodunu bırak ve bulunmayı seç.** Evrensel etiket: `#sinyal`
