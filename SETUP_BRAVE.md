# Sinyal 3.2 — Brave Search Worker Kurulum Rehberi

Sinyal 3.2 hibrit arama kullanır: mevcut **Google CSE Element widget'ı** korunur, yanına **Brave Search API** eklenir. Brave API anahtarı istemciye hiçbir zaman girmez. GitHub Pages bir sunucu çalıştıramadığı için Brave istekleri tek dosyalık ücretsiz bir **Cloudflare Worker** köprüsü üzerinden gider.

```
Tarayıcı (www.androforge.online)
   │  GET https://sinyal-brave.arasmelih35.workers.dev/search?q=...&count=20&country=tr...
   ▼
Cloudflare Worker (cloudflare-worker.js)
   │  GET https://api.search.brave.com/res/v1/web/search
   │  X-Subscription-Token: <BRAVE_API_KEY — Worker secret>
   ▼
Brave Search API → sadeleştirilmiş JSON → Sinyal kartları
```

> **Bu depodaki durum:** Worker [`cloudflare-worker.js`](cloudflare-worker.js) koduyla Cloudflare'e deploy edildi; canlıdaki köprü **`https://sinyal-brave.arasmelih35.workers.dev`**. `app.js` içindeki `CONFIG.BRAVE_PROXY_URL` bu adrese ayarlıdır. Alan boşaltılırsa Sinyal yalnızca Google CSE ile çalışır ve hiçbir hata vermez.

---

## 1. Brave Search API anahtarı

1. Brave Search API hesabında bir **Subscription token** oluştur (Google CSE'nin aksine Brave bu anahtarı ister).
2. Anahtarı yalnızca Cloudflare paneline yapıştır; `app.js`, `index.html`, README veya depodaki hiçbir dosyaya yazma.
3. Anahtar yanlışlıkla paylaşılırsa Brave panelinden iptal et ve Worker'daki `BRAVE_API_KEY` değerini güncelle.

## 2. Worker'ı oluştur (Dashboard — önerilen)

1. <https://dash.cloudflare.com/> adresine giriş yap.
2. **Workers & Pages → Create → Create Worker** yolunu izle.
3. İsim olarak `sinyal-brave` yaz ve **Deploy** düğmesine bas.
4. **Edit code** düğmesine bas, editördeki içeriği sil ve `cloudflare-worker.js` dosyasının **tamamını** yapıştır.
5. **Deploy** düğmesine bas. Worker adresin şuna benzer olur:
   ```text
   https://sinyal-brave.<hesap-alt-alan-adin>.workers.dev
   ```
6. **Settings → Variables and Secrets → Add**:
   - Type: **Secret**
   - Name: `BRAVE_API_KEY`
   - Value: Brave Search API anahtarın
7. (İsteğe bağlı) Yalnızca kendi alan adından izin vermek için `ALLOWED_ORIGINS` adında bir **plaintext** değişken ekleyebilirsin; varsayılan izin listesinde `https://www.androforge.online` ve `https://androforge.online` zaten vardır.

> **Wrangler kullananlar için:** `wrangler deploy cloudflare-worker.js --name sinyal-brave --compatibility-date 2026-12-19` komutuyla yayınla, ardından `wrangler secret put BRAVE_API_KEY` ile anahtarı gizli değişken olarak ekle.

## 3. Worker'ı doğrula

```bash
curl -s "https://sinyal-brave.arasmelih35.workers.dev/health"
# {"ok":true,"service":"sinyal-brave-proxy","version":"1.0.0","configured":true}

curl -s "https://sinyal-brave.arasmelih35.workers.dev/search?q=%23sinyal%20izmir%20kahve&count=5"
# {"type":"search","query":{"original":"#sinyal izmir kahve"},"web":{"results":[...]}}
```

`configured` `false` dönüyorsa `BRAVE_API_KEY` gizli değişkeni eklenmemiş veya adı farklı yazılmıştır.

## 4. Adresi `app.js` içine yaz

`app.js` dosyasının başındaki `CONFIG`:

```js
const CONFIG = {
  GOOGLE_CSE_ID: "4538487a101944674",
  BRAVE_PROXY_URL: "https://sinyal-brave.arasmelih35.workers.dev",
  MAX_DAILY_PROFILE_VIEWS: 10,
  SEARCH_TIMEOUT_MS: 12000,
  BRAVE_TIMEOUT_MS: 8000,
  BRAVE_RESULT_COUNT: 20,
  HYBRID_GRACE_MS: 3000
};
```

- Adres `https://` ile başlamalıdır.
- Sondaki `/` fark etmez; `app.js` adresi `URL` ile normalize eder.
- Değer boş dize ise Brave kaynağı devre dışıdır (yalnızca Google CSE).
- Değeri GitHub'da düzenleyip `main` dalına gönder (Pages 1–2 dakika içinde derler).

## 5. Uçtan uca test

1. <https://www.androforge.online/> adresini aç (veya `python -m http.server 8080` ile yerel kopyayı).
2. Geliştirici araçları → **Network** sekmesinde `sinyal-brave.arasmelih35.workers.dev/search?q=...` isteğini gör.
3. **Console**'da:
   ```js
   window.Sinyal.version                    // "3.2.0"
   window.Sinyal.getConfiguredMode()        // "hybrid"
   window.Sinyal.buildBraveRequestUrl({ platform: "all", city: "izmir", interest: "kahve", time: "all" }, "full")
   ```
4. Bir arama yap. Sonuçta mod etiketi **Hibrit arama** (iki kaynak da sonuç verdiyse), **Google CSE** veya **Brave Search** görünür.
5. Sonuç yoksa merdivenin otomatik genişlediğini ve üstte şu notlardan birini gördüğünü doğrula:
   - `Tam eşleşme bulunamadı, şehrindeki diğer aktif sinyaller listeleniyor`
   - `Bölgende henüz yeni sinyal yok, Türkiye genelindeki aktif sinyaller gösteriliyor`

### İsteğe bağlı: Yerel sahte Worker ile deneme

`cloudflare-worker.js` dosyasını düzenlemeye gerek yoktur. Yerelde `http://127.0.0.1:<port>` adresine CORS başlıklı bir köprü kurup `CONFIG.BRAVE_PROXY_URL` değerini geçici olarak bu adrese çevirebilirsin; Worker'ın izin listesi `localhost` ve `127.0.0.1` kaynaklarını zaten kabul eder.

## 6. İstek parametreleri

| Parametre | Varsayılan | Sınır / not |
|---|---|---|
| `q` | — (zorunlu) | En fazla 400 karakter. `app.js` tırnaksız sorguyu ve `site:` öneklerini aynen gönderir. |
| `count` | `20` | 1–20 arası; Worker 20'yi aşamaz. |
| `offset` | `0` | 0–9 arası; sayfalama gerekirse. |
| `country` | `tr` | 2 harfli ülke kodu. |
| `search_lang` | `tr` | 2–3 harfli dil kodu. |
| `ui_lang` | `tr-TR` | Dil-ülke kodu. |
| `safesearch` | `moderate` | `off`, `moderate`, `strict`. |
| `freshness` | — | `pd`, `pw`, `pm`, `py`. Sinyal `Son 30 gün` seçiliyken `pm` gönderir. |

Worker Brave'e her zaman `text_decorations=false` gönderir ve yanıttan yalnızca `title`, `url`, `description`, `page_age`, `age` alanlarını istemciye döndürür.

## 7. Hata kodları

| HTTP | `error` | Anlamı | Çözüm |
|---|---|---|---|
| 400 | `missing_query` / `query_too_long` | `q` yok veya 400 karakterden uzun | İstemci sorgusunu kontrol et. |
| 403 | `origin_not_allowed` | İstek başka bir tarayıcı kaynağından geldi | Sitenin adresini `ALLOWED_ORIGINS` değişkenine ekle. |
| 405 | `method_not_allowed` | GET dışı istek | Yalnızca GET/OPTIONS kullan. |
| 429 | `brave_rate_limited` | Brave kotası doldu | Brave planını/kotasını kontrol et; Sinyal o arama için Brave'i devre dışı bırakır, Google ile devam eder. |
| 500 | `brave_key_missing` | `BRAVE_API_KEY` secret'ı yok | Cloudflare → Settings → Variables and Secrets → Secret ekle. |
| 502 | `brave_unreachable` / `brave_upstream_error` / `brave_invalid_json` | Brave'e ulaşılamadı veya hata döndü | `upstream_status` alanına bak; anahtar geçerliliğini ve Brave durum sayfasını kontrol et. |

## 8. Güvenlik ve maliyet notları

- **Anahtar istemcide yoktur.** `app.js` yalnızca Worker adresini bilir; `BRAVE_API_KEY` yalnızca Cloudflare'in gizli ortam değişkenidir. Tarayıcı kaynak kodu incelese bile anahtarı göremez.
- **CORS izin listesi:** Varsayılan olarak yalnızca `https://www.androforge.online`, `https://androforge.online` ve yerel geliştirme adresleri (`http://localhost:*`, `http://127.0.0.1:*`) kabul edilir. `Origin` başlığı göndermeyen araçlar (curl gibi) engellenmez; bu yüzden Worker adresini gizli bilgi sayma, yalnızca kötüye kullanımı zorlaştıran bir önlem olarak gör.
- **Kota:** Her kullanıcı araması Basamak 1'de 1 Brave istek yapar. Sonuç yoksa Basamak 2 ve 3'te birer istek daha gidebilir; yani bir arama en fazla 3 Brave isteği harcar. Brave sonucu geldiğinde Google CSE için en fazla `HYBRID_GRACE_MS` (varsayılan 3000 ms) beklenir; Google robot doğrulamasına takılsa bile kartlar yaklaşık 3–4 saniyede görünür. Cloudflare Workers ve Brave planlarının güncel günlük kotalarını kendi panellerinden takip et.
- **Gizlilik:** Arama sorgusu Worker üzerinden Brave'e iletilir; Worker IP adresini veya kullanıcı kimliğini loglamaz. Brave'in kendi gizlilik koşulları geçerlidir.
- **Anahtar rotasyonu:** Anahtar paylaşılırsa Brave panelinden iptal et, Cloudflare'de yeni `BRAVE_API_KEY` değerini kaydet; kodda değişiklik gerekmez.

## 9. Hızlı kontrol listesi

- [ ] Cloudflare Worker oluşturuldu ve `cloudflare-worker.js` yapıştırıldı.
- [ ] `BRAVE_API_KEY` **Secret** olarak eklendi.
- [ ] `/health` → `configured: true` döndü.
- [ ] `CONFIG.BRAVE_PROXY_URL` Worker adresine güncellendi ve `main` dalına gönderildi.
- [ ] Canlıda arama yapıldı; Network'te Worker isteği 200 döndü.
- [ ] Mod etiketi **Hibrit arama** / **Brave Search** göründü.
- [ ] Merdiven notları (Basamak 2/3) gerektiğinde görünüyor.
