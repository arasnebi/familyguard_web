(function () {
  "use strict";

  const PLATFORMS = Object.freeze({
    all: { label: "Tüm platformlar", domain: "" },
    instagram: { label: "Instagram", domain: "instagram.com" },
    x: { label: "X / Twitter", domain: "x.com" },
    reddit: { label: "Reddit", domain: "reddit.com" },
    threads: { label: "Threads", domain: "threads.net" },
    tiktok: { label: "TikTok", domain: "tiktok.com" },
    facebook: { label: "Facebook", domain: "facebook.com" },
    telegram: { label: "Telegram", domain: "t.me" },
    youtube: { label: "YouTube", domain: "youtube.com" }
  });

  const STORAGE_KEYS = Object.freeze({
    recent: "sinyal:recent-searches:v1",
    favorites: "sinyal:favorite-searches:v1",
    profileViews: "sinyal:profile-views:v1"
  });

  /**
   * SİNYAL 3.1 — ARAMA AYARLARI
   * Kurulum adımları: SETUP_CSE.md
   *
   * Arama, Google Programmable Search Engine'in resmi HTML Element
   * (gcse-searchresults-only) widget'ı ile yapılır; API anahtarı gerekmez.
   * Widget gizli bir kapta çalışır ve Google'ın kendi arayüzü CSS ile görünmez
   * yapılır. Sonuçlar, widget'ın çizdiği DOM düğümlerinden (a.gs-title,
   * .gs-snippet, data-ctorig) okunur ve Sinyal'in "Yakalanan Sinyaller"
   * kartlarına dönüştürülür.
   *
   * GOOGLE_CSE_ID : Programmable Search Engine kimliği (cx). index.html içindeki
   *                 cse.js betiği ve gcse-searchresults-only widget'ı bu kimliği kullanır.
   */
  const CONFIG = {
    GOOGLE_CSE_ID: "4538487a101944674",
    MAX_DAILY_PROFILE_VIEWS: 10,
    SEARCH_TIMEOUT_MS: 12000
  };

  const CSE_GNAME = "sinyal-results";
  const ELEMENT_RENDER_GRACE_MS = 1500;

  const PLATFORM_BADGES = Object.freeze({
    instagram: "Instagram",
    x: "X",
    reddit: "Reddit",
    threads: "Threads",
    tiktok: "TikTok",
    facebook: "Facebook",
    telegram: "Telegram",
    youtube: "YouTube"
  });

  const SPAM_STEMS = Object.freeze([
    "bahis", "casino", "kumar", "takipci", "satilik", "promo", "kazanc", "bonus",
    "poker", "rulet", "jackpot", "forex", "kripto", "sponsorlu", "reklam", "onlyfans", "escort"
  ]);

  const SPAM_PHRASES = Object.freeze([
    "dm for", "takipci satin al", "satilik hesap", "kazanc firsati", "para kazan",
    "promosyon kodu", "indirim kodu", "follow for follow", "f4f", "l4l"
  ]);

  const LIMITS = Object.freeze({ recent: 3, favorites: 6, field: 32 });
  const ALL_PLATFORM_QUERY = "(site:instagram.com OR site:x.com OR site:reddit.com OR site:threads.net OR site:tiktok.com OR site:facebook.com OR site:t.me OR site:youtube.com)";
  /* Biyografiye yapıştırılan sinyal kodunun sonuna eklenen marka adresi. */
  const SIGNAL_SITE_SUFFIX = " | androforge.online";

  const state = {
    city: "",
    interest: "",
    platform: "all",
    time: "all",
    badges: new Set()
  };

  let recentSearches = [];
  let favoriteSearches = [];
  let toastTimer = 0;
  let copyTimer = 0;

  const elements = {};

  const TURKISH_ASCII_MAP = Object.freeze({
    "ç": "c", "Ç": "C",
    "ğ": "g", "Ğ": "G",
    "ı": "i", "I": "I",
    "İ": "i", "i": "i",
    "ö": "o", "Ö": "O",
    "ş": "s", "Ş": "S",
    "ü": "u", "Ü": "U",
    "â": "a", "Â": "A",
    "î": "i", "Î": "I",
    "û": "u", "Û": "U"
  });

  function toAsciiLower(value) {
    return String(value || "")
      .normalize("NFC")
      .replace(/[çÇğĞıIiİöÖşŞüÜâÂîÎûÛ]/g, function (character) {
        return TURKISH_ASCII_MAP[character] || character;
      })
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  /**
   * Protokol alanını güvenli, tek kelimelik ve ASCII bir etikete dönüştürür.
   * Bağlantı, e-posta, kullanıcı adı, uzun telefon numarası ve HTML ayıklanır.
   */
  function normalizeProtocolField(value) {
    const source = String(value || "")
      .slice(0, 100)
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");

    const cleaned = toAsciiLower(source)
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/\bwww\.\S+/g, " ")
      .replace(/\S+@\S+/g, " ")
      .replace(/@[a-z0-9_.]+/g, " ")
      .replace(/\+?\d[\d\s().-]{7,}\d/g, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/[^a-z0-9\s-]/g, " ")
      .replace(/[\s-]+/g, "")
      .trim();

    return cleaned.slice(0, LIMITS.field);
  }

  function getCriteria() {
    return {
      city: normalizeProtocolField(state.city),
      interest: normalizeProtocolField(state.interest),
      platform: Object.prototype.hasOwnProperty.call(PLATFORMS, state.platform) ? state.platform : "all",
      time: state.time === "recent" ? "recent" : "all"
    };
  }

  function hasCriteria(criteria) {
    return Boolean(criteria && (criteria.city || criteria.interest));
  }

  function getSearchKey(criteria) {
    return [criteria.city, criteria.interest, criteria.platform, criteria.time].join("|");
  }

  function buildSearchQuery(criteria) {
    const terms = ['"#sinyal"'];
    if (criteria.city) terms.push('"' + criteria.city + '"');
    if (criteria.interest) terms.push('"' + criteria.interest + '"');

    if (criteria.platform === "all") {
      return ALL_PLATFORM_QUERY + " " + terms.join(" ");
    }

    return "site:" + PLATFORMS[criteria.platform].domain + " " + terms.join(" ");
  }

  function buildSearchUrl(criteria) {
    let url = "https://www.google.com/search?q=" + encodeURIComponent(buildSearchQuery(criteria)) + "&hl=tr";
    if (criteria.time === "recent") url += "&tbs=qdr:m";
    return url;
  }

  function getSignalText(criteria) {
    let signal = "#sinyal";
    if (criteria.city) signal += " " + criteria.city;
    if (criteria.interest) signal += " " + criteria.interest;
    state.badges.forEach(function (badge) {
      signal += " [" + badge + "]";
    });
    return signal + SIGNAL_SITE_SUFFIX;
  }

  function getSignalLabel(criteria) {
    let signal = "#sinyal";
    if (criteria.city) signal += " " + criteria.city;
    if (criteria.interest) signal += " " + criteria.interest;
    return signal;
  }

  function getPlatformLabel(platform) {
    return PLATFORMS[platform] ? PLATFORMS[platform].label : PLATFORMS.all.label;
  }

  function safeStorageRead(key) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function safeStorageWrite(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function sanitizeRecord(record) {
    if (!record || typeof record !== "object") return null;

    const sanitized = {
      city: normalizeProtocolField(record.city),
      interest: normalizeProtocolField(record.interest),
      platform: Object.prototype.hasOwnProperty.call(PLATFORMS, record.platform) ? record.platform : "all",
      time: record.time === "recent" ? "recent" : "all",
      createdAt: Number.isFinite(record.createdAt) ? record.createdAt : Date.now()
    };

    return hasCriteria(sanitized) ? sanitized : null;
  }

  function loadStoredRecords(key) {
    const seen = new Set();
    return safeStorageRead(key)
      .map(sanitizeRecord)
      .filter(function (record) {
        if (!record) return false;
        const recordKey = getSearchKey(record);
        if (seen.has(recordKey)) return false;
        seen.add(recordKey);
        return true;
      });
  }

  function persistRecent() {
    safeStorageWrite(STORAGE_KEYS.recent, recentSearches);
  }

  function persistFavorites() {
    return safeStorageWrite(STORAGE_KEYS.favorites, favoriteSearches);
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(function () {
      elements.toast.classList.remove("is-visible");
    }, 2400);
  }

  function syncPairedInputs(source) {
    if (source !== "search") {
      elements.city.value = state.city;
      elements.interest.value = state.interest;
    }
    if (source !== "generator") {
      elements.signalCity.value = state.city;
      elements.signalInterest.value = state.interest;
    }
  }

  function renderQuery() {
    const criteria = getCriteria();
    const query = buildSearchQuery(criteria);
    const available = hasCriteria(criteria);

    elements.queryPreview.textContent = available
      ? query
      : "Komut için şehir veya ilgi alanı yaz…";
    elements.queryPreview.title = available ? query : "";
    elements.favoriteSearch.disabled = !available;

    const isFavorite = favoriteSearches.some(function (record) {
      return getSearchKey(record) === getSearchKey(criteria);
    });
    elements.favoriteSearch.classList.toggle("is-saved", isFavorite);
    elements.favoriteSearch.setAttribute("aria-pressed", String(isFavorite));
    elements.favoriteSearch.querySelector("span").textContent = isFavorite ? "Kayıtlı" : "Kaydet";
    elements.favoriteSearch.setAttribute(
      "aria-label",
      isFavorite ? "Bu arama komutunu favorilerden çıkar" : "Bu arama komutunu favorilere kaydet"
    );
  }

  function renderSignal() {
    const criteria = getCriteria();
    const complete = Boolean(criteria.city && criteria.interest);
    const hasAnyValue = Boolean(criteria.city || criteria.interest);

    elements.signalCode.textContent = hasAnyValue
      ? getSignalText(criteria)
      : "#sinyal [sehir] [ilgi_alani] | androforge.online";
    elements.signalOutput.classList.toggle("is-placeholder", !hasAnyValue);
    elements.copySignal.disabled = !complete;
    elements.signalOutput.title = complete ? "Biyografine yapıştırmaya hazır" : "Şehir ve ilgi alanını birlikte yaz";
  }

  function detectSensitiveInput() {
    const raw = String(state.city) + " " + String(state.interest);
    const detections = [];

    if (/https?:\/\/|\bwww\./i.test(raw)) detections.push("bağlantı");
    if (/\S+@\S+/.test(raw)) detections.push("e-posta/kullanıcı adı");
    else if (/@[a-z0-9_.]+/i.test(raw)) detections.push("kullanıcı adı");
    if (/\+?\d[\d\s().-]{7,}\d/.test(raw)) detections.push("telefon veya uzun sayı dizisi");
    if (/<[^>]*>|site:|\bOR\b|["'`]/i.test(raw)) detections.push("HTML veya arama operatörü");

    return detections;
  }

  function renderSafetyTip() {
    const detections = detectSensitiveInput();
    const message = elements.safetyTip.querySelector("span");

    if (detections.length) {
      elements.safetyTip.classList.add("is-warning");
      message.textContent = "Güvenlik: " + detections.join(", ") +
        " algılandı. Bu bölümler sinyal koduna alınmaz; yalnızca şehir ve ilgi alanı kullan.";
    } else {
      elements.safetyTip.classList.remove("is-warning");
      message.textContent = "Yalnızca şehir ve ilgi alanı kullan; telefon, e-posta, açık adres veya kullanıcı adı ekleme.";
    }
  }

  function renderAll() {
    renderQuery();
    renderSignal();
    renderSafetyTip();
    renderLibrary();
  }

  function createMetaText(record) {
    return getPlatformLabel(record.platform) + (record.time === "recent" ? " · Son 30 gün" : "");
  }

  function createSearchChip(record, type) {
    const item = document.createElement("div");
    item.className = "library-item library-item--" + type;

    const runButton = document.createElement("button");
    runButton.type = "button";
    runButton.className = "library-chip";
    runButton.title = buildSearchQuery(record) + (record.time === "recent" ? " · Son 30 gün" : "");

    const label = document.createElement("span");
    label.className = "library-chip__label";
    label.textContent = getSignalLabel(record);

    const meta = document.createElement("small");
    meta.textContent = createMetaText(record);

    runButton.append(label, meta);
    runButton.addEventListener("click", function () {
      executeSearch(record);
    });
    item.appendChild(runButton);

    if (type === "favorite") {
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "library-remove";
      removeButton.setAttribute("aria-label", getSignalLabel(record) + " favori komutunu sil");
      removeButton.textContent = "×";
      removeButton.addEventListener("click", function () {
        removeFavorite(record);
      });
      item.appendChild(removeButton);
    }

    return item;
  }

  function renderLibrary() {
    elements.recentList.replaceChildren();
    elements.favoritesList.replaceChildren();

    recentSearches.forEach(function (record) {
      elements.recentList.appendChild(createSearchChip(record, "recent"));
    });

    favoriteSearches.forEach(function (record) {
      elements.favoritesList.appendChild(createSearchChip(record, "favorite"));
    });

    elements.recentGroup.hidden = recentSearches.length === 0;
    elements.favoritesGroup.hidden = favoriteSearches.length === 0;
    elements.library.hidden = recentSearches.length === 0 && favoriteSearches.length === 0;
  }

  function saveRecentSearch(criteria) {
    const record = sanitizeRecord({ ...criteria, createdAt: Date.now() });
    if (!record) return;

    const key = getSearchKey(record);
    recentSearches = recentSearches.filter(function (item) {
      return getSearchKey(item) !== key;
    });
    recentSearches.unshift(record);
    recentSearches = recentSearches.slice(0, LIMITS.recent);
    persistRecent();
    renderLibrary();
  }

  function toggleCurrentFavorite() {
    const criteria = getCriteria();
    if (!hasCriteria(criteria)) return;

    const key = getSearchKey(criteria);
    const existingIndex = favoriteSearches.findIndex(function (record) {
      return getSearchKey(record) === key;
    });

    if (existingIndex >= 0) {
      favoriteSearches.splice(existingIndex, 1);
      showToast("Komut favorilerden çıkarıldı.");
    } else {
      const record = sanitizeRecord({ ...criteria, createdAt: Date.now() });
      favoriteSearches.unshift(record);
      favoriteSearches = favoriteSearches.slice(0, LIMITS.favorites);
      showToast("Komut bu cihaza kaydedildi.");
    }

    if (!persistFavorites()) {
      showToast("Tarayıcı yerel depolamaya izin vermiyor; komut yalnızca bu oturumda tutuldu.");
    }
    renderAll();
  }

  function removeFavorite(record) {
    const key = getSearchKey(record);
    favoriteSearches = favoriteSearches.filter(function (item) {
      return getSearchKey(item) !== key;
    });
    persistFavorites();
    renderAll();
    showToast("Favori komut silindi.");
  }

  function applyRecordToForm(record) {
    state.city = record.city;
    state.interest = record.interest;
    state.platform = record.platform;
    state.time = record.time;
    syncPairedInputs("history");
    elements.platform.value = record.platform;
    const timeInput = document.querySelector('input[name="time-filter"][value="' + record.time + '"]');
    if (timeInput) timeInput.checked = true;
    renderAll();
  }

  function executeSearch(record) {
    const criteria = sanitizeRecord(record);
    if (!criteria) return;

    applyRecordToForm(criteria);
    saveRecentSearch(criteria);
    runSearch(criteria);
  }

  function copyWithFallback(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () {
        return legacyCopy(text);
      });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);

    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch (error) {
      copied = false;
    }
    textarea.remove();
    return copied;
  }

  function handleCopySignal() {
    const criteria = getCriteria();
    if (!criteria.city || !criteria.interest) return;

    const text = getSignalText(criteria);
    copyWithFallback(text).then(function (copied) {
      const label = elements.copySignal.querySelector("span");
      window.clearTimeout(copyTimer);

      if (copied) {
        elements.copySignal.classList.add("is-copied");
        label.textContent = "Kopyalandı!";
        showToast("Sinyal panoya kopyalandı: " + text);
        copyTimer = window.setTimeout(function () {
          elements.copySignal.classList.remove("is-copied");
          label.textContent = "Kopyala";
        }, 2200);
      } else {
        label.textContent = "Kopyalanamadı";
        showToast("Kopyalama engellendi. Sinyal kodunu elle seçip kopyalayabilirsin.");
        copyTimer = window.setTimeout(function () {
          label.textContent = "Kopyala";
        }, 2600);
      }
    });
  }

  function handleQuickChip(button) {
    state.city = button.dataset.city || "";
    state.interest = button.dataset.interest || "";
    syncPairedInputs("quick-chip");
    renderAll();
    elements.searchFeedback.textContent = getSignalLabel(getCriteria()) + " forma dolduruldu. Aramaya hazır.";
    elements.city.focus({ preventScroll: true });
  }

  function bindEvents() {
    elements.searchForm.addEventListener("submit", function (event) {
      event.preventDefault();
      const criteria = getCriteria();

      if (!hasCriteria(criteria)) {
        elements.searchFeedback.textContent = "Arama için şehir veya ilgi alanından en az birini yaz.";
        elements.city.focus();
        return;
      }
      executeSearch(criteria);
    });

    elements.city.addEventListener("input", function () {
      state.city = elements.city.value;
      syncPairedInputs("search");
      renderAll();
    });

    elements.interest.addEventListener("input", function () {
      state.interest = elements.interest.value;
      syncPairedInputs("search");
      renderAll();
    });

    elements.signalCity.addEventListener("input", function () {
      state.city = elements.signalCity.value;
      syncPairedInputs("generator");
      renderAll();
    });

    elements.signalInterest.addEventListener("input", function () {
      state.interest = elements.signalInterest.value;
      syncPairedInputs("generator");
      renderAll();
    });

    elements.platform.addEventListener("change", function () {
      state.platform = elements.platform.value;
      renderQuery();
    });

    document.querySelectorAll('input[name="time-filter"]').forEach(function (input) {
      input.addEventListener("change", function () {
        if (input.checked) {
          state.time = input.value;
          renderQuery();
        }
      });
    });

    document.querySelectorAll(".quick-chip").forEach(function (button) {
      button.addEventListener("click", function () {
        handleQuickChip(button);
      });
    });

    document.querySelectorAll(".intent-badge").forEach(function (button) {
      button.addEventListener("click", function () {
        const badge = button.dataset.badge;
        if (state.badges.has(badge)) {
          state.badges.delete(badge);
        } else {
          state.badges.add(badge);
        }
        const selected = state.badges.has(badge);
        button.setAttribute("aria-pressed", String(selected));
        button.querySelector(".intent-badge__check").textContent = selected ? "✓" : "+";
        renderSignal();
      });
    });

    elements.copySignal.addEventListener("click", handleCopySignal);
    elements.favoriteSearch.addEventListener("click", toggleCurrentFavorite);

    if (elements.limitJoin) {
      elements.limitJoin.addEventListener("click", function () {
        const generator = document.getElementById("sinyal-birak");
        if (generator && typeof generator.scrollIntoView === "function") {
          try {
            generator.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
          } catch (error) {
            generator.scrollIntoView();
          }
        }
        if (window.history && typeof window.history.replaceState === "function") {
          try {
            window.history.replaceState(null, "", "#sinyal-birak");
          } catch (error) {
            /* Tarihçe güncellenemezse odaklamayla devam et. */
          }
        }
        if (elements.signalCity) elements.signalCity.focus({ preventScroll: true });
      });
    }

    elements.clearHistory.addEventListener("click", function () {
      recentSearches = [];
      persistRecent();
      renderLibrary();
      showToast("Son aramalar bu cihazdan temizlendi.");
    });

    window.addEventListener("storage", function (event) {
      if (event.key === STORAGE_KEYS.recent) {
        recentSearches = loadStoredRecords(STORAGE_KEYS.recent).slice(0, LIMITS.recent);
        renderLibrary();
      }
      if (event.key === STORAGE_KEYS.favorites) {
        favoriteSearches = loadStoredRecords(STORAGE_KEYS.favorites).slice(0, LIMITS.favorites);
        renderAll();
      }
      if (event.key === STORAGE_KEYS.profileViews) {
        updateQuotaUI();
      }
    });

    elements.results.addEventListener("click", handleResultsClick);
    elements.results.addEventListener("auxclick", handleResultsClick);
  }

  function cacheElements() {
    elements.searchForm = document.getElementById("search-form");
    elements.city = document.getElementById("city");
    elements.interest = document.getElementById("interest");
    elements.platform = document.getElementById("platform");
    elements.queryPreview = document.getElementById("query-preview");
    elements.searchFeedback = document.getElementById("search-feedback");
    elements.favoriteSearch = document.getElementById("favorite-search");
    elements.signalCity = document.getElementById("signal-city");
    elements.signalInterest = document.getElementById("signal-interest");
    elements.signalOutput = document.getElementById("signal-output");
    elements.signalCode = document.getElementById("signal-code");
    elements.copySignal = document.getElementById("copy-signal");
    elements.safetyTip = document.getElementById("safety-tip");
    elements.library = document.getElementById("library");
    elements.recentGroup = document.getElementById("recent-group");
    elements.favoritesGroup = document.getElementById("favorites-group");
    elements.recentList = document.getElementById("recent-list");
    elements.favoritesList = document.getElementById("favorites-list");
    elements.clearHistory = document.getElementById("clear-history");
    elements.toast = document.getElementById("toast");
    elements.results = document.getElementById("results");
    elements.resultsContext = document.getElementById("results-context");
    elements.resultsMode = document.getElementById("results-mode");
    elements.quotaBar = document.getElementById("quota-bar");
    elements.quotaText = document.getElementById("quota-text");
    elements.quotaMeter = document.getElementById("quota-meter");
    elements.quotaFill = document.getElementById("quota-fill");
    elements.limitWarning = document.getElementById("limit-warning");
    elements.limitJoin = document.getElementById("limit-join");
    elements.resultsStatus = document.getElementById("results-status");
    elements.resultsGrid = document.getElementById("results-grid");
    elements.resultsExtra = document.getElementById("results-extra");
    elements.cseShell = document.getElementById("cse-shell");
    elements.cseResults = document.getElementById("sinyal-cse-results");
    elements.community = document.getElementById("topluluk");
    elements.feedbackForm = document.getElementById("feedback-form");
    elements.feedbackName = document.getElementById("feedback-name");
    elements.feedbackMessage = document.getElementById("feedback-message");
    elements.feedbackCount = document.getElementById("feedback-count");
    elements.feedbackCopy = document.getElementById("feedback-copy");
    elements.feedbackStatus = document.getElementById("feedback-status");
    elements.feedbackList = document.getElementById("feedback-list");
    elements.feedbackRefresh = document.getElementById("feedback-refresh");
  }

  function init() {
    cacheElements();
    recentSearches = loadStoredRecords(STORAGE_KEYS.recent).slice(0, LIMITS.recent);
    favoriteSearches = loadStoredRecords(STORAGE_KEYS.favorites).slice(0, LIMITS.favorites);
    bindEvents();
    renderAll();
    if (elements.limitWarning) elements.limitWarning.hidden = true;
    updateQuotaUI();
    initFeedback();
  }

  /* ------------------------------------------------------------------ *
   * 2. AŞAMA — HİBRİT ARAMA, PROFİL KARTLARI, FİLTRE VE GÜNLÜK KOTA
   * ------------------------------------------------------------------ */

  const LIMIT_TOAST = "Günlük profil görüntüleme sınırı doldu. Yarın sıfırlanır.";
  const WORD_CHAR_CLASS = "A-Za-z0-9ÇĞİÖŞÜçğıöşü_";

  const ICONS = Object.freeze({
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"></rect><circle cx="12" cy="12" r="4"></circle><circle cx="17.2" cy="6.8" r=".9" fill="currentColor" stroke="none"></circle></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 4l14 16M19 4 5 20"></path></svg>',
    reddit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.2" r="7"></circle><circle cx="9.2" cy="12.2" r="1.1" fill="currentColor" stroke="none"></circle><circle cx="14.8" cy="12.2" r="1.1" fill="currentColor" stroke="none"></circle><path d="M9.2 15.4c1.7 1.4 3.9 1.4 5.6 0"></path><path d="M12 6.3 13 3.4l3 1"></path><circle cx="16.4" cy="4.5" r=".9"></circle></svg>',
    threads: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.7 11.2c-.3-2.8-1.8-4.3-4.3-4.3-2.8 0-4.9 2.2-4.9 5.1 0 2.9 2 5 4.8 5 2.1 0 3.8-1.1 4.4-2.8.5-1.3.1-2.6-1-3.2-1.1-.6-2.6-.3-3.4.6"></path><path d="M15.6 10.4c.5 3.8.2 5.8-.8 6.9-1.1 1.2-2.8 1.4-4.2.8"></path></svg>',
    tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 4v10.2a3.6 3.6 0 1 1-3.6-3.6"></path><path d="M13.5 4c.8 2.4 2.7 3.9 5.3 4.1"></path></svg>',
    facebook: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.6 20v-7.2h2.5l.4-2.8h-2.9V8.2c0-.8.3-1.4 1.5-1.4h1.5V4.3c-.3 0-1.1-.1-2.1-.1-2.1 0-3.6 1.3-3.6 3.7V10H9.4v2.8h2.5V20"></path></svg>',
    telegram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 4.2 3.4 10.7l5.2 1.8 2 6.3 3-4.2 4.6 1.3 2.3-11.7Z"></path><path d="m8.6 12.5 7.9-5.1-5.5 5.9"></path></svg>',
    youtube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="3.5"></rect><path d="m10.2 9.4 4.4 2.6-4.4 2.6V9.4Z"></path></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 5h5v5"></path><path d="M19 5l-8 8"></path><path d="M11 6H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-4"></path></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"></rect><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"></path></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>',
    radar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"></circle><circle cx="12" cy="12" r="5.2"></circle><circle cx="12" cy="12" r="9"></circle><path d="M12 12l6-6"></path></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4 3.5 19h17L12 4Z"></path><path d="M12 9.5v4M12 16.5v.1"></path></svg>'
  });

  const RESERVED_SEGMENTS = {
    instagram: new Set(["p", "reel", "reels", "tv", "explore", "accounts", "stories", "direct", "about", "legal", "developer", "developers", "directory", "emails", "challenge", "invites", "lite", "web", "ads", "business", "creator", "music", "nametag", "privacy", "session", "static", "terms", "threads", "s", "share", "shop", "locations"]),
    x: new Set(["i", "home", "search", "explore", "hashtag", "intent", "share", "login", "logout", "signup", "settings", "messages", "notifications", "tos", "privacy", "about", "download", "jobs", "marketplace", "lists", "bookmarks", "communities", "premium", "verified", "en", "tr", "compose", "flow", "account", "oauth", "sessions"]),
    reddit: new Set(["r", "user", "u", "settings", "login", "register", "search", "submit", "wiki", "message", "messages", "notifications", "premium", "coins", "avatar", "live"]),
    threads: new Set(["t", "search", "about", "login", "signup", "privacy", "terms", "explore", "activity", "insights", "settings"]),
    tiktok: new Set(["video", "tag", "discover", "foryou", "explore", "live", "search", "following", "upload", "login", "signup", "about", "legal", "privacy", "business", "embed", "music", "share", "sticker", "creator", "community", "trending", "favorites", "messages", "inbox", "settings", "notifications", "friends", "for-you", "place", "p", "q"]),
    facebook: new Set(["pages", "groups", "events", "watch", "marketplace", "gaming", "reel", "reels", "story", "stories", "login", "login.php", "signup", "reg", "share", "sharer", "sharer.php", "home.php", "hashtag", "search", "messages", "notifications", "bookmarks", "settings", "help", "about", "privacy", "policies", "policy.php", "ads", "business", "permalink.php", "photo.php", "photo", "photos", "video", "videos", "plugins", "dialog", "connect", "notes", "pokes", "nearby", "fundraisers", "offers", "jobs", "blog", "developers", "legal", "terms", "people", "public", "q", "l.php", "fbc", "watchparty"]),
    telegram: new Set(["s", "addstickers", "addemoji", "addlist", "addtheme", "proxy", "socks", "joinchat", "share", "iv", "bg", "setlanguage", "confirmphone", "login", "dl", "c", "contact", "telegram", "telegramme", "about", "faq", "apps", "blog", "privacy", "tos", "help", "donate", "aerogram"]),
    youtube: new Set(["watch", "shorts", "playlist", "results", "feed", "channel", "c", "user", "live", "embed", "v", "redirect", "about", "t", "ads", "premium", "music", "gaming", "kids", "account", "signin", "login", "logout", "upload", "create", "posts", "hashtag", "hashtags", "store", "movies", "sports", "podcasts", "attribution_link", "yts", "nocookie", "source"])
  };

  const HANDLE_FALLBACK = {
    instagram: /(?:^|[\s(\[])\@([A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?)/,
    threads: /(?:^|[\s(\[])\@([A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?)/,
    x: /(?:^|[\s(\[])\@([A-Za-z0-9_]{1,15})/,
    reddit: /(?:^|[\s(\[])(?:u\/|user\/)([A-Za-z0-9_-]{2,32})/,
    tiktok: /(?:^|[\s(\[])\@([A-Za-z0-9_](?:[A-Za-z0-9._]{0,22}[A-Za-z0-9_])?)/,
    facebook: /(?:^|[\s(\[])\@([A-Za-z0-9.](?:[A-Za-z0-9.]{0,48}[A-Za-z0-9])?)/,
    telegram: /(?:^|[\s(\[])(?:@|t\.me\/)([A-Za-z0-9_]{5,32})/,
    youtube: /(?:^|[\s(\[])\@([A-Za-z0-9_.-]{2,50})/
  };

  const TURKISH_CHAR_CLASSES = Object.freeze({
    a: "[aA]", b: "[bB]", c: "[cCçÇ]", d: "[dD]", e: "[eE]", g: "[gGğĞ]", h: "[hH]",
    i: "[iIİı]", k: "[kK]", l: "[lL]", m: "[mM]", n: "[nN]", o: "[oOöÖ]", p: "[pP]",
    r: "[rR]", s: "[sSşŞ]", t: "[tT]", u: "[uUüÜ]", v: "[vV]", y: "[yY]", z: "[zZ]"
  });

  const searchState = { id: 0, criteria: null, view: "idle" };
  let pendingElement = null;
  let elementTimer = 0;
  let memoryProfileViews = null;

  function getConfigNumber(name, fallback, min, max) {
    const value = Number(CONFIG[name]);
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(value)));
  }

  function isValidCseId(value) {
    return /^[A-Za-z0-9_-]{6,64}(?::[A-Za-z0-9_-]{4,64})?$/.test(String(value || ""));
  }

  function getCseId() {
    const cseId = String(CONFIG.GOOGLE_CSE_ID || "").trim();
    return isValidCseId(cseId) ? cseId : "";
  }

  function formatDateForQuery(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return year + "-" + month + "-" + day;
  }

  function buildElementQuery(criteria) {
    const base = buildSearchQuery(criteria);
    if (criteria.time !== "recent") return base;
    return base + " after:" + formatDateForQuery(new Date(Date.now() - 30 * 86400000));
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function stripTags(value) {
    return String(value || "").replace(/<[^>]*>/g, " ");
  }

  /** API snippet/title alanlarını güvenli düz metne çevirir; HTML çalıştırmaz. */
  function toPlainText(value) {
    const input = String(value == null ? "" : value);
    if (input.indexOf("<") === -1 && input.indexOf("&") === -1) return input;
    try {
      const doc = new DOMParser().parseFromString(input, "text/html");
      if (!doc.body) return stripTags(input);
      doc.querySelectorAll("script, style, noscript, template").forEach(function (node) { node.remove(); });
      return doc.body.textContent || "";
    } catch (error) {
      return stripTags(input);
    }
  }

  function cleanDisplayText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function limitText(value, maxLength) {
    const clean = cleanDisplayText(value);
    if (clean.length <= maxLength) return clean;
    return clean.slice(0, maxLength - 1).replace(/\s+$/, "") + "…";
  }

  function safeDecodeSegment(segment) {
    try {
      return decodeURIComponent(segment);
    } catch (error) {
      return "";
    }
  }

  function getPlatformForHost(hostname) {
    const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
    function matches(domain) {
      return host === domain || host.endsWith("." + domain);
    }
    if (matches("instagram.com")) return "instagram";
    if (matches("x.com") || matches("twitter.com")) return "x";
    if (matches("reddit.com")) return "reddit";
    if (matches("threads.net") || matches("threads.com")) return "threads";
    if (matches("tiktok.com")) return "tiktok";
    if (matches("facebook.com") || matches("fb.com")) return "facebook";
    if (matches("t.me") || matches("telegram.me")) return "telegram";
    if (matches("youtube.com") || matches("youtu.be")) return "youtube";
    return "";
  }

  function isValidHandle(platform, value) {
    if (!value || typeof value !== "string") return false;
    if (platform === "instagram" || platform === "threads") {
      return /^[A-Za-z0-9._]{1,30}$/.test(value) && value.charAt(0) !== "." && value.charAt(value.length - 1) !== "." && value.indexOf("..") === -1;
    }
    if (platform === "x") return /^[A-Za-z0-9_]{1,15}$/.test(value);
    if (platform === "reddit") return /^[A-Za-z0-9_-]{2,32}$/.test(value);
    if (platform === "tiktok") {
      return /^[A-Za-z0-9._]{2,24}$/.test(value) && value.charAt(0) !== "." && value.charAt(value.length - 1) !== "." && value.indexOf("..") === -1;
    }
    if (platform === "facebook") {
      return /^[A-Za-z0-9.]{2,50}$/.test(value) && value.charAt(0) !== "." && value.charAt(value.length - 1) !== "." && value.indexOf("..") === -1;
    }
    if (platform === "telegram") return /^[A-Za-z0-9_]{5,32}$/.test(value);
    if (platform === "youtube") {
      return /^[A-Za-z0-9_.-]{2,100}$/.test(value) && value.charAt(0) !== "." && value.charAt(0) !== "-" && value.charAt(value.length - 1) !== "." && value.charAt(value.length - 1) !== "-";
    }
    return false;
  }

  function extractHandleFromText(platform, text) {
    const pattern = HANDLE_FALLBACK[platform];
    if (!pattern) return "";
    const match = pattern.exec(String(text || ""));
    if (!match) return "";
    return isValidHandle(platform, match[1]) ? match[1] : "";
  }

  function profilePageUrl(platform, username) {
    const encoded = encodeURIComponent(username);
    if (platform === "instagram") return "https://www.instagram.com/" + encoded + "/";
    if (platform === "x") return "https://x.com/" + encoded;
    if (platform === "reddit") return "https://www.reddit.com/user/" + encoded + "/";
    if (platform === "tiktok") return "https://www.tiktok.com/@" + encoded;
    if (platform === "facebook") return "https://www.facebook.com/" + encoded;
    if (platform === "telegram") return "https://t.me/" + encoded;
    if (platform === "youtube") return "https://www.youtube.com/@" + encoded;
    return "https://www.threads.net/@" + encoded;
  }

  /**
   * Ham arama sonucu URL'sinden platformu, kullanıcı adını ve güvenli profil bağlantısını çıkarır.
   * Yalnızca desteklenen sekiz platforma ait http(s) bağlantılarını kabul eder.
   */
  function parseProfile(rawUrl, title, snippet) {
    let parsed;
    try {
      parsed = new URL(String(rawUrl || "").trim());
    } catch (error) {
      return null;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;

    const platform = getPlatformForHost(parsed.hostname);
    if (!platform) return null;

    const reserved = RESERVED_SEGMENTS[platform];
    const segments = parsed.pathname.split("/").filter(Boolean).slice(0, 8).map(safeDecodeSegment);
    if (segments.some(function (segment) { return segment.length > 120; })) return null;

    let username = "";
    let community = "";
    let communityPost = false;
    let profileUrlOverride = "";

    if (platform === "instagram") {
      if (segments[0] === "stories" && isValidHandle(platform, segments[1])) {
        username = segments[1];
      } else if (segments[0] && !reserved.has(segments[0].toLowerCase()) && isValidHandle(platform, segments[0])) {
        username = segments[0];
      }
    } else if (platform === "x") {
      if (segments[0] && !reserved.has(segments[0].toLowerCase()) && isValidHandle(platform, segments[0])) {
        username = segments[0];
      }
    } else if (platform === "reddit") {
      const first = (segments[0] || "").toLowerCase();
      if ((first === "user" || first === "u") && isValidHandle(platform, segments[1])) {
        username = segments[1];
      } else if (first === "r" && segments[1] && /^[A-Za-z0-9_]{2,32}$/.test(segments[1])) {
        community = segments[1];
        communityPost = segments.length > 2 && (segments[2] || "").toLowerCase() === "comments";
      }
    } else if (platform === "threads") {
      const first = segments[0] || "";
      if (first.charAt(0) === "@") {
        if (isValidHandle(platform, first.slice(1))) username = first.slice(1);
      } else if (first && !reserved.has(first.toLowerCase()) && isValidHandle(platform, first)) {
        username = first;
      }
    } else if (platform === "tiktok") {
      const first = segments[0] || "";
      if (first.charAt(0) === "@" && isValidHandle(platform, first.slice(1))) {
        username = first.slice(1);
      }
    } else if (platform === "facebook") {
      const first = segments[0] || "";
      if (first && !reserved.has(first.toLowerCase()) && isValidHandle(platform, first)) {
        username = first;
      }
    } else if (platform === "telegram") {
      const firstLower = (segments[0] || "").toLowerCase();
      const candidate = firstLower === "s" ? segments[1] || "" : segments[0] || "";
      if (candidate && !reserved.has(candidate.toLowerCase()) && isValidHandle(platform, candidate)) {
        username = candidate;
      }
    } else if (platform === "youtube") {
      const first = segments[0] || "";
      const firstLower = first.toLowerCase();
      if (first.charAt(0) === "@" && isValidHandle(platform, first.slice(1))) {
        username = first.slice(1);
      } else if (firstLower === "channel" && /^UC[A-Za-z0-9_-]{20,24}$/.test(segments[1] || "")) {
        username = segments[1];
        profileUrlOverride = "https://www.youtube.com/channel/" + encodeURIComponent(username);
      } else if ((firstLower === "c" || firstLower === "user") && isValidHandle(platform, segments[1] || "")) {
        username = segments[1];
      }
    }

    if (!username && (!community || communityPost)) {
      username = extractHandleFromText(platform, String(title || "") + " " + String(snippet || ""));
      if (username) {
        community = "";
        communityPost = false;
      }
    }

    const normalizedPath = "/" + segments.map(encodeURIComponent).join("/") + (segments.length ? "/" : "");
    let displayHandle = "";
    let kindLabel = "";
    let profileKey = "";
    let profileUrl = "";

    if (username) {
      displayHandle = "@" + username;
      kindLabel = "Açık profil";
      profileKey = platform + ":@" + username.toLowerCase();
      profileUrl = profileUrlOverride || profilePageUrl(platform, username);
    } else if (community) {
      displayHandle = "r/" + community;
      kindLabel = communityPost ? "Gönderi" : "Topluluk";
      profileKey = platform + ":r:" + community.toLowerCase() + (communityPost ? ":post:" + normalizedPath.toLowerCase() : "");
      profileUrl = communityPost
        ? "https://www.reddit.com" + normalizedPath
        : "https://www.reddit.com/r/" + encodeURIComponent(community) + "/";
    } else {
      return null;
    }

    return {
      platform: platform,
      platformLabel: PLATFORM_BADGES[platform] || platform,
      username: username,
      community: community,
      displayHandle: displayHandle,
      kindLabel: kindLabel,
      profileKey: profileKey,
      profileUrl: profileUrl,
      sourceLabel: parsed.hostname.toLowerCase().replace(/^www\./, ""),
      spamText: (username || community || "") + " " + segments.join(" ")
    };
  }

  /** Türkçe eklerine toleranslı, ticari/spam kelime süzgeci. */
  function findSpamTerm(text) {
    const normalized = toAsciiLower(text).replace(/\s+/g, " ");
    if (!normalized) return "";

    for (let i = 0; i < SPAM_PHRASES.length; i += 1) {
      const phrase = SPAM_PHRASES[i];
      const pattern = new RegExp("(^|[^a-z0-9])" + escapeRegExp(phrase) + "(?=$|[^a-z0-9])");
      if (pattern.test(normalized)) return phrase;
    }
    for (let j = 0; j < SPAM_STEMS.length; j += 1) {
      const stem = SPAM_STEMS[j];
      const pattern = new RegExp("(^|[^a-z0-9])" + escapeRegExp(stem));
      if (pattern.test(normalized)) return stem;
    }
    return "";
  }

  function parseTimestampValue(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
      return value < 1e12 ? value * 1000 : value;
    }
    if (typeof value === "string" && value.trim()) {
      const trimmed = value.trim();
      if (/^\d{10,13}$/.test(trimmed)) {
        const numeric = Number(trimmed);
        return numeric < 1e12 ? numeric * 1000 : numeric;
      }
      const parsedDate = Date.parse(trimmed);
      if (Number.isFinite(parsedDate)) return parsedDate;
    }
    return 0;
  }

  /** Sonuçtaki tarih metadatasından (varsa) en yeni zaman damgasını çıkarır. */
  function extractResultTimestamp(item) {
    if (!item || typeof item !== "object") return 0;
    const keys = ["article:published_time", "article:modified_time", "og:updated_time", "datePublished", "dateModified", "pubdate", "publishdate", "date", "release_date"];
    const sources = [];
    if (item.pagemap && typeof item.pagemap === "object") {
      if (Array.isArray(item.pagemap.metatags)) sources.push.apply(sources, item.pagemap.metatags);
      if (Array.isArray(item.pagemap.article)) sources.push.apply(sources, item.pagemap.article);
    }
    if (Array.isArray(item.richSnippet)) sources.push.apply(sources, item.richSnippet);

    let latest = 0;
    sources.forEach(function (source) {
      if (!source || typeof source !== "object") return;
      keys.forEach(function (key) {
        let value = source[key];
        if (Array.isArray(value)) value = value[0];
        const stamp = parseTimestampValue(value);
        if (stamp > latest) latest = stamp;
      });
    });
    return latest;
  }

  function shuffle(items) {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const temporary = copy[i];
      copy[i] = copy[j];
      copy[j] = temporary;
    }
    return copy;
  }

  /**
   * Ham sonuçları süzer: platform doğrulama, spam kara listesi, aynı profilin tekilleştirilmesi.
   * Tekilleştirmede tarih metadatası olan daha yeni kayıt korunur; sıralama sonra karıştırılır.
   */
  function processResults(rawItems, criteria) {
    const items = Array.isArray(rawItems) ? rawItems : [];
    const stats = { total: items.length, spam: 0, duplicates: 0, invalid: 0, offPlatform: 0 };
    const byProfile = new Map();

    items.forEach(function (raw, index) {
      if (!raw || typeof raw !== "object") {
        stats.invalid += 1;
        return;
      }
      const title = limitText(toPlainText(raw.title), 140);
      const snippet = limitText(toPlainText(raw.snippet), 260);
      const profile = parseProfile(raw.url, title, snippet);

      if (!profile) {
        stats.invalid += 1;
        return;
      }
      if (criteria.platform !== "all" && profile.platform !== criteria.platform) {
        stats.offPlatform += 1;
        return;
      }
      if (findSpamTerm([title, snippet, profile.spamText].join(" "))) {
        stats.spam += 1;
        return;
      }

      const candidate = {
        profile: profile,
        title: title,
        snippet: snippet,
        timestamp: Number.isFinite(raw.timestamp) ? raw.timestamp : 0,
        index: index
      };
      const existing = byProfile.get(profile.profileKey);
      if (existing) {
        stats.duplicates += 1;
        if (candidate.timestamp > existing.timestamp) byProfile.set(profile.profileKey, candidate);
      } else {
        byProfile.set(profile.profileKey, candidate);
      }
    });

    return { results: shuffle(Array.from(byProfile.values())), stats: stats };
  }

  /* Günlük profil görüntüleme kotası (cihazda saklanır; caydırıcı istemci sınırıdır). */

  function getLocalDateKey(date) {
    const value = date || new Date();
    return value.getFullYear() + "-" + String(value.getMonth() + 1).padStart(2, "0") + "-" + String(value.getDate()).padStart(2, "0");
  }

  function getMaxDailyProfileViews() {
    return getConfigNumber("MAX_DAILY_PROFILE_VIEWS", 10, 1, 1000);
  }

  function sanitizeProfileViews(raw) {
    const today = getLocalDateKey();
    if (!raw || typeof raw !== "object" || raw.date !== today || !Array.isArray(raw.profiles)) {
      return { date: today, profiles: [] };
    }
    const unique = [];
    raw.profiles.forEach(function (key) {
      if (typeof key === "string" && key && key.length <= 320 && unique.indexOf(key) === -1) unique.push(key);
    });
    return { date: today, profiles: unique.slice(0, 500) };
  }

  function readProfileViews() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.profileViews);
      memoryProfileViews = sanitizeProfileViews(raw ? JSON.parse(raw) : null);
    } catch (error) {
      memoryProfileViews = sanitizeProfileViews(memoryProfileViews);
    }
    return { date: memoryProfileViews.date, profiles: memoryProfileViews.profiles.slice() };
  }

  function writeProfileViews(views) {
    memoryProfileViews = sanitizeProfileViews(views);
    try {
      window.localStorage.setItem(STORAGE_KEYS.profileViews, JSON.stringify(memoryProfileViews));
    } catch (error) {
      /* Yerel depolama kapalıysa sınır bu oturum boyunca bellekte uygulanır. */
    }
  }

  function registerProfileOpen(profileKey) {
    const max = getMaxDailyProfileViews();
    const key = String(profileKey || "").slice(0, 320);
    const views = readProfileViews();

    if (views.profiles.indexOf(key) !== -1) {
      return { allowed: true, counted: false, reachedLimit: views.profiles.length >= max };
    }
    if (views.profiles.length >= max) {
      return { allowed: false, counted: false, reachedLimit: true };
    }

    views.profiles.push(key);
    writeProfileViews(views);
    return { allowed: true, counted: true, reachedLimit: views.profiles.length >= max };
  }

  function updateQuotaUI() {
    if (!elements.quotaText || !elements.limitWarning) return;
    const max = getMaxDailyProfileViews();
    const used = Math.min(readProfileViews().profiles.length, 9999);
    const full = used >= max;

    elements.quotaText.textContent = full
      ? "Bugün " + used + "/" + max + " profil görüntülendi · sınır doldu"
      : "Bugün " + used + "/" + max + " profil görüntülendi";
    elements.quotaBar.classList.toggle("is-full", full);
    elements.quotaFill.style.width = Math.min(100, Math.round((used / max) * 100)) + "%";
    elements.quotaMeter.setAttribute("aria-valuenow", String(Math.min(used, max)));
    elements.quotaMeter.setAttribute("aria-valuemax", String(max));
    /* Uyarı varsayılan olarak gizlidir; yalnızca sayaç 10/10'a ulaştığında görünür. */
    elements.limitWarning.hidden = !full;
  }

  /* Arama vurgusu: #sinyal, şehir ve ilgi alanı için Türkçe harf duyarlı eşleşme. */

  function buildHighlightTokens(criteria) {
    const tokens = ["#sinyal", "sinyal"];
    [criteria.city, criteria.interest].forEach(function (value) {
      const normalized = normalizeProtocolField(value);
      if (normalized && normalized.length >= 3) tokens.push(normalized);
    });
    return Array.from(new Set(tokens)).sort(function (a, b) { return b.length - a.length; });
  }

  function tokenToPattern(token) {
    return token.split("").map(function (character) {
      if (/\s/.test(character)) return "\\s+";
      return TURKISH_CHAR_CLASSES[character] || escapeRegExp(character);
    }).join("");
  }

  function appendHighlightedText(container, text, tokens) {
    if (!tokens.length || !text) {
      container.textContent = text || "";
      return;
    }
    let regex;
    try {
      regex = new RegExp(
        "(^|[^" + WORD_CHAR_CLASS + "])(" + tokens.map(tokenToPattern).join("|") + ")(?![" + WORD_CHAR_CLASS + "])",
        "gi"
      );
    } catch (error) {
      container.textContent = text;
      return;
    }

    let lastIndex = 0;
    let matches = 0;
    let match = regex.exec(text);
    while (match) {
      const prefix = match[1] || "";
      const start = match.index + prefix.length;
      const end = start + match[2].length;
      if (start > lastIndex) container.appendChild(document.createTextNode(text.slice(lastIndex, start)));
      const mark = document.createElement("mark");
      mark.textContent = text.slice(start, end);
      container.appendChild(mark);
      lastIndex = end;
      matches += 1;
      if (matches >= 40) break;
      match = regex.exec(text);
    }
    if (lastIndex < text.length) container.appendChild(document.createTextNode(text.slice(lastIndex)));
    if (!container.childNodes.length) container.textContent = text;
  }

  function createEl(tagName, className, text) {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    if (typeof text === "string") node.textContent = text;
    return node;
  }

  function createIcon(name) {
    const span = createEl("span", "ui-icon");
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = ICONS[name] || "";
    return span;
  }

  /* Sonuç alanı: yükleme, kartlar, boş durum ve arama hatası arayüzü. */

  const MODE_LABELS = Object.freeze({ element: "Google CSE" });

  function normalizeForCompare(value) {
    return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function isSafeHttpUrl(value) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch (error) {
      return false;
    }
  }

  /**
   * Element API sonuç nesnesindeki `url` alanı Google'ın tıklama izleme yönlendirmesidir
   * (google.com/url?q=...). Kartlarda ve profil eşleştirmede gerçek hedef adresi kullan.
   */
  function resolveElementUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
      const parsed = new URL(raw, window.location.href);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (host === "google.com" || host.endsWith(".google.com")) {
        const target = parsed.searchParams.get("q") || parsed.searchParams.get("url");
        if (target && /^https?:\/\//i.test(target)) return target;
        return "";
      }
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
      return "";
    } catch (error) {
      return "";
    }
  }

  function setModePill(mode) {
    const safeMode = MODE_LABELS[mode] ? mode : "element";
    elements.resultsMode.hidden = false;
    elements.resultsMode.textContent = MODE_LABELS[safeMode];
    elements.resultsMode.className = "mode-pill mode-pill--" + safeMode;
  }

  function buildResultsContext(criteria) {
    return [
      getSignalLabel(criteria),
      criteria.platform === "all" ? "Tüm platformlar" : getPlatformLabel(criteria.platform),
      criteria.time === "recent" ? "Son 30 gün" : "Tüm zamanlar"
    ].join(" · ");
  }

  function showResultsShell(criteria) {
    elements.results.hidden = false;
    elements.resultsContext.textContent = buildResultsContext(criteria);
    setModePill("element");
    elements.quotaBar.hidden = false;
    updateQuotaUI();
  }

  function revealResultsIfNeeded() {
    if (!elements.results || elements.results.hidden) return;
    const rect = elements.results.getBoundingClientRect();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    if (rect.top > viewportHeight * 0.72 || rect.bottom < 80) {
      try {
        elements.results.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
      } catch (error) {
        elements.results.scrollIntoView();
      }
    }
  }

  function createSkeletonCard() {
    const card = createEl("div", "signal-card skeleton-card");
    card.setAttribute("aria-hidden", "true");
    const top = createEl("div", "signal-card__top");
    top.append(createEl("span", "skeleton-line skeleton-line--badge"), createEl("span", "skeleton-line skeleton-line--tiny"));
    const footer = createEl("div", "signal-card__footer");
    footer.append(createEl("span", "skeleton-line skeleton-line--kind"), createEl("span", "skeleton-line skeleton-line--button"));
    card.append(
      top,
      createEl("span", "skeleton-line skeleton-line--handle"),
      createEl("span", "skeleton-line skeleton-line--title"),
      createEl("span", "skeleton-line skeleton-line--full"),
      createEl("span", "skeleton-line skeleton-line--wide"),
      createEl("span", "skeleton-line skeleton-line--half"),
      footer
    );
    return card;
  }

  function renderSkeleton() {
    const fragment = document.createDocumentFragment();
    const banner = createEl("div", "skeleton-banner");
    const pulse = createEl("span", "scan-pulse");
    pulse.setAttribute("aria-hidden", "true");
    banner.append(pulse, createEl("span", "skeleton-banner__text", "Sinyaller taranıyor…"));
    fragment.appendChild(banner);
    for (let i = 0; i < 4; i += 1) fragment.appendChild(createSkeletonCard());
    elements.resultsGrid.replaceChildren(fragment);
    elements.resultsExtra.replaceChildren();
  }

  function createSignalCard(result, tokens, index) {
    const profile = result.profile;
    const card = createEl("article", "signal-card");
    card.dataset.platform = profile.platform;
    card.style.setProperty("--i", String(Math.min(index, 8)));

    const top = createEl("div", "signal-card__top");
    const badge = createEl("span", "platform-badge platform-badge--" + profile.platform);
    badge.append(createIcon(profile.platform), document.createTextNode(profile.platformLabel));
    const domain = createEl("span", "signal-card__domain", profile.sourceLabel);
    domain.title = profile.sourceLabel;
    top.append(badge, domain);

    const handle = createEl("h3", "signal-card__handle", profile.displayHandle);
    handle.title = profile.displayHandle;
    card.append(top, handle);

    const titleText = limitText(result.title, 120);
    if (titleText && normalizeForCompare(titleText) !== normalizeForCompare(profile.displayHandle)) {
      card.append(createEl("p", "signal-card__title", titleText));
    }

    const snippet = createEl("p", "signal-card__snippet");
    if (result.snippet) {
      appendHighlightedText(snippet, result.snippet, tokens);
    } else {
      snippet.textContent = "Biyografi özeti bulunamadı.";
      snippet.classList.add("is-empty");
    }
    card.append(snippet);

    const footer = createEl("div", "signal-card__footer");
    footer.appendChild(createEl("span", "signal-card__kind", profile.kindLabel));

    const link = createEl("a", "profile-open");
    link.href = profile.profileUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.dataset.profileKey = profile.profileKey;
    link.dataset.profileUrl = profile.profileUrl;
    link.setAttribute("aria-label", profile.displayHandle + " — Profili Aç / Mesaj At (yeni sekmede)");
    link.append(document.createTextNode("Profili Aç / Mesaj At"), createIcon("external"));
    footer.appendChild(link);

    card.appendChild(footer);
    return card;
  }

  function renderCards(results, criteria) {
    const tokens = buildHighlightTokens(criteria);
    const fragment = document.createDocumentFragment();
    results.forEach(function (result, index) {
      fragment.appendChild(createSignalCard(result, tokens, index));
    });
    elements.resultsGrid.replaceChildren(fragment);
  }

  function renderStatsText(visibleCount, stats) {
    const parts = [visibleCount + " sinyal yakalandı"];
    if (stats.spam) parts.push(stats.spam + " spam gizlendi");
    if (stats.duplicates) parts.push(stats.duplicates + " tekrar eden profil gizlendi");
    if (stats.offPlatform) parts.push(stats.offPlatform + " ilgisiz sonuç elendi");
    if (stats.invalid) parts.push(stats.invalid + " geçersiz bağlantı elendi");
    return parts.join(" · ");
  }

  function renderEmptyState(stats, criteria) {
    const panel = createEl("div", "results-message results-message--empty");
    const iconWrap = createEl("span", "results-message__icon results-message__icon--blue");
    iconWrap.appendChild(createIcon("radar"));

    let detail = "Eşleşen herkese açık bir #sinyal profili yok. Farklı bir ilgi alanı dene veya zaman filtresini Tümü yap.";
    if (stats.total > 0) {
      const reasons = [];
      if (stats.spam) reasons.push(stats.spam + " spam");
      if (stats.duplicates) reasons.push(stats.duplicates + " tekrar");
      if (stats.offPlatform) reasons.push(stats.offPlatform + " ilgisiz platform");
      if (stats.invalid) reasons.push(stats.invalid + " geçersiz bağlantı");
      if (reasons.length) {
        detail = "Gelen sonuçların tamamı süzgeçten geçemedi (" + reasons.join(", ") + "). Farklı bir ilgi alanı veya platform dene.";
      }
    }

    const actions = createEl("div", "results-message__actions");
    const openLink = createEl("a", "results-action results-action--secondary");
    openLink.href = buildSearchUrl(criteria);
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";
    openLink.append(document.createTextNode("Aynı aramayı Google'da aç"), createIcon("external"));
    actions.appendChild(openLink);

    panel.append(iconWrap, createEl("h3", null, "Bu frekansta sinyal bulunamadı."), createEl("p", null, detail), actions);
    elements.resultsGrid.replaceChildren(panel);
  }

  function renderSuccessExtra(criteria) {
    const footnote = createEl("div", "results-footnote");
    footnote.appendChild(createEl("p", null, "Sonuçlar Google Programmable Search'ten gelir; profili kaynak platformda doğrula. Sıra her aramada karıştırılır."));
    const more = createEl("a", null, "Daha fazlası için Google'da aç");
    more.href = buildSearchUrl(criteria);
    more.target = "_blank";
    more.rel = "noopener noreferrer";
    footnote.appendChild(more);
    elements.resultsExtra.replaceChildren(footnote);
  }

  function renderSearchError() {
    window.clearTimeout(elementTimer);
    pendingElement = null;
    const panel = createEl("div", "results-message results-message--empty");
    const iconWrap = createEl("span", "results-message__icon results-message__icon--blue");
    iconWrap.appendChild(createIcon("radar"));
    panel.append(
      iconWrap,
      createEl("h3", null, "Sonuçlar şu an alınamadı."),
      createEl("p", null, "Google araması yanıt vermedi. Birkaç saniye sonra tekrar dene; sorun sürerse bağlantını veya reklam engelleyicini kontrol et.")
    );
    elements.resultsGrid.replaceChildren(panel);
    elements.resultsExtra.replaceChildren();
  }

  /** Kart tıklamalarını yakalar: kota kontrolü ve komut kopyalama eylemleri. */
  function handleResultsClick(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;

    const profileLink = target.closest("a.profile-open");
    if (profileLink && elements.resultsGrid.contains(profileLink)) {
      const profileKey = profileLink.dataset.profileKey || "";
      const profileUrl = profileLink.dataset.profileUrl || "";
      if (!profileKey || !isSafeHttpUrl(profileUrl)) {
        event.preventDefault();
        showToast("Bu profil bağlantısı güvenli görünmüyor.");
        return;
      }

      const decision = registerProfileOpen(profileKey);
      if (!decision.allowed) {
        event.preventDefault();
        updateQuotaUI();
        showToast(LIMIT_TOAST);
        return;
      }

      updateQuotaUI();
      if (decision.reachedLimit) showToast(LIMIT_TOAST);
      return;
    }

  }

  /* Arama yürütme: Google CSE Element widget'ı (gcse-searchresults-only). */

  /* Element DOM okuma: Google'ın gizli kapta çizdiği sonuç düğümlerini ham listeye çevirir. */

  function collapseWhitespace(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  /** Reklam/promosyon düğümlerini sonuç saymamak için dışlayıcı sınıf denetimi. */
  function isExcludedResultNode(node) {
    if (!node || node.nodeType !== 1) return true;
    if (node.classList) {
      if (
        node.classList.contains("gsc-adBlock") ||
        node.classList.contains("gsc-adBlockVertical") ||
        node.classList.contains("gsc-adBlockNoHeight") ||
        node.classList.contains("gsc-adBlockInvisible") ||
        node.classList.contains("gs-promotion") ||
        node.classList.contains("gsc-backfill-message")
      ) {
        return true;
      }
    }
    if (!node.closest) return false;
    return Boolean(node.closest(".gsc-adBlock, .gsc-adBlockVertical, .gsc-adBlockNoHeight, .gsc-adBlockInvisible, .gs-promotion"));
  }

  /** Tek bir Google sonuç DOM düğümünden { title, url, snippet } çıkarır. */
  function readRenderedNode(node) {
    if (!node || node.nodeType !== 1 || isExcludedResultNode(node)) return null;
    const links = node.querySelectorAll ? node.querySelectorAll("a.gs-title") : [];
    let titleLink = null;
    let fallbackLink = null;
    for (let i = 0; i < links.length; i += 1) {
      if (!fallbackLink) fallbackLink = links[i];
      if (collapseWhitespace(links[i].textContent)) {
        titleLink = links[i];
        break;
      }
    }
    if (!titleLink) titleLink = fallbackLink;
    if (!titleLink) return null;

    const title = collapseWhitespace(titleLink.textContent);
    const rawTarget = titleLink.getAttribute("data-ctorig") || titleLink.getAttribute("href") || "";
    const url = resolveElementUrl(rawTarget);
    if (!url) return null;

    const snippetNode = node.querySelector ? node.querySelector(".gs-snippet") : null;
    return {
      title: title,
      url: url,
      snippet: snippetNode ? collapseWhitespace(snippetNode.textContent) : "",
      timestamp: 0
    };
  }

  /**
   * Widget çalışırken Google, gcse-searchresults-only div'ini aynı id ile yeni bir
   * düğümle değiştirebilir (init anındaki referans DOM'dan çıkar). Kabı her seferinde
   * canlı DOM'dan bul; bulunamazsa init'teki referansa düş.
   */
  function getCseResultsHost() {
    const live = document.getElementById("sinyal-cse-results");
    if (live) return live;
    return elements.cseResults || null;
  }

  /**
   * Sonuçları DOM'dan okur. `resultNodes` rendered callback'inin bu aramaya ait
   * verdiği sonuç düğümleridir; verilmezse gizli kaptaki .gsc-webResult.gsc-result
   * düğümleri taranır.
   */
  function readRenderedResults(resultNodes) {
    const nodes = [];
    if (Array.isArray(resultNodes)) {
      resultNodes.forEach(function (entry) {
        if (!entry || entry.nodeType !== 1) return;
        if (entry.matches && entry.matches(".gsc-webResult.gsc-result")) {
          nodes.push(entry);
          return;
        }
        if (entry.querySelectorAll) {
          const found = entry.querySelectorAll(".gsc-webResult.gsc-result");
          for (let i = 0; i < found.length; i += 1) nodes.push(found[i]);
        }
      });
    } else {
      const host = getCseResultsHost();
      if (host) {
        const found = host.querySelectorAll(".gsc-webResult.gsc-result");
        for (let i = 0; i < found.length; i += 1) nodes.push(found[i]);
      }
    }

    const unique = [];
    const raw = [];
    nodes.forEach(function (node) {
      if (unique.indexOf(node) !== -1) return;
      unique.push(node);
      const item = readRenderedNode(node);
      if (item) raw.push(item);
    });
    return raw;
  }

  /** Google'ın "sonuç yok" DOM işareti gizli kapta var mı? */
  function hasRenderedNoResults() {
    const host = getCseResultsHost();
    if (!host) return false;
    if (host.querySelector(".gs-no-results-result")) return true;
    const text = normalizeForCompare(host.textContent || "");
    return text.indexOf("bu frekans için sinyal bulunamadı") !== -1 || text.indexOf("bu frekansta sinyal bulunamadı") !== -1;
  }

  /** Callback'in son çare olarak verdiği sonuç yükünü ham listeye çevirir. */
  function readCallbackResults(results) {
    return (Array.isArray(results) ? results : []).map(function (item) {
      return {
        title: (item && (item.titleNoFormatting || item.title)) || "",
        url: resolveElementUrl(item && item.url),
        snippet: (item && (item.contentNoFormatting || item.content)) || "",
        timestamp: extractResultTimestamp(item)
      };
    });
  }

  /** DOM'dan okunan sonuçlara callback metadata'sını (yayın tarihi vb.) eşleştirir. */
  function enrichDomResults(raw, callbackResults) {
    if (!raw.length || !Array.isArray(callbackResults) || !callbackResults.length) return raw;
    const byUrl = new Map();
    callbackResults.forEach(function (item) {
      const sourceUrl = resolveElementUrl(item && item.url);
      if (sourceUrl) byUrl.set(sourceUrl.replace(/\/+$/, ""), item);
    });
    raw.forEach(function (entry) {
      const source = byUrl.get(String(entry.url || "").replace(/\/+$/, ""));
      if (source) entry.timestamp = extractResultTimestamp(source);
    });
    return raw;
  }

  /**
   * Element ready callback'i: Google sonuçları hazır. false döndürürüz; böylece
   * Google varsayılan sonuç listesini gizli kabın DOM'una çizer, biz de rendered
   * callback'inde bu düğümleri okuruz.
   */
  function handleElementReady(query, results) {
    const pending = pendingElement;
    if (!pending || pending.id !== searchState.id) return false;
    if (normalizeForCompare(query) !== normalizeForCompare(pending.query)) return false;
    if (searchState.view !== "loading") return false;

    pending.ready = true;
    pending.callbackResults = Array.isArray(results) ? results.slice() : [];
    pending.expected = pending.callbackResults.length;

    /* Güvenlik ağı: rendered callback'i gelmezse kısa süre sonra gizli DOM'a bak,
       orada da sonuç yoksa callback yükünü son çare olarak kullan. */
    window.clearTimeout(pending.domTimer);
    pending.domTimer = window.setTimeout(function () {
      if (!pendingElement || pendingElement.id !== pending.id) return;
      if (pending.rendered) return;
      if (pending.id !== searchState.id || searchState.view !== "loading") return;

      const raw = enrichDomResults(readRenderedResults(null), pending.callbackResults);
      if (raw.length) {
        finishWithRawResults(raw, pending.criteria, pending.id, "element");
        return;
      }
      if (pending.expected === 0 || hasRenderedNoResults()) {
        finishWithRawResults([], pending.criteria, pending.id, "element");
        return;
      }
      finishWithRawResults(readCallbackResults(pending.callbackResults), pending.criteria, pending.id, "element");
    }, ELEMENT_RENDER_GRACE_MS);

    return false;
  }

  /**
   * Element rendered callback'i: Google sonuçları gizli DOM'a çizdikten sonra gelir.
   * Kartlar bu DOM düğümlerinden (a.gs-title, data-ctorig, .gs-snippet) okunur.
   */
  function handleElementRendered(query, resultNodes) {
    const pending = pendingElement;
    if (!pending || pending.id !== searchState.id) return;
    if (normalizeForCompare(query) !== normalizeForCompare(pending.query)) return;
    if (searchState.view !== "loading") return;
    if (!pending.ready) return;

    pending.rendered = true;
    clearPendingDomTimer();

    /* Bu aramaya ait düğüm listesi boş olabilir (sonuç yok); bu yüzden yalnızca
       rendered'in verdiği düğümler okunur, kapta kalmış eski sonuçlara bakılmaz. */
    const nodes = Array.isArray(resultNodes) ? resultNodes : null;
    const raw = enrichDomResults(readRenderedResults(nodes), pending.callbackResults);
    finishWithRawResults(raw, pending.criteria, pending.id, "element");
  }

  /** index.html içindeki gcse-searchresults-only widget'ının hazır Element nesnesini döndürür. */
  function getCseElement() {
    try {
      const elementApi = window.google && window.google.search && window.google.search.cse && window.google.search.cse.element;
      if (!elementApi || typeof elementApi.getElement !== "function") return null;
      const element = elementApi.getElement(CSE_GNAME);
      if (!element || typeof element.execute !== "function") return null;
      return element;
    } catch (error) {
      return null;
    }
  }

  /** CSE betiği sayfa açılırken async yüklenir; widget hazır olana kadar kısa aralıklarla yoklar. */
  function waitForElement(timeoutMs) {
    return new Promise(function (resolve, reject) {
      const startedAt = Date.now();
      function check() {
        const element = getCseElement();
        if (element) {
          resolve(element);
          return;
        }
        if (Date.now() - startedAt >= timeoutMs) {
          reject(new Error("timeout"));
          return;
        }
        window.setTimeout(check, 120);
      }
      check();
    });
  }

  function clearPendingDomTimer() {
    if (pendingElement && pendingElement.domTimer) {
      window.clearTimeout(pendingElement.domTimer);
      pendingElement.domTimer = 0;
    }
  }

  function finishSearchError(searchId) {
    if (searchId !== null && searchId !== searchState.id) return;
    if (searchState.view !== "loading") return;
    clearPendingDomTimer();
    pendingElement = null;
    window.clearTimeout(elementTimer);
    searchState.view = "error";
    elements.results.setAttribute("aria-busy", "false");
    renderSearchError();
    elements.resultsStatus.textContent = "Sonuçlar alınamadı.";
    elements.searchFeedback.textContent = "Google araması yanıt vermedi; birkaç saniye sonra tekrar dene.";
    updateQuotaUI();
  }

  function startElementSearch(criteria, searchId) {
    if (!getCseId()) {
      finishSearchError(searchId);
      return;
    }

    elements.cseShell.hidden = false;
    const elementQuery = buildElementQuery(criteria);
    pendingElement = {
      id: searchId,
      query: elementQuery,
      criteria: criteria,
      ready: false,
      rendered: false,
      callbackResults: [],
      expected: 0,
      domTimer: 0
    };
    window.clearTimeout(elementTimer);
    const timeoutMs = getConfigNumber("SEARCH_TIMEOUT_MS", 12000, 4000, 30000);
    elementTimer = window.setTimeout(function () {
      if (searchId !== searchState.id || searchState.view !== "loading") return;
      if (pendingElement && pendingElement.id === searchId) {
        pendingElement = null;
        finishSearchError(searchId);
      }
    }, timeoutMs + 500);

    waitForElement(timeoutMs).then(function (element) {
      if (searchId !== searchState.id || searchState.view !== "loading") return;
      if (!pendingElement || pendingElement.id !== searchId) return;
      try {
        element.execute(elementQuery);
      } catch (error) {
        window.clearTimeout(elementTimer);
        pendingElement = null;
        finishSearchError(searchId);
      }
    }).catch(function () {
      if (searchId !== searchState.id || searchState.view !== "loading") return;
      window.clearTimeout(elementTimer);
      pendingElement = null;
      finishSearchError(searchId);
    });
  }

  function finishWithRawResults(raw, criteria, searchId, mode) {
    if (searchId !== searchState.id || searchState.view !== "loading") return;
    clearPendingDomTimer();
    window.clearTimeout(elementTimer);
    pendingElement = null;

    const processed = processResults(raw, criteria);
    searchState.view = processed.results.length ? "cards" : "empty";
    elements.results.setAttribute("aria-busy", "false");
    setModePill(mode);
    elements.resultsExtra.replaceChildren();

    if (!processed.results.length) {
      renderEmptyState(processed.stats, criteria);
      elements.resultsStatus.textContent = "Eşleşen sinyal bulunamadı.";
      elements.searchFeedback.textContent = "Bu frekans için eşleşme bulunamadı.";
      updateQuotaUI();
      return;
    }

    renderCards(processed.results, criteria);
    elements.resultsStatus.textContent = renderStatsText(processed.results.length, processed.stats);
    elements.searchFeedback.textContent = processed.results.length + " sinyal yakalandı. Kartlardan profilini doğrula.";
    renderSuccessExtra(criteria);
    updateQuotaUI();
  }

  function runSearch(criteria) {
    if (!hasCriteria(criteria)) return;
    searchState.id += 1;
    const searchId = searchState.id;
    searchState.criteria = criteria;
    searchState.view = "loading";
    pendingElement = null;
    window.clearTimeout(elementTimer);

    showResultsShell(criteria);
    renderSkeleton();
    revealResultsIfNeeded();
    elements.results.setAttribute("aria-busy", "true");
    elements.resultsStatus.textContent = "";
    elements.searchFeedback.textContent = "Sinyaller taranıyor…";
    startElementSearch(criteria, searchId);
  }

  /* ------------------------------------------------------------------ *
   * 3. AŞAMA — TOPLULUK DEFTERİ: YORUM VE ÖNERİ FORMU (GITHUB ISSUES)
   * ------------------------------------------------------------------ */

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

  const feedbackState = { loading: false, loaded: false, observer: null, items: [] };

  function getFeedbackFormValues() {
    const checked = document.querySelector('input[name="feedback-type"]:checked');
    const type = checked && Object.prototype.hasOwnProperty.call(FEEDBACK.types, checked.value) ? checked.value : "yorum";
    const name = String(elements.feedbackName ? elements.feedbackName.value : "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, FEEDBACK.nameMax);
    const message = String(elements.feedbackMessage ? elements.feedbackMessage.value : "")
      .replace(/\r\n/g, "\n")
      .trim()
      .slice(0, FEEDBACK.maxLength);
    return { type: type, name: name, message: message };
  }

  /** Yorum/öneriyi önceden doldurulmuş bir GitHub issue taslağına dönüştürür. */
  function buildFeedbackIssueUrl(values) {
    const type = values && Object.prototype.hasOwnProperty.call(FEEDBACK.types, values.type) ? values.type : "yorum";
    const meta = FEEDBACK.types[type];
    const name = String((values && values.name) || "").replace(/\s+/g, " ").trim().slice(0, FEEDBACK.nameMax) || "anonim";
    const message = String((values && values.message) || "").replace(/\r\n/g, "\n").trim().slice(0, FEEDBACK.maxLength);
    const headline = message.split("\n")[0].slice(0, 56).trim();
    const title = meta.titlePrefix + (headline ? " " + headline : " Sinyal topluluk defteri");
    const body = message + "\n\n---\nRumuz: " + name + "\nSinyal Topluluk Defteri üzerinden gönderildi.";
    const params = new URLSearchParams();
    params.set("title", title);
    params.set("body", body);
    params.set("labels", meta.issueLabel);
    return "https://github.com/" + FEEDBACK.owner + "/" + FEEDBACK.repo + "/issues/new?" + params.toString();
  }

  function buildFeedbackPlainText(values) {
    const type = values && Object.prototype.hasOwnProperty.call(FEEDBACK.types, values.type) ? values.type : "yorum";
    const name = String((values && values.name) || "").replace(/\s+/g, " ").trim().slice(0, FEEDBACK.nameMax) || "anonim";
    const message = String((values && values.message) || "").replace(/\r\n/g, "\n").trim().slice(0, FEEDBACK.maxLength);
    return FEEDBACK.types[type].titlePrefix + " " + message + "\n\nRumuz: " + name + " · Sinyal Topluluk Defteri";
  }

  function setFeedbackStatus(message, tone) {
    if (!elements.feedbackStatus) return;
    elements.feedbackStatus.textContent = message || "";
    elements.feedbackStatus.classList.toggle("is-warn", tone === "warn");
  }

  function updateFeedbackCounter() {
    if (!elements.feedbackMessage || !elements.feedbackCount) return;
    const length = elements.feedbackMessage.value.length;
    elements.feedbackCount.textContent = length + " / " + FEEDBACK.maxLength;
    elements.feedbackCount.classList.toggle("is-near", length >= FEEDBACK.maxLength - 50);
  }

  function openFeedbackIssue(url) {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  function handleFeedbackSubmit(event) {
    event.preventDefault();
    const values = getFeedbackFormValues();
    if (!values.message) {
      setFeedbackStatus("Önce bir yorum veya öneri yaz.", "warn");
      if (elements.feedbackMessage) elements.feedbackMessage.focus();
      return;
    }
    const meta = FEEDBACK.types[values.type];
    openFeedbackIssue(buildFeedbackIssueUrl(values));
    setFeedbackStatus(meta.titlePrefix + " gönderin yeni sekmede GitHub’da açıldı. Paylaşımı tamamlamak için “Submit new issue” düğmesine bas.", "");
    showToast("GitHub gönderi sayfası yeni sekmede açıldı.");
  }

  function handleFeedbackCopy() {
    const values = getFeedbackFormValues();
    if (!values.message) {
      setFeedbackStatus("Kopyalamak için önce bir yorum veya öneri yaz.", "warn");
      if (elements.feedbackMessage) elements.feedbackMessage.focus();
      return;
    }
    copyWithFallback(buildFeedbackPlainText(values)).then(function (copied) {
      if (copied) {
        setFeedbackStatus("Yorumun panoya kopyalandı. İstediğin yerde paylaşabilirsin.", "");
        showToast("Yorumun panoya kopyalandı.");
      } else {
        setFeedbackStatus("Panoya kopyalanamadı. Mesajı seçip elle kopyalayabilirsin.", "warn");
      }
    });
  }

  function getFeedbackApiUrl() {
    return "https://api.github.com/repos/" + FEEDBACK.owner + "/" + FEEDBACK.repo + "/issues?state=all&per_page=" + FEEDBACK.listLimit + "&sort=created&direction=desc";
  }

  /** GitHub issue kaydını defter öğesine çevirir; yalnızca [Yorum]/[Öneri] başlıklarını kabul eder. */
  function parseFeedbackIssue(issue) {
    if (!issue || issue.pull_request) return null;
    const title = String(issue.title || "").trim();
    let type = "";
    if (title.indexOf("[Yorum]") === 0) type = "yorum";
    else if (title.indexOf("[Öneri]") === 0) type = "oneri";
    else return null;

    const body = String(issue.body || "").replace(/\r\n/g, "\n");
    const marker = /(?:^|\n)\s*---\s*\n\s*Rumuz:\s*([^\n]*)/i.exec(body);
    let message = body;
    let name = "";
    if (marker) {
      message = body.slice(0, marker.index).trim();
      name = String(marker[1] || "").trim().slice(0, FEEDBACK.nameMax);
    } else {
      message = body.trim();
    }
    if (!message) return null;

    const safeName = name.replace(/[<>]/g, "").trim() || "anonim";
    const htmlUrl = typeof issue.html_url === "string" && /^https:\/\/github\.com\//.test(issue.html_url) ? issue.html_url : "";

    return {
      id: Number.isFinite(issue.id) ? issue.id : 0,
      type: type,
      name: safeName,
      message: message.slice(0, FEEDBACK.maxLength),
      url: htmlUrl,
      createdAt: typeof issue.created_at === "string" ? issue.created_at : ""
    };
  }

  function formatFeedbackDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" }).format(date);
    } catch (error) {
      return date.toISOString().slice(0, 10);
    }
  }

  function readFeedbackCache() {
    try {
      const raw = window.localStorage.getItem(FEEDBACK.cacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items)) return null;
      return {
        fetchedAt: Number.isFinite(parsed.fetchedAt) ? parsed.fetchedAt : 0,
        items: parsed.items.filter(function (item) {
          return item && typeof item.message === "string" && typeof item.type === "string";
        }).slice(0, FEEDBACK.listLimit)
      };
    } catch (error) {
      return null;
    }
  }

  function writeFeedbackCache(items) {
    try {
      window.localStorage.setItem(FEEDBACK.cacheKey, JSON.stringify({ fetchedAt: Date.now(), items: items.slice(0, FEEDBACK.listLimit) }));
    } catch (error) {
      /* Depolama kapalıysa defter yine de bu oturumda görünür. */
    }
  }

  function renderFeedbackItems(items) {
    if (!elements.feedbackList) return;
    elements.feedbackList.textContent = "";
    if (!items.length) {
      elements.feedbackList.appendChild(createEl("p", "feedback-empty", "Henüz yorum yok. İlk yorumu sen bırak."));
      return;
    }
    items.forEach(function (item) {
      const meta = FEEDBACK.types[item.type] || FEEDBACK.types.yorum;
      const typeClass = item.type === "oneri" ? "oneri" : "yorum";
      const card = createEl("article", "feedback-item");
      const head = createEl("div", "feedback-item__head");
      head.appendChild(createEl("span", "feedback-item__type feedback-item__type--" + typeClass, meta.label));
      head.appendChild(createEl("span", "feedback-item__name", String(item.name || "anonim").slice(0, FEEDBACK.nameMax)));
      const dateText = formatFeedbackDate(item.createdAt);
      if (dateText) head.appendChild(createEl("span", "feedback-item__date", dateText));
      card.appendChild(head);
      card.appendChild(createEl("p", "feedback-item__text", String(item.message || "").slice(0, FEEDBACK.maxLength)));
      if (item.url && /^https:\/\/github\.com\//.test(item.url)) {
        const link = createEl("a", "feedback-item__link", "GitHub’da görüntüle →");
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        card.appendChild(link);
      }
      elements.feedbackList.appendChild(card);
    });
  }

  function renderFeedbackError(message) {
    if (!elements.feedbackList) return;
    elements.feedbackList.textContent = "";
    elements.feedbackList.appendChild(createEl("p", "feedback-empty feedback-empty--error", message));
  }

  function loadFeedback(options) {
    const force = Boolean(options && options.force);
    if (!elements.feedbackList || feedbackState.loading) return;

    const cached = readFeedbackCache();
    if (cached) {
      renderFeedbackItems(cached.items);
      feedbackState.items = cached.items;
      feedbackState.loaded = true;
      if (!force && Date.now() - cached.fetchedAt < FEEDBACK.cacheTtlMs) return;
    }

    feedbackState.loading = true;
    if (elements.feedbackRefresh) {
      elements.feedbackRefresh.disabled = true;
      elements.feedbackRefresh.textContent = "Yükleniyor…";
    }

    fetch(getFeedbackApiUrl(), {
      headers: { "Accept": "application/vnd.github+json" },
      cache: "no-store"
    })
      .then(function (response) {
        if (!response.ok) throw new Error("github-http-" + response.status);
        return response.json();
      })
      .then(function (data) {
        if (!Array.isArray(data)) throw new Error("github-shape");
        const items = data.map(parseFeedbackIssue).filter(Boolean).slice(0, FEEDBACK.listLimit);
        writeFeedbackCache(items);
        renderFeedbackItems(items);
        feedbackState.items = items;
        feedbackState.loaded = true;
      })
      .catch(function () {
        if (cached) return;
        renderFeedbackError("Topluluk defteri şu an yüklenemedi. GitHub API’sine ulaşılamıyor olabilir; birkaç saniye sonra “Yenile”ye bas.");
      })
      .then(function () {
        feedbackState.loading = false;
        if (elements.feedbackRefresh) {
          elements.feedbackRefresh.disabled = false;
          elements.feedbackRefresh.textContent = "Yenile";
        }
      });
  }

  function initFeedback() {
    if (!elements.feedbackForm || !elements.feedbackList) return;
    updateFeedbackCounter();
    elements.feedbackForm.addEventListener("submit", handleFeedbackSubmit);
    if (elements.feedbackCopy) elements.feedbackCopy.addEventListener("click", handleFeedbackCopy);
    if (elements.feedbackMessage) elements.feedbackMessage.addEventListener("input", updateFeedbackCounter);
    if (elements.feedbackRefresh) {
      elements.feedbackRefresh.addEventListener("click", function () { loadFeedback({ force: true }); });
    }

    if (elements.community && "IntersectionObserver" in window) {
      feedbackState.observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          if (feedbackState.observer) {
            feedbackState.observer.disconnect();
            feedbackState.observer = null;
          }
          loadFeedback({});
        });
      }, { rootMargin: "280px 0px" });
      feedbackState.observer.observe(elements.community);
    } else {
      loadFeedback({});
    }
  }

  /** index.html'deki __gcse köprüsünün çağırdığı callback'ler; widget'ın gizli DOM'undan okunan sonuçları kartlara aktarır. */
  function registerCseHooks() {
    window.__sinyalCseStarting = function (gname, query) {
      if (gname !== CSE_GNAME) return query;
      return query;
    };
    window.__sinyalCseReady = function (gname, query, promos, results) {
      if (gname !== CSE_GNAME) return false;
      /* false: Google varsayılan sonuç listesini gizli kabın DOM'una çizsin. */
      return handleElementReady(query, results);
    };
    window.__sinyalCseRendered = function (gname, query, promos, resultNodes) {
      if (gname !== CSE_GNAME) return undefined;
      handleElementRendered(query, resultNodes);
      return undefined;
    };
  }

  /** Tanılama ve test için salt okunur yardımcı köprü; CONFIG alanı bilinçli olarak canlıdır. */
  function exposePublicApi() {
    window.Sinyal = {
      version: "3.1.1",
      CONFIG: CONFIG,
      compileQuery: buildSearchQuery,
      buildElementQuery: buildElementQuery,
      buildDorkUrl: buildSearchUrl,
      getCseElement: getCseElement,
      readRenderedResults: readRenderedResults,
      parseProfile: parseProfile,
      resolveElementUrl: resolveElementUrl,
      findSpamTerm: findSpamTerm,
      processResults: processResults,
      shuffle: shuffle,
      buildFeedbackIssueUrl: buildFeedbackIssueUrl,
      parseFeedbackIssue: parseFeedbackIssue
    };
  }

  registerCseHooks();
  exposePublicApi();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();