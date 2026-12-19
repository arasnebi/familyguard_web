# Sinyal 3.2 — Google CSE Kurulum Rehberi

Sinyal, hibrit aramanın bir ayağı olarak Google Programmable Search Engine'in ücretsiz **HTML Element** widget'ını (`gcse-searchresults-only`) kullanır. Google tarafında API anahtarı, JSON API veya ücretli servis gerekmez. İkinci kaynak Brave Search API'dir; kurulumu için bkz. [SETUP_BRAVE.md](SETUP_BRAVE.md).

> **Bu depodaki durum:** `index.html` içindeki `cse.js` betiği ve `gcse-searchresults-only` widget'ı `cx=4538487a101944674` ile, `app.js` içindeki `CONFIG.GOOGLE_CSE_ID` alanı da aynı değerle doludur. Bu rehber yalnızca motoru değiştirmek veya sıfırdan kimlik oluşturmak istersen gerekir.

---

## Nasıl çalışır?

1. `index.html` içinde Google CSE betiği yüklenir:
   ```html
   <script async src="https://cse.google.com/cse.js?cx=4538487a101944674"></script>
   ```
2. Sonuç alanında widget kabı bulunur:
   ```html
   <div class="gcse-searchresults-only" id="sinyal-cse-results"
        data-gname="sinyal-results" data-linkTarget="_blank"
        data-safeSearch="active" data-resultSetSize="10"
        data-overlayResults="false"></div>
   ```
3. `index.html` içindeki küçük `window.__gcse.searchCallbacks` köprüsü, widget'ın `starting`, `ready` ve `rendered` callback'lerini `app.js` fonksiyonlarına iletir.
4. Arama butonuna basıldığında `app.js` şunu çağırır:
   ```js
   google.search.cse.element.getElement("sinyal-results").execute(sorgu);
   ```
5. Widget'ın `ready` callback'i sonuçların hazır olduğunu bildirir ve `false` döndürür. Böylece Google, varsayılan sonuç listesini gizli kabın DOM'una çizer. Hemen ardından gelen `rendered` callback'i bu sonuç düğümlerini (`div.gsc-webResult.gsc-result` içindeki `a.gs-title`, `data-ctorig`/`href`, `.gs-snippet`) `app.js` içindeki `handleElementRendered` fonksiyonuna verir; Sinyal bunları ham sonuç havuzuna aktarır ve Brave sonuçlarıyla birleştirip **"Yakalanan Sinyaller"** kartlarına dönüştürür. Widget kabı CSS ile görünmez tutulur (`.cse-shell`, 1×1 px kırpık kap): Google'ın overlay paneli, beyaz modal perdesi, sekmeleri, sayfalama bağlantıları ve reklam alanı sayfada hiç görünmez. `rendered` callback'i gelmezse 1500 ms'lik güvenlik ağı devreye girer; önce gizli DOM taranır, orada da sonuç yoksa callback yükü son çare olarak kullanılır. Google'ın Element betiği widget div'ini aynı `id` ile yeni bir düğümle değiştirebildiğinden `app.js` kabı her seferinde canlı DOM'dan çözer (`getCseResultsHost`).
6. Sinyal aramayı üç basamaklı merdivenle çalıştırır (`#sinyal şehir ilgi` → `#sinyal şehir` → `#sinyal`); her basamakta Google CSE ve (yapılandırılmışsa) Brave paralel çağrılır. Google bu basamakta 12 saniye içinde yanıt vermezse veya hata verirse yalnızca o arama için devre dışı kalır; Brave yanıt veriyorsa sonuçlar yine gösterilir. Hiçbir kaynak yanıt vermezse "Sonuçlar şu an alınamadı." mesajı görünür. Google robot doğrulaması döndürdüyse bu yanıt gizli widget kabında kalır; kullanıcıya Google'ın doğrulama metni gösterilmez.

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

## Adım 4 — Kimliği projeye yaz

İki yerde aynı `cx` değeri bulunmalıdır:

1. `index.html` içindeki betik satırı:
   ```html
   <script async src="https://cse.google.com/cse.js?cx=YENI_CX"></script>
   ```
2. `app.js` içindeki `CONFIG` nesnesi:
   ```js
   const CONFIG = {
     GOOGLE_CSE_ID: "YENI_CX",
     BRAVE_PROXY_URL: "https://sinyal-brave.arasmelih35.workers.dev", // Cloudflare Worker köprüsü (SETUP_BRAVE.md); boşsa yalnızca Google
     MAX_DAILY_PROFILE_VIEWS: 10,
     SEARCH_TIMEOUT_MS: 12000,
     BRAVE_TIMEOUT_MS: 8000,
     BRAVE_RESULT_COUNT: 20,
     HYBRID_GRACE_MS: 3000
   };
   ```

Dosyayı kaydet. GitHub Pages kullanıyorsan değişikliği `main` dalına gönder; Pages 1–2 dakika içinde yeniden derler.

## Adım 5 — Test et

1. Siteni yerelde veya canlıda aç:
   - Yerel: `python -m http.server 8080` → <http://localhost:8080>
   - Canlı: <https://www.androforge.online/>
2. Şehir ve/veya ilgi alanı girip **Sinyalleri Yakala** düğmesine bas.
3. Sonuç alanında:
   - Mod etiketinin **Google CSE** (Worker adresi girildiyse **Brave Search** veya **Hibrit arama**) göründüğünü,
   - Önce "Sinyaller taranıyor…" iskelet kartlarının çıktığını,
   - Ardından platform rozetli, `@kullanıcıadı` çıkarımlı ve `#sinyal` vurgulu profil kartlarının listelendiğini kontrol et.
4. Yeni bir profilde **Profili Aç / Mesaj At** düğmesine basıp profilin yeni sekmede açıldığını doğrula.
5. İstersen tarayıcı konsolunda şunu çalıştır:
   ```js
   window.Sinyal.getCseElement()   // null dönmemeli
   ```

> **Reklam/izleme engelleyicileri:** `cse.google.com` betiğini veya isteklerini engelleyebilir. Bu durumda widget hiç yüklenmez ve sonuç alanında "Sonuçlar şu an alınamadı." mesajı görünür. Test ederken engelleyiciyi geçici olarak kapatmayı dene.

### Widget ile ilgili notlar

- Widget yalnızca veri kaynağıdır: `gcse-searchresults-only` kabı CSS ile görünmez yapılır, `data-overlayResults="false"` ile Google'ın overlay düzeni kapatılır. Google'ın sekmeleri, sayfalama bağlantıları, reklam alanı ve olası doğrulama mesajı sayfada görünmez.
- Sonuçlar `rendered` callback'inin bu aramaya ait verdiği DOM düğümlerinden okunur; kapta önceki aramadan kalmış olabilecek eski düğümlere bakılmaz. Sonuç yoksa gizli kapta `.gs-no-results-result` görünür veya düğüm listesi boş gelir; Sinyal bir üst basamağa geçer (şehir genişletme, sonra Türkiye geneli). Tüm basamaklar tükenirse nötr "Şu an listelenecek sinyal yok." paneli gösterilir.
- Arama sorgusuna seçilen platforma göre `site:` operatörleri eklenir; sorgular tırnaksızdır. Motorun **Sites to search** listesinde o alan adı yoksa o platformdan sonuç gelmez.
- `Son 30 gün` seçildiğinde widget sorgusuna `after:YYYY-MM-DD` eklenir.
- Google bazı ağlardan kısa süreli "Lütfen robot olmadığınızı doğrulayın." doğrulaması isteyebilir. Bu yanıt gizli widget kabında kalır; Google 12 saniye içinde sonuç veremezse o arama için devre dışı kalır. Brave köprüsü yapılandırılmışsa sonuçlar Brave'den gelmeye devam eder; hiçbir kaynak yanıt vermezse "Sonuçlar şu an alınamadı." mesajı görünür. Birkaç saniye bekleyip tekrar denemek genelde yeterlidir.

---

## Hızlı kontrol listesi

- [ ] Programmable Search Engine oluşturuldu.
- [ ] `instagram.com`, `x.com`, `twitter.com`, `reddit.com`, `threads.net`, `threads.com`, `tiktok.com`, `facebook.com`, `t.me`, `youtube.com` eklendi.
- [ ] Search engine ID (`cx`) kopyalandı.
- [ ] `index.html` içindeki `cse.js` bağlantısındaki `cx` güncellendi.
- [ ] `app.js` içindeki `CONFIG.GOOGLE_CSE_ID` güncellendi.
- [ ] Sayfa yenilenip arama yapıldı; mod etiketi **Google CSE** göründü.
- [ ] `window.Sinyal.readRenderedResults()` gizli kaptaki sonuç düğümlerini döndürdü.
- [ ] Kartlar, kullanıcı adları ve derin bağlantılar kontrol edildi.

---

## Sorun giderme

| Belirti | Olası neden | Çözüm |
|---|---|---|
| Sonuç alanında "Sonuçlar şu an alınamadı." | `cse.js` yüklenemedi veya widget 12 saniye içinde yanıt vermedi | `cse.google.com` engelini kaldır (reklam/izleme engelleyici, kurumsal güvenlik duvarı); sayfayı yenile. |
| Arama "Sonuçlar şu an alınamadı." ile bitiyor | Aynı ağdan çok sık veya otomatik arama yapılmış olabilir (Google robot doğrulaması) | Bir süre bekleyip tekrar dene; normal kullanımda nadiren görülür. |
| Mod etiketi **Google CSE** ama "Şu an listelenecek sinyal yok." | Üç merdiven basamağında da geçerli sonuç yok; sonuçlar spam/tekrar filtresine takılmış ya da motor seçili platformu kapsamıyor olabilir | Platform alan adlarının motorda ekli olduğundan emin ol; Brave köprüsünü yapılandır veya farklı zaman filtresi dene. |
| Kartlar hiç gelmiyor, konsolda hata yok | `index.html` içindeki `data-gname` silinmiş veya değişmiş olabilir | Widget div'inde `class="gcse-searchresults-only"` ve `data-gname="sinyal-results"` olmalı; `CONFIG.GOOGLE_CSE_ID` ile `cx` aynı olmalı. |
| Kartlar gelmiyor ama `window.Sinyal.readRenderedResults()` düğüm döndürüyor | `rendered` callback'i bu aramaya ait düğümleri iletmemiş olabilir | Sayfayı yenile; sorun sürerse gizli kaptaki DOM yapısını (`a.gs-title`, `.gs-snippet`) kontrol et. Güvenlik ağı 1500 ms sonra callback yükünü yine de kullanır. |
| Widget'a ait Google paneli hiç görünmüyor | Tasarım gereği: widget yalnızca veri kaynağıdır | Normaldir; sonuçlar Sinyal kartlarında ve boş durum panelinde gösterilir. |
| `window.Sinyal.getCseElement()` `null` dönüyor | CSE betiği yüklenmedi veya widget otomatik başlatılmadı | Ağ/engelleyici kontrolü yap; `index.html` içindeki `cse.js` script etiketinin durduğunu doğrula. |

---

## Güvenlik, gizlilik ve sınırlar

- **Sunucu yok:** CSE kimliği yalnızca tarayıcıda kullanılır; Sinyal hiçbir veriyi kendi sunucusuna göndermez.
- **Google tarafında API anahtarı yok:** Google CSE için JSON API veya API anahtarı kullanılmaz; yalnızca herkese açık `cx` değeri tarayıcıya gider. Brave API anahtarı istemciye hiç girmez; yalnızca Cloudflare Worker'da gizli değişken olarak durur.
- **Günlük 10 profil sınırı istemci tarafındadır:** Sayaç `localStorage` içindeki `sinyal:profile-views:v1` kaydında tutulur. Tarayıcı geliştirici araçlarıyla veya site verileri silinerek aşılabilir; caydırıcı bir topluluk önlemidir, güvenlik kontrolü değildir.
- **Spam filtresi istemci tarafındadır:** Başlık ve özet metninde spam kalıpları bulunan sonuçlar gizlenir, aynı kullanıcı adına ait tekrarların en güncel olanı bırakılır.
- **Google koşulları:** Element widget'ı kullanımında Google'ın Programmable Search Engine koşulları geçerlidir. Sinyal widget'ın görünen arayüzünü kendi kartları lehine gizler; arama Google Programmable Search üzerinden yapılmaya devam eder.

---

## Kaynaklar

- Programmable Search Engine kontrol paneli: <https://programmablesearchengine.google.com/controlpanel/create>
- Programmable Search Element Control API: <https://developers.google.com/custom-search/docs/element>
- Programmable Search Engine yardım merkezi: <https://support.google.com/programmable-search>
