# Sinyal 2.0 — Google CSE Kurulum Rehberi

Bu rehber, Sinyal'in arama sonuçlarını sitenin içinde **özel profil kartları** olarak göstermesi için ücretsiz bir Google Programmable Search Engine (CSE) kimliğini yaklaşık **3 dakikada** oluşturup `app.js` içindeki `CONFIG` alanına yapıştırmanı anlatır.

> **Bu depodaki durum:** `app.js` içindeki `CONFIG.GOOGLE_CSE_ID` alanı zaten dolu (`4538487a101944674`) ve `GOOGLE_API_KEY` boştur; site CSE Element modunda çalışır. Bu rehber yalnızca motoru değiştirmek veya sıfırdan kendi kimliğini oluşturmak istersen gerekir.
>
> **Önemli güncel durum (Aralık 2026):** Google'ın resmî belgelerine göre **Custom Search JSON API yeni müşterilere kapalıdır** ve mevcut müşteriler için **1 Ocak 2027**'de durdurulacaktır. Bu nedenle Sinyal 2.0'da önerilen yol **CSE Element API**'dir: API anahtarı gerektirmez, ücretsizdir ve reklam desteklidir. JSON API desteği yalnızca hâlâ erişimi olan projeler için isteğe bağlı olarak korunmuştur.

---

## Hangi modu seçmeliyim?

| Mod | Ne zaman kullanılır? | Gerekli ayar |
|---|---|---|
| **Mod 2 — CSE Element API (önerilen)** | Varsayılan ve güncel yol. Kartlar sitenin içinde gösterilir. | `GOOGLE_CSE_ID` dolu, `GOOGLE_API_KEY` boş |
| **Mod 1 — JSON API** | Yalnızca JSON API erişimi olan mevcut Google Cloud projeleri için (1 Ocak 2027'ye kadar). | `GOOGLE_CSE_ID` ve `GOOGLE_API_KEY` birlikte dolu |
| **Mod 3 — Yedek Arama Modu** | Hiçbir ayar yapılmadıysa veya arama başarısız olursa. | Ayar gerekmez |

Sinyal modu otomatik seçer:

1. İki alan da geçerli biçimde doluysa **JSON API** denenir.
2. Yalnızca CSE kimliği doluysa **CSE Element API** kullanılır.
3. Hiçbiri yoksa ya da istek kota/ağ/erişim hatasıyla karşılaşırsa **Yedek Arama Modu** devreye girer ve tek tıkla açılabilen Google Dork bağlantısı gösterilir.

---

## Mod 2 — CSE Element API (önerilen, 3 dakika)

Element API, Google'ın arama sonuçlarını sayfana gömer. Sinyal, Google'ın varsayılan organik sonuç listesini callback ile gizleyip sonuçları kendi kart tasarımıyla basar. Element modunda Google'ın ek bağlantı/reklam alanı sayfanın altındaki ayrı kutuda görünmeye devam edebilir.

### Adım 1 — Programmable Search Engine oluştur

1. Tarayıcıdan şu adrese git:
   <https://programmablesearchengine.google.com/controlpanel/create>
2. Google hesabınla giriş yap.
3. **Search engine name** alanına `Sinyal` yaz (istediğin adı verebilirsin).

### Adım 2 — Aranacak siteleri ekle

1. **Search settings** / **What to search** bölümünde **Sites to search** seçeneğini kullan.
2. Aşağıdaki alan adlarını tek tek ekle:
   - `instagram.com`
   - `x.com`
   - `twitter.com`
   - `reddit.com`
   - `threads.net`
   - `threads.com`
3. **Create** düğmesine bas.

> **Not:** Google, yeni oluşturulan motorlarda "Search the entire web" seçeneğini sunmaz; motor yalnızca eklediğin alan adlarında arar (en fazla 50 alan adı). Bu nedenle X ve Twitter için iki alan adını da eklemek önemlidir. Yeni platform eklemek istersen aynı listeye alan adını ekleyip `app.js` içindeki `PLATFORMS` ve `ALL_PLATFORM_QUERY` tanımlarını güncelle.

### Adım 3 — Search engine ID (cx) değerini kopyala

1. Motorun kontrol panelinde **Overview** (Genel Bakış) sayfasına git.
2. **Basic** altındaki **Search engine ID** değerini kopyala.
3. Değer genellikle `012345678901234567890:abcdefghijk` biçiminde, iki parçalı bir kimliktir.

Bu kimlik gizli bir anahtar değildir; sitenin kaynak kodunda görünmesi normaldir. Yine de yalnızca kendi motorunun kimliğini kullan.

### Adım 4 — `app.js` içindeki CONFIG alanını doldur

`app.js` dosyasının en üstüne yakın yerdeki `CONFIG` nesnesini bul ve yalnızca `GOOGLE_CSE_ID` satırını doldur. `GOOGLE_API_KEY` alanını **boş bırak**:

```js
const CONFIG = {
  GOOGLE_CSE_ID: "012345678901234567890:abcdefghijk", // ← kendi cx değerini yapıştır
  GOOGLE_API_KEY: "",                                 // ← Element modu için boş kalmalı
  CSE_SCRIPT_URL: "https://cse.google.com/cse.js",
  MAX_DAILY_PROFILE_VIEWS: 10,
  RESULT_LIMIT: 10,
  SEARCH_TIMEOUT_MS: 12000
};
```

Dosyayı kaydet. GitHub Pages kullanıyorsan güncel `app.js` dosyasını yüklemeyi unutma.

### Adım 5 — Test et

1. Siteni yerelde veya canlıda aç:
   - Yerel: `python -m http.server 8080` → <http://localhost:8080>
   - Canlı: <https://www.androforge.online/>
2. Şehir ve/veya ilgi alanı girip **Sinyalleri Yakala** düğmesine bas.
3. Sonuç alanında:
   - Mod etiketinin **CSE Element** göründüğünü,
   - Önce "Sinyaller taranıyor…" iskelet kartlarının çıktığını,
   - Ardından platform rozetli, `@kullanıcıadı` çıkarımlı ve `#sinyal` vurgulu profil kartlarının listelendiğini kontrol et.
4. Yeni bir profilde **Profili Aç / Mesaj At** düğmesine basıp profilin yeni sekmede açıldığını doğrula.

> **İlk açılışta reklam/izleme engelleyiciler:** `cse.google.com` betiğini veya isteklerini engelleyebilir. Bu durumda Sinyal otomatik olarak Yedek Arama Modu'na düşer. Test ederken engelleyiciyi geçici olarak kapatmayı dene.

### Element modu ile ilgili notlar

- Element modunda Google'ın kendi reklam alanı ayrı bir kutuda ("Google Programmable Search ek bağlantıları · reklam içerebilir") görünebilir. Callback'ler yalnızca organik sonuçları etkiler; reklamları kaldırmaz.
- Arama sorgusuna Sinyal, seçilen platforma göre `site:` operatörlerini ekler. Motorun **Sites to search** listesinde o alan adı yoksa o platformdan sonuç gelmez.
- `Son 30 gün` seçildiğinde Element sorgusuna `after:YYYY-MM-DD` eklenir.
- Sonuç gelmezse veya 12 saniye içinde yanıt gelmezse otomatik olarak Yedek Arama Modu gösterilir.
- Element modu, `GOOGLE_CSE_ID` geçersiz görünüyorsa (ör. `cx` biçimi bozuksa) hiç başlatılmaz ve Yedek Mod'a düşer.

---

## Mod 1 — JSON API (isteğe bağlı, yalnızca mevcut erişimi olanlar)

> **Uyarı:** Custom Search JSON API yeni müşterilere kapalıdır. Yeni bir Google Cloud projesinde API'yi etkinleştirmeye çalışırsan istekler `403` hatası ve "This project does not have the access to Custom Search JSON API." mesajıyla reddedilebilir. Mevcut erişim de **1 Ocak 2027**'de sona erecektir. Günlük 100 ücretsiz sorgu yalnızca mevcut müşteriler için geçerlidir. Bu nedenle öncelikli kurulum Element modudur.

JSON API'yi yine de denemek istersen:

1. Google Cloud Console'da bir proje seç: <https://console.cloud.google.com/>
2. **APIs & Services → Library** bölümünde **Custom Search API**'yi bul ve etkinleştir.
3. **APIs & Services → Credentials → Create credentials → API key** ile bir API anahtarı oluştur.
4. Anahtarı kısıtla:
   - **API restrictions:** yalnızca **Custom Search API**.
   - **Application restrictions:** **HTTP referrers (web sites)** ve yalnızca sitenin alan adı (ör. `https://www.androforge.online/*` ve `http://localhost:8080/*`).
5. `app.js` içinde iki alanı doldur:

```js
const CONFIG = {
  GOOGLE_CSE_ID: "012345678901234567890:abcdefghijk",
  GOOGLE_API_KEY: "AIza...", // kısıtlanmış JSON API anahtarın
  CSE_SCRIPT_URL: "https://cse.google.com/cse.js",
  MAX_DAILY_PROFILE_VIEWS: 10,
  RESULT_LIMIT: 10,
  SEARCH_TIMEOUT_MS: 12000
};
```

JSON modunda istek adresi şu parametreleri taşır:

```text
https://customsearch.googleapis.com/customsearch/v1?key=...&cx=...&q=...&num=10&hl=tr&safe=active
```

`Son 30 gün` seçildiğinde `dateRestrict=m1` eklenir. Günlük kota dolarsa veya anahtar reddedilirse Sinyal Yedek Arama Modu'na geçer; kartlar boş kalmaz.

> **API anahtarı gizliliği:** Tarayıcıda çalışan her anahtar kaynak kodda görünür. Anahtarı mutlaka API ve HTTP referrer kısıtlarıyla sınırla; mümkünse yalnızca test için kullan. JSON API kapanacağı için uzun vadeli planını Element moduna dayandır.

---

## Mod 3 — Yedek Arama Modu (kurulum gerektirmez)

`CONFIG` boşsa ya da Google isteği başarısız olursa Sinyal otomatik olarak Yedek Arama Modu'na geçer:

- Sonuç alanında bilgilendirici bir mesaj ve **"Yedek aramayı Google'da aç"** düğmesi görünür.
- Düğme, derlenmiş Google Dork sorgusunu içeren `https://www.google.com/search?...` adresini **yeni sekmede** açar; kullanıcı tıklamadıkça dış sekme açılmaz.
- **"Komutu kopyala"** düğmesiyle arama komutunu panoya alabilirsin.
- Yedek mod, uygulamanın çalışması için tamamen yeterlidir; yalnızca sonuçlar sitenin içinde kart olarak gösterilmez.

---

## Hızlı kontrol listesi

- [ ] Programmable Search Engine oluşturuldu.
- [ ] `instagram.com`, `x.com`, `twitter.com`, `reddit.com`, `threads.net`, `threads.com` eklendi.
- [ ] Search engine ID (`cx`) kopyalandı.
- [ ] `app.js` içindeki `CONFIG.GOOGLE_CSE_ID` dolduruldu.
- [ ] `CONFIG.GOOGLE_API_KEY` boş bırakıldı.
- [ ] Sayfa yenilenip arama yapıldı; mod etiketi **CSE Element** göründü.
- [ ] Kartlar, kullanıcı adları ve derin bağlantılar kontrol edildi.

---

## Sorun giderme

| Belirti / mod | Olası neden | Çözüm |
|---|---|---|
| Mod etiketi **Yedek Mod**, mesaj "kimlik henüz tanımlanmamış" | `GOOGLE_CSE_ID` boş | Adım 3–4'ü uygula. |
| Mesaj "CONFIG.GOOGLE_CSE_ID geçersiz görünüyor" | `cx` eksik, fazla boşluklu veya bozuk kopyalanmış | Kimliği kontrol panelinden yeniden kopyala. |
| Mod **Yedek Mod**, mesaj "günlük ücretsiz arama kotası doldu" | JSON API kotası veya istek sınırı | Ertesi gün tekrar dene ya da `GOOGLE_API_KEY` alanını boşaltıp Element moduna geç. |
| Mod **Yedek Mod**, mesaj "Custom Search JSON API'ye erişemiyor olabilir" | Projenin JSON API erişimi yok (yeni projeler kapalı) | `GOOGLE_API_KEY` alanını boşalt; Element modunu kullan. |
| Mod **Yedek Mod**, mesaj "API anahtarı reddedildi" | Anahtar kısıtları veya yanlış kopyalama | Anahtar kısıtlarını ve `CONFIG` değerlerini kontrol et ya da API anahtarını boşalt. |
| Mod **Yedek Mod**, mesaj "CSE servisine ulaşılamadı" | Ağ, reklam engelleyici veya tarayıcı engeli | Engellemeyi kaldırıp yeniden dene; `cse.google.com` ve `customsearch.googleapis.com` erişilebilir olmalı. |
| Mod **Yedek Mod**, mesaj "CSE Element betiği yüklenemedi" | `cse.google.com/cse.js` yüklenemedi | Ağ/engelleyici kontrolü yap; sayfayı yenile. |
| Mod **Yedek Mod**, mesaj "CSE Element motoru başlatılamadı" | Motor kimliği veya site ayarları hatalı | `cx` değerini ve motorun **Sites to search** listesini kontrol et. |
| Kart yerine boş durum mesajı | Sonuçlar spam/tekrar filtresine takıldı ya da motor seçili platformu kapsamıyor | Platform alan adlarının motorda ekli olduğundan emin ol; farklı ilgi alanı/zaman filtresi dene. |
| Reklam kutusu boş görünüyor | Google o sorgu için reklam döndürmemiş olabilir | Normaldir; organik sonuçlar Sinyal kartlarında gösterilir. |
| Google "Lütfen robot olmadığınızı doğrulayın" doğrulaması gösteriyor | Aynı ağdan çok sık veya otomatik arama yapılmış | Bir süre bekleyip tekrar dene; normal kullanımda nadiren görülür. Doğrulama ekranı görülürken Sinyal 12 saniye sonra Yedek Arama Modu'na düşer. |

---

## Güvenlik, gizlilik ve sınırlar

- **Sunucu yok:** CSE kimliği ve varsa API anahtarı yalnızca tarayıcıda kullanılır; Sinyal hiçbir veriyi kendi sunucusuna göndermez.
- **API anahtarı herkese açıktır:** Kaynak kodda görünen anahtarı mutlaka API ve HTTP referrer kısıtlarıyla sınırla. Element modunda API anahtarına hiç ihtiyaç yoktur.
- **Günlük 10 profil sınırı istemci tarafındadır:** Sayaç `localStorage` içindeki `sinyal:profile-views:v1` kaydında tutulur. Tarayıcı geliştirici araçlarıyla veya site verileri silinerek aşılabilir; caydırıcı bir topluluk önlemidir, güvenlik kontrolü değildir. Gerçek sunucu tarafı kota için backend gerekir; Sinyal bilinçli olarak sunucusuzdur.
- **Spam filtresi istemci tarafındadır:** Başlık ve özet metninde spam kalıpları bulunan sonuçlar gizlenir, aynı kullanıcı adına ait tekrarların en güncel olanı bırakılır. Bu filtre yanlış pozitif/negatif üretebilir; her profili kaynak platformda doğrula.
- **Google koşulları:** Element API kullanımında Google'ın Programmable Search Engine koşulları ve reklam/çerez davranışı geçerlidir. Sinyal, Google'ın organik sonuç listesini kendi kartlarıyla değiştirir; reklam alanını gizlemez.
- **Kazıma yok:** Sinyal Google'dan yalnızca arama sonucu meta verisi (başlık, bağlantı, özet) alır; profil sayfalarını kazımaz, kullanıcı hesaplarına erişmez.

---

## Kaynaklar

- Programmable Search Engine kontrol paneli: <https://programmablesearchengine.google.com/controlpanel/create>
- Programmable Search Element Control API: <https://developers.google.com/custom-search/docs/element>
- Custom Search JSON API genel bakış (kullanım dışı kalma bildirimi): <https://developers.google.com/custom-search/v1/overview>
- Programmable Search Engine yardım merkezi: <https://support.google.com/programmable-search>
