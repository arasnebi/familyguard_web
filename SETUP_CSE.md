# Sinyal 3.0 — Google Custom Search JSON API Kurulum Rehberi

Sinyal, aramaları doğrudan **Google Custom Search JSON API** üzerinden yapar:

```text
GET https://customsearch.googleapis.com/customsearch/v1?key=...&cx=...&q=...
```

HTML Element widget'ı (`gcse-searchresults-only`), `cse.js` betiği veya `window.__gcse` köprüsü kullanılmaz. Dönen `items` dizisi mevcut **"Yakalanan Sinyaller"** kartlarına basılır.

> **Bu depodaki durum:** `app.js` içindeki `CONFIG.GOOGLE_CSE_ID` (`4538487a101944674`) ve `CONFIG.GOOGLE_API_KEY` dolu gelir. `index.html` içinde değiştirilecek bir arama betiği ya da widget kabı yoktur.
>
> **Canlı deneme notu:** Bu anahtarla yapılan doğrudan API isteği `HTTP 403 PERMISSION_DENIED — "Permission denied on the service."` (`ACCESS_DENIED`, `customsearch.googleapis.com`) döndü. Anahtar biçimsel olarak geçerlidir (geçersiz anahtar `400 API_KEY_INVALID` veriyor); sorun anahtarın kendisi değil, **Google Cloud projesinin Custom Search JSON API'ye erişim yetkisidir**. Google, Custom Search JSON API'yi **20 Ocak 2026'da yeni müşterilere kapattı** ve **1 Ocak 2027'de kullanımdan kaldıracak**. Proje eski bir müşteri değilse API etkinleştirilse bile istek `403` ile reddedilir ve Sinyal "Arama servisine erişilemedi." panelini gösterir.

---

## Nasıl çalışır?

1. Arama butonuna basıldığında `app.js` içindeki `buildApiRequestUrl(criteria)` isteği derler:

   | Parametre | Değer | Açıklama |
   |---|---|---|
   | `key` | `CONFIG.GOOGLE_API_KEY` | Google Cloud API anahtarı |
   | `cx` | `CONFIG.GOOGLE_CSE_ID` | Programmable Search Engine kimliği |
   | `q` | `buildSearchQuery(criteria)` | Platform + şehir + ilgi alanı sorgusu (`site:` operatörleri dâhil) |
   | `num` | `10` | Sayfa başına sonuç (JSON API üst sınırı) |
   | `hl` | `tr` | Arayüz dili |
   | `safe` | `active` | SafeSearch açık |
   | `dateRestrict` | `d30` | Yalnızca `Son 30 gün` seçildiğinde eklenir |

2. İstek `fetch()` ile yapılır: `credentials: "omit"`, `cache: "no-store"`, `Accept: application/json`. `CONFIG.SEARCH_TIMEOUT_MS` (varsayılan 12 saniye) dolunca istek `AbortController` ile iptal edilir.
3. Başarılı yanıtta `items` dizisi `mapApiItems()` ile `{ title, url, snippet, timestamp }` listesine çevrilir; spam/tekrar filtreleri ve karıştırma `processResults()` hattından geçer. URL, JSON API'nin `link` alanından çözülür.
4. Sonuç yoksa (HTTP 200, `items` yok) Sinyal'in kendi koyu boş durum paneli "Bu frekansta sinyal bulunamadı." gösterilir.
5. Hata durumları `classifyApiFailure()` ile sınıflandırılır:

   | Koşul | Panel başlığı |
   |---|---|
   | HTTP 403 `dailyLimitExceeded`, `quotaExceeded`, `RESOURCE_EXHAUSTED` (günlük kota) | **Google arama kotası doldu.** |
   | HTTP 429 veya `rateLimitExceeded` / `userRateLimitExceeded` (hız sınırı) | **Arama hızı sınırı aşıldı.** |
   | HTTP 400 / 401 / 403 / 404 (`keyInvalid`, `ipRefererBlocked`, `PERMISSION_DENIED` vb.) | **Arama servisine erişilemedi.** |
   | `CONFIG.GOOGLE_CSE_ID` veya `CONFIG.GOOGLE_API_KEY` boş ya da biçimi hatalı | **Arama yapılandırması eksik.** |
   | İstek 12 saniyede tamamlanmaz | **Sonuçlar şu an alınamadı.** (zaman aşımı) |
   | Ağ hatası | **Sonuçlar şu an alınamadı.** (ulaşılamadı) |

6. Kota panelinde "Kota Pasifik saatiyle gece yarısı sıfırlanır" açıklaması ve **"Aynı aramayı Google'da aç"** bağlantısı bulunur.

---

## Adım 1 — Programmable Search Engine oluştur

1. Tarayıcıdan şu adrese git:
   <https://programmablesearchengine.google.com/controlpanel/create>
2. Google hesabınla giriş yap.
3. **Search engine name** alanına `Sinyal` yaz (istediğin adı verebilirsin).
4. **What to search** bölümünde **Sites to search** seçeneğini işaretle.

## Adım 2 — Aranacak siteleri ekle

**Sites to search** listesine şu alan adlarını ekle:

- `instagram.com`
- `x.com`
- `twitter.com`
- `reddit.com`
- `threads.net`
- `threads.com`
- `tiktok.com`
- `facebook.com`
- `t.me`
- `youtube.com`

> **Not:** Yeni Programmable Search Engine'lerde "Search the entire web" seçeneği yoktur; en fazla 50 alan adı eklenebilir. Listede olmayan bir platformdan sonuç gelmez.

## Adım 3 — Search Engine ID (cx) kopyala

Motoru oluşturduktan sonra **Overview** (veya **Setup**) sayfasındaki **Search engine ID** alanındaki değeri kopyala. Kimlik 16–20 karakterlik bir dize ya da `012345678901234567890:abcdefghijk` biçiminde olabilir.

## Adım 4 — Custom Search API'yi etkinleştir ve API anahtarı oluştur

1. <https://console.cloud.google.com/> adresinde arama motorunu oluşturduğun Google hesabıyla giriş yap.
2. Üstteki proje seçicisinden ilgili projeyi seç (yoksa yeni bir proje oluştur).
3. **APIs & Services → Library** bölümünden **Custom Search API**'yi bul ve **Enable** de.
   - API etkinleştirilemiyor ya da istek `403 PERMISSION_DENIED` dönüyorsa proje Custom Search JSON API'ye erişemiyor olabilir; bkz. yukarıdaki canlı deneme notu.
4. **APIs & Services → Credentials → Create credentials → API key** ile yeni anahtar oluştur ve kopyala.
5. Anahtarı kısıtla (zorunlu değil, güçlü öneri):
   - **API restrictions → Restrict key → Custom Search API**
   - **Application restrictions → Websites (HTTP referrers)** listesine şunları ekle:
     - `https://www.androforge.online/*`
     - `https://androforge.online/*`
     - yerel test için `http://localhost:8080/*`

## Adım 5 — Değerleri app.js içindeki CONFIG alanına yaz

```js
const CONFIG = {
  GOOGLE_CSE_ID: "4538487a101944674",
  GOOGLE_API_KEY: "YENI_API_ANAHTARI",
  MAX_DAILY_PROFILE_VIEWS: 10,
  SEARCH_TIMEOUT_MS: 12000
};
```

- `index.html` içinde güncellenecek bir `cx` ya da betik satırı yoktur; tüm arama ayarları `app.js` içindedir.
- İstersen `SEARCH_TIMEOUT_MS` değerini 4000–30000 ms arasında değiştirebilirsin.
- Dosyayı kaydet ve `main` dalına gönder; GitHub Pages 1–2 dakika içinde yeniden derler.

## Adım 6 — Test et

1. Siteni yerelde veya canlıda aç:
   - Yerel: `python -m http.server 8080` → <http://localhost:8080>
   - Canlı: <https://www.androforge.online/>
2. Şehir ve/veya ilgi alanı girip **Sinyalleri Yakala** düğmesine bas.
3. Sonuç alanında:
   - Mod etiketinin **Google JSON API** göründüğünü,
   - Önce "Sinyaller taranıyor…" iskelet kartlarının çıktığını,
   - Ardından platform rozetli, `@kullanıcıadı` çıkarımlı ve `#sinyal` vurgulu profil kartlarının listelendiğini kontrol et.
4. Yeni bir profilde **Profili Aç / Mesaj At** düğmesine basıp profilin yeni sekmede açıldığını doğrula.
5. Tarayıcı konsolunda kontrol et:

   ```js
   window.Sinyal.version                          // "3.0.0"
   window.Sinyal.CONFIG.GOOGLE_CSE_ID             // "4538487a101944674"
   typeof window.Sinyal.CONFIG.GOOGLE_API_KEY     // "string"
   window.Sinyal.buildApiRequestUrl({ city: "izmir", interest: "kahve", platform: "all", time: "all" })
   // https://customsearch.googleapis.com/customsearch/v1?key=...&cx=...&q=...
   ```

> **Reklam/izleme engelleyicileri:** `customsearch.googleapis.com` isteğini engelleyebilir. Bu durumda sonuç alanında "Sonuçlar şu an alınamadı." mesajı görünür.

### JSON API ile ilgili notlar

- Arama sorgusuna seçilen platforma göre `site:` operatörleri eklenir. Motorun **Sites to search** listesinde o alan adı yoksa o platformdan sonuç gelmez.
- `Son 30 gün` seçildiğinde JSON API isteğine `dateRestrict=d30`, dış Google bağlantısına `&tbs=qdr:m` eklenir.
- Günlük ücretsiz kota (mevcut müşteriler için 100 sorgu/gün) tüm ziyaretçilerle paylaşılır. Kota dolunca herkese "Google arama kotası doldu." paneli gösterilir; kota Pasifik saatiyle gece yarısı sıfırlanır.
- API anahtarı statik sayfada herkese açıktır. Anahtarı yalnızca bu siteye HTTP referrer kısıtıyla sınırla; paylaşılmışsa veya sızmışsa Google Cloud Console'dan iptal edip yenisini oluştur.
- Google, Custom Search JSON API'yi 20 Ocak 2026'dan itibaren yeni müşterilere kapatmıştır ve 1 Ocak 2027'de kullanımdan kaldıracaktır.

---

## Hızlı kontrol listesi

- [ ] Programmable Search Engine oluşturuldu.
- [ ] `instagram.com`, `x.com`, `twitter.com`, `reddit.com`, `threads.net`, `threads.com`, `tiktok.com`, `facebook.com`, `t.me`, `youtube.com` eklendi.
- [ ] Search engine ID (`cx`) kopyalandı.
- [ ] Google Cloud projesinde **Custom Search API** etkinleştirildi.
- [ ] API anahtarı oluşturuldu; HTTP referrer + API kısıtları uygulandı.
- [ ] `app.js` içindeki `CONFIG.GOOGLE_CSE_ID` ve `CONFIG.GOOGLE_API_KEY` güncellendi.
- [ ] Sayfa yenilenip arama yapıldı; mod etiketi **Google JSON API** göründü.
- [ ] Kartlar, kullanıcı adları ve derin bağlantılar kontrol edildi.
- [ ] (İsteğe bağlı) `window.Sinyal.classifyApiFailure(403, { error: { errors: [{ reason: "dailyLimitExceeded" }] } })` → `"quota"` döndüğü kontrol edildi.

---

## Sorun giderme

| Belirti | Olası neden | Çözüm |
|---|---|---|
| Panel: **Arama servisine erişilemedi.** | HTTP 400/401/403: `API_KEY_INVALID` (yanlış anahtar), `API_KEY_HTTP_REFERRER_BLOCKED` (referer kısıtı), `PERMISSION_DENIED` (projenin Custom Search JSON API erişimi yok / API etkin değil) | Anahtarı ve `cx` değerini kontrol et; anahtar kısıtlarına site adresini ekle; Google Cloud Console'da Custom Search API'yi etkinleştir. `403 Permission denied on the service.` sürüyorsa proje API'ye erişemiyor olabilir (API yeni müşterilere kapalı). |
| Panel: **Google arama kotası doldu.** | Günlük sorgu kotası doldu (tüm ziyaretçiler ortak) | Kota Pasifik saatiyle gece yarısı sıfırlanır; paneldeki "Aynı aramayı Google'da aç" bağlantısını kullan veya yarın tekrar dene. |
| Panel: **Arama hızı sınırı aşıldı.** | Kısa sürede çok istek (HTTP 429 / `rateLimitExceeded`) | Birkaç saniye bekleyip tekrar dene. |
| Panel: **Arama yapılandırması eksik.** | `GOOGLE_CSE_ID` veya `GOOGLE_API_KEY` boş ya da biçimi hatalı | `app.js` içindeki `CONFIG` değerlerini kontrol et; anahtar `AIza` ile başlayan 39 karakterlik bir dizedir. |
| Panel: **Sonuçlar şu an alınamadı.** (zaman aşımı / ağ) | İstek 12 saniyede tamamlanmadı veya `customsearch.googleapis.com` adresine ulaşılamadı | Bağlantıyı, güvenlik duvarını veya reklam engelleyiciyi kontrol et; birkaç saniye sonra tekrar dene. |
| Mod etiketi **Google JSON API** ama "Bu frekansta sinyal bulunamadı." | Sonuçlar spam/tekrar filtresine takıldı ya da motor seçili platformu kapsamıyor | Platform alan adlarının motorda ekli olduğundan emin ol; farklı ilgi alanı/zaman filtresi dene. |
| Kartlar hiç gelmiyor, konsolda hata yok | `index.html` içindeki `id="results-grid"` veya `app.js` betiği eksik/bozuk olabilir | `index.html` içinde `<script src="app.js" defer></script>` satırının durduğunu doğrula. |

---

## Güvenlik, gizlilik ve sınırlar

- **Sunucu yok:** API anahtarı yalnızca tarayıcıda kullanılır; Sinyal hiçbir veriyi kendi sunucusuna göndermez.
- **API anahtarı herkese açıktır:** Statik sitede anahtar kaynak kodda görünür. Google Cloud Console'da **Custom Search API** + **HTTP referrer** kısıtı uygula; anahtarı paylaşma, sızarsa iptal et.
- **Çerez yok:** JSON API isteği `credentials: "omit"` ile yapılır; Sinyal Google'a çerez göndermez.
- **Günlük 10 profil sınırı istemci tarafındadır:** Sayaç `localStorage` içindeki `sinyal:profile-views:v1` kaydında tutulur. Tarayıcı geliştirici araçlarıyla veya site verileri silinerek aşılabilir; caydırıcı bir topluluk önlemidir, güvenlik kontrolü değildir.
- **Spam filtresi istemci tarafındadır:** Başlık ve özet metninde spam kalıpları bulunan sonuçlar gizlenir, aynı kullanıcı adına ait tekrarların en güncel olanı bırakılır.
- **Google koşulları:** Custom Search JSON API kullanımında Google API Hizmet Şartları ve Programmable Search Engine koşulları geçerlidir.
- **Servis ömrü:** Google Custom Search JSON API 20 Ocak 2026'dan beri yeni müşterilere kapalıdır ve 1 Ocak 2027'de kullanımdan kalkacaktır.

---

## Kaynaklar

- Custom Search JSON API genel bakış: <https://developers.google.com/custom-search/v1/overview>
- `cse.list` referansı: <https://developers.google.com/custom-search/v1/reference/rest/v1/cse/list>
- Programmable Search Engine kontrol paneli: <https://programmablesearchengine.google.com/controlpanel/create>
- API anahtarlarını kısıtlama: <https://cloud.google.com/docs/authentication/api-keys>
