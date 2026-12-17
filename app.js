(function () {
  "use strict";

  const PLATFORMS = Object.freeze({
    all: { label: "Tüm platformlar", domain: "" },
    instagram: { label: "Instagram", domain: "instagram.com" },
    x: { label: "X / Twitter", domain: "x.com" },
    reddit: { label: "Reddit", domain: "reddit.com" },
    threads: { label: "Threads", domain: "threads.net" }
  });

  const STORAGE_KEYS = Object.freeze({
    recent: "sinyal:recent-searches:v1",
    favorites: "sinyal:favorite-searches:v1",
    profileViews: "sinyal:profile-views:v1"
  });

  /**
   * SİNYAL 2.0 — ARAMA AYARLARI
   * Kurulum adımları: SETUP_CSE.md
   *
   * GOOGLE_CSE_ID   : Programmable Search Engine kimliği (cx). Element modu için tek başına yeterlidir.
   * GOOGLE_API_KEY  : Custom Search JSON API anahtarı. Yalnızca API erişimi olan projelerde doldur.
   * İkisi birlikte doluysa JSON API, yalnızca CSE ID doluysa Element API kullanılır.
   * Hiçbiri dolu değilse veya istek başarısız olursa Yedek Arama Modu (Google Dork) devreye girer.
   */
  const CONFIG = {
    GOOGLE_CSE_ID: "4538487a101944674",
    GOOGLE_API_KEY: "",
    CSE_SCRIPT_URL: "https://cse.google.com/cse.js",
    MAX_DAILY_PROFILE_VIEWS: 10,
    RESULT_LIMIT: 10,
    SEARCH_TIMEOUT_MS: 12000
  };

  const CUSTOM_SEARCH_ENDPOINT = "https://customsearch.googleapis.com/customsearch/v1";
  const CSE_GNAME = "sinyal-results";

  const PLATFORM_BADGES = Object.freeze({
    instagram: "Instagram",
    x: "X",
    reddit: "Reddit",
    threads: "Threads"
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
  const ALL_PLATFORM_QUERY = "(site:instagram.com OR site:x.com OR site:reddit.com OR site:threads.net)";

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
    return signal;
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
      : "#sinyal [sehir] [ilgi_alani]";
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
    threads: new Set(["t", "search", "about", "login", "signup", "privacy", "terms", "explore", "activity", "insights", "settings"])
  };

  const HANDLE_FALLBACK = {
    instagram: /(?:^|[\s(\[])\@([A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?)/,
    threads: /(?:^|[\s(\[])\@([A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?)/,
    x: /(?:^|[\s(\[])\@([A-Za-z0-9_]{1,15})/,
    reddit: /(?:^|[\s(\[])(?:u\/|user\/)([A-Za-z0-9_-]{2,32})/
  };

  const TURKISH_CHAR_CLASSES = Object.freeze({
    a: "[aA]", b: "[bB]", c: "[cCçÇ]", d: "[dD]", e: "[eE]", g: "[gGğĞ]", h: "[hH]",
    i: "[iIİı]", k: "[kK]", l: "[lL]", m: "[mM]", n: "[nN]", o: "[oOöÖ]", p: "[pP]",
    r: "[rR]", s: "[sSşŞ]", t: "[tT]", u: "[uUüÜ]", v: "[vV]", y: "[yY]", z: "[zZ]"
  });

  const searchState = { id: 0, criteria: null, view: "idle", abortController: null, fallbackReason: "" };
  let pendingElement = null;
  let elementTimer = 0;
  let cseLoaderPromise = null;
  let cseRendered = false;
  let memoryProfileViews = null;

  function getConfigNumber(name, fallback, min, max) {
    const value = Number(CONFIG[name]);
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.floor(value)));
  }

  function isValidCseId(value) {
    return /^[A-Za-z0-9_-]{6,64}(?::[A-Za-z0-9_-]{4,64})?$/.test(String(value || ""));
  }

  function isValidApiKey(value) {
    return /^[A-Za-z0-9_-]{20,128}$/.test(String(value || ""));
  }

  function resolveEngineMode() {
    const cseId = String(CONFIG.GOOGLE_CSE_ID || "").trim();
    const apiKey = String(CONFIG.GOOGLE_API_KEY || "").trim();

    if (!cseId) return { mode: "fallback", reason: "no-config", cseId: "", apiKey: "" };
    if (!isValidCseId(cseId)) return { mode: "fallback", reason: "invalid-cse-id", cseId: "", apiKey: "" };
    if (apiKey && isValidApiKey(apiKey)) return { mode: "json", reason: "", cseId: cseId, apiKey: apiKey };
    return { mode: "element", reason: "", cseId: cseId, apiKey: "" };
  }

  function buildCseScriptUrl(cseId) {
    const fallback = "https://cse.google.com/cse.js";
    let base = String(CONFIG.CSE_SCRIPT_URL || fallback).trim() || fallback;
    try {
      const resolved = new URL(base, window.location.href);
      if (resolved.protocol !== "https:" && resolved.protocol !== "http:") base = fallback;
    } catch (error) {
      base = fallback;
    }
    return base + (base.indexOf("?") === -1 ? "?" : "&") + "cx=" + encodeURIComponent(cseId);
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

  function buildApiUrl(criteria, engine) {
    const params = new URLSearchParams();
    params.set("key", engine.apiKey);
    params.set("cx", engine.cseId);
    params.set("q", buildSearchQuery(criteria));
    params.set("num", String(getConfigNumber("RESULT_LIMIT", 10, 1, 10)));
    params.set("hl", "tr");
    params.set("safe", "active");
    if (criteria.time === "recent") params.set("dateRestrict", "m1");
    return CUSTOM_SEARCH_ENDPOINT + "?" + params.toString();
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
    return "";
  }

  function isValidHandle(platform, value) {
    if (!value || typeof value !== "string") return false;
    if (platform === "instagram" || platform === "threads") {
      return /^[A-Za-z0-9._]{1,30}$/.test(value) && value.charAt(0) !== "." && value.charAt(value.length - 1) !== "." && value.indexOf("..") === -1;
    }
    if (platform === "x") return /^[A-Za-z0-9_]{1,15}$/.test(value);
    if (platform === "reddit") return /^[A-Za-z0-9_-]{2,32}$/.test(value);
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
    return "https://www.threads.net/@" + encoded;
  }

  /**
   * Ham arama sonucu URL'sinden platformu, kullanıcı adını ve güvenli profil bağlantısını çıkarır.
   * Yalnızca desteklenen dört platforma ait http(s) bağlantılarını kabul eder.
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
      profileUrl = profilePageUrl(platform, username);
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
    elements.limitWarning.hidden = !(full && searchState.view === "cards" && !elements.results.hidden);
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

  /* Sonuç alanı: yükleme, kartlar, boş durum ve yedek mod arayüzü. */

  const FALLBACK_MESSAGES = Object.freeze({
    "no-config": "Canlı kart görünümü için Google CSE kimliği henüz tanımlanmamış. Arama komutun hazır; Google Dork sonucunu tek tıkla yeni sekmede açabilirsin.",
    "invalid-cse-id": "CONFIG.GOOGLE_CSE_ID geçersiz görünüyor. Kimliği SETUP_CSE.md rehberine göre kontrol et.",
    quota: "Google'ın günlük ücretsiz arama kotası doldu veya istek sınırına ulaşıldı. Kart görünümü geçici olarak kullanılamıyor.",
    access: "Bu proje Custom Search JSON API'ye erişemiyor olabilir (API yeni projelere kapalı). GOOGLE_API_KEY alanını boş bırakıp CSE Element modunu kullanabilirsin.",
    "api-key": "API anahtarı reddedildi. Anahtar kısıtlarını ve CONFIG değerlerini kontrol et ya da API anahtarını boş bırak.",
    network: "CSE servisine ulaşılamadı (ağ, reklam engelleyici veya tarayıcı engeli olabilir).",
    timeout: "Sinyaller zamanında dönmedi. Google Dork sonucunu doğrudan açabilirsin.",
    "script-load": "CSE Element betiği yüklenemedi (ağ veya reklam engelleyici olabilir).",
    element: "CSE Element motoru başlatılamadı. CSE kimliğini ve site ayarlarını kontrol et.",
    http: "Arama servisi beklenmeyen bir yanıt döndürdü."
  });

  const MODE_LABELS = Object.freeze({ json: "JSON API", element: "CSE Element", fallback: "Yedek Mod" });

  function normalizeForCompare(value) {
    return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function delay(milliseconds) {
    return new Promise(function (resolve) { window.setTimeout(resolve, milliseconds); });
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
    const safeMode = MODE_LABELS[mode] ? mode : "fallback";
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

  function showResultsShell(criteria, modeInfo) {
    elements.results.hidden = false;
    elements.resultsContext.textContent = buildResultsContext(criteria);
    setModePill(modeInfo.mode);
    elements.quotaBar.hidden = false;
    if (modeInfo.mode !== "element" && !cseRendered) elements.cseShell.hidden = true;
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
    openLink.append(document.createTextNode("Yedek aramayı Google'da aç"), createIcon("external"));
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

  function renderFallback(reason, criteria) {
    const panel = createEl("div", "results-message results-message--fallback");
    const iconWrap = createEl("span", "results-message__icon results-message__icon--amber");
    iconWrap.appendChild(createIcon("radar"));

    const actions = createEl("div", "results-message__actions");
    const openLink = createEl("a", "results-action results-action--primary");
    openLink.href = buildSearchUrl(criteria);
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";
    openLink.append(document.createTextNode("Yedek aramayı Google'da aç"), createIcon("external"));

    const copyButton = createEl("button", "results-action results-action--ghost");
    copyButton.type = "button";
    copyButton.dataset.resultAction = "copy-query";
    copyButton.append(createIcon("copy"), document.createTextNode("Komutu kopyala"));
    actions.append(openLink, copyButton);

    const setupNote = reason === "no-config" || reason === "invalid-cse-id"
      ? "Canlı kartlar için app.js içindeki CONFIG alanına CSE kimliğini ekle. Kurulum: SETUP_CSE.md"
      : "Google araması yanıt vermedi. Birkaç saniye sonra tekrar dene; sorun sürerse ağını veya reklam engelleyicini kontrol et.";
    panel.append(
      iconWrap,
      createEl("h3", null, "Yedek Arama Modu devrede"),
      createEl("p", null, FALLBACK_MESSAGES[reason] || FALLBACK_MESSAGES.http),
      actions,
      createEl("p", "results-message__note", setupNote)
    );
    elements.resultsGrid.replaceChildren(panel);
    elements.resultsExtra.replaceChildren();
  }

  function showLimitWarning() {
    if (elements.limitWarning) elements.limitWarning.hidden = false;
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
        showLimitWarning();
        showToast(LIMIT_TOAST);
        return;
      }

      updateQuotaUI();
      if (decision.reachedLimit) showToast(LIMIT_TOAST);
      return;
    }

    const actionButton = target.closest("button[data-result-action]");
    if (event.type === "click" && actionButton && actionButton.dataset.resultAction === "copy-query" && searchState.criteria) {
      copyWithFallback(buildSearchQuery(searchState.criteria)).then(function (copied) {
        showToast(copied ? "Arama komutu panoya kopyalandı." : "Kopyalama engellendi; komutu elle seçebilirsin.");
      });
    }
  }

  /* Arama yürütme: JSON API, Element API ve yedek mod. */

  function classifyApiError(status, data) {
    const firstError = data && data.error && Array.isArray(data.error.errors) ? data.error.errors[0] : null;
    const reason = firstError && firstError.reason ? String(firstError.reason) : "";
    const message = data && data.error && data.error.message ? String(data.error.message) : "";

    if (status === 429 || /dailyLimitExceeded|rateLimitExceeded|quotaExceeded|limitExceeded/i.test(reason)) return "quota";
    if (status === 400 || /keyInvalid|apiKeyInvalid|ipRefererBlocked|keyRestriction/i.test(reason) || /API key/i.test(message)) return "api-key";
    if (status === 403) return "access";
    return "http";
  }

  async function fetchJsonSearch(criteria, searchId) {
    const engine = resolveEngineMode();
    if (engine.mode !== "json") {
      finishFallback(engine.reason || "http", criteria, searchId);
      return;
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    searchState.abortController = controller;
    const timeoutMs = getConfigNumber("SEARCH_TIMEOUT_MS", 12000, 4000, 30000);
    const timeoutId = window.setTimeout(function () {
      if (controller) controller.abort();
    }, timeoutMs);
    const startedAt = Date.now();
    let data = null;

    try {
      const response = await window.fetch(buildApiUrl(criteria, engine), {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: controller ? controller.signal : undefined
      });
      data = await response.json().catch(function () { return null; });
      if (!response.ok) {
        if (searchId !== searchState.id) return;
        finishFallback(classifyApiError(response.status, data), criteria, searchId);
        return;
      }
    } catch (error) {
      if (searchId !== searchState.id) return;
      finishFallback(error && error.name === "AbortError" ? "timeout" : "network", criteria, searchId);
      return;
    } finally {
      window.clearTimeout(timeoutId);
    }

    if (searchId !== searchState.id) return;
    const elapsed = Date.now() - startedAt;
    if (elapsed < 420) await delay(420 - elapsed);
    if (searchId !== searchState.id) return;
    searchState.abortController = null;

    const items = data && Array.isArray(data.items) ? data.items.slice(0, 10) : [];
    const raw = items.map(function (item) {
      return {
        title: (item && (item.title || item.htmlTitle)) || "",
        url: (item && item.link) || "",
        snippet: (item && (item.snippet || item.htmlSnippet)) || "",
        timestamp: extractResultTimestamp(item)
      };
    });
    finishWithRawResults(raw, criteria, searchId, "json");
  }

  /** Element API sonuç hazır olduğunda çağrılır; Google'ın organik listesini gizleyip kendi kartlarımızı basar. */
  function handleElementReady(query, results) {
    const pending = pendingElement;
    if (!pending || pending.id !== searchState.id) return;
    if (normalizeForCompare(query) !== normalizeForCompare(pending.query)) return;
    if (searchState.view !== "loading") return;

    window.clearTimeout(elementTimer);
    pendingElement = null;

    const raw = (Array.isArray(results) ? results : []).map(function (item) {
      return {
        title: (item && (item.titleNoFormatting || item.title)) || "",
        url: resolveElementUrl(item && item.url),
        snippet: (item && (item.contentNoFormatting || item.content)) || "",
        timestamp: extractResultTimestamp(item)
      };
    });
    finishWithRawResults(raw, pending.criteria, pending.id, "element");
  }

  function ensureElementApi(cseId) {
    if (cseLoaderPromise) return cseLoaderPromise;

    cseLoaderPromise = new Promise(function (resolve, reject) {
      let settled = false;
      const timeoutMs = getConfigNumber("SEARCH_TIMEOUT_MS", 12000, 4000, 30000);
      const loaderTimer = window.setTimeout(function () { fail("timeout"); }, timeoutMs);

      function succeed() {
        if (settled) return;
        settled = true;
        window.clearTimeout(loaderTimer);
        resolve(true);
      }

      function fail(reason) {
        if (settled) return;
        settled = true;
        window.clearTimeout(loaderTimer);
        reject(new Error(reason));
      }

      window.__gcse = window.__gcse || {};
      window.__gcse.parsetags = "explicit";
      window.__gcse.initializationCallback = function () {
        const render = function () {
          try {
            const elementApi = window.google && window.google.search && window.google.search.cse && window.google.search.cse.element;
            if (!elementApi) {
              fail("element");
              return;
            }
            if (!cseRendered) {
              elementApi.render({
                div: "sinyal-cse-results",
                tag: "searchresults-only",
                gname: CSE_GNAME,
                attributes: {
                  linkTarget: "_blank",
                  noResultsString: "Bu frekansta sinyal yok.",
                  resultSetSize: "10",
                  safeSearch: "active"
                }
              });
              cseRendered = true;
            }
            const element = elementApi.getElement(CSE_GNAME);
            if (!element) {
              fail("element");
              return;
            }
            succeed();
          } catch (error) {
            fail("element");
          }
        };

        if (document.readyState === "complete") {
          render();
        } else if (window.google && typeof window.google.setOnLoadCallback === "function") {
          window.google.setOnLoadCallback(render, true);
        } else {
          window.addEventListener("load", render, { once: true });
        }
      };

      window.__gcse.searchCallbacks = window.__gcse.searchCallbacks || {};
      window.__gcse.searchCallbacks.web = {
        starting: function (gname, query) {
          if (gname !== CSE_GNAME) return query;
          return query;
        },
        ready: function (gname, query, promos, results) {
          if (gname !== CSE_GNAME) return false;
          handleElementReady(query, results);
          return true;
        }
      };

      const existing = document.querySelector("script[data-sinyal-cse]");
      if (existing) {
        const loaded = window.google && window.google.search && window.google.search.cse && window.google.search.cse.element;
        if (cseRendered && loaded) {
          succeed();
        } else if (typeof window.__gcse.initializationCallback === "function") {
          window.__gcse.initializationCallback();
        }
        return;
      }

      const script = document.createElement("script");
      script.async = true;
      script.src = buildCseScriptUrl(cseId);
      script.dataset.sinyalCse = "true";
      script.addEventListener("load", function () {
        window.setTimeout(function () {
          if (!settled && !cseRendered && typeof window.__gcse.initializationCallback === "function") {
            try {
              window.__gcse.initializationCallback();
            } catch (error) {
              fail("element");
            }
          }
        }, 350);
      });
      script.addEventListener("error", function () { fail("script-load"); });
      document.head.appendChild(script);
    });

    return cseLoaderPromise;
  }

  function startElementSearch(criteria, searchId) {
    const engine = resolveEngineMode();
    if (engine.mode !== "element") {
      finishFallback(engine.reason || "http", criteria, searchId);
      return;
    }

    elements.cseShell.hidden = false;
    const elementQuery = buildElementQuery(criteria);
    pendingElement = { id: searchId, query: elementQuery, criteria: criteria };
    window.clearTimeout(elementTimer);
    const timeoutMs = getConfigNumber("SEARCH_TIMEOUT_MS", 12000, 4000, 30000);
    elementTimer = window.setTimeout(function () {
      if (searchId !== searchState.id || searchState.view !== "loading") return;
      if (pendingElement && pendingElement.id === searchId) {
        pendingElement = null;
        finishFallback("timeout", criteria, searchId);
      }
    }, timeoutMs + 500);

    ensureElementApi(engine.cseId).then(function () {
      if (searchId !== searchState.id || searchState.view !== "loading") return;
      if (!pendingElement || pendingElement.id !== searchId) return;
      try {
        const element = window.google.search.cse.element.getElement(CSE_GNAME);
        if (!element) throw new Error("element");
        element.execute(elementQuery);
      } catch (error) {
        window.clearTimeout(elementTimer);
        pendingElement = null;
        finishFallback("element", criteria, searchId);
      }
    }).catch(function (error) {
      if (searchId !== searchState.id || searchState.view !== "loading") return;
      window.clearTimeout(elementTimer);
      pendingElement = null;
      const reason = error && error.message ? error.message : "element";
      finishFallback(FALLBACK_MESSAGES[reason] ? reason : "element", criteria, searchId);
    });
  }

  function finishWithRawResults(raw, criteria, searchId, mode) {
    if (searchId !== searchState.id || searchState.view !== "loading") return;
    window.clearTimeout(elementTimer);
    pendingElement = null;

    const processed = processResults(raw, criteria);
    searchState.view = processed.results.length ? "cards" : "empty";
    searchState.fallbackReason = "";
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

  function finishFallback(reason, criteria, searchId) {
    if (searchId !== null && searchId !== searchState.id) return;
    if (searchState.view !== "loading") return;
    window.clearTimeout(elementTimer);
    pendingElement = null;
    searchState.abortController = null;
    searchState.view = "fallback";
    searchState.fallbackReason = reason;

    elements.results.setAttribute("aria-busy", "false");
    setModePill("fallback");
    if (!cseRendered) elements.cseShell.hidden = true;
    renderFallback(reason, criteria);
    elements.resultsStatus.textContent = "Yedek Arama Modu devrede.";
    elements.searchFeedback.textContent = "Yedek Arama Modu: Google Dork sonucunu tek tıkla yeni sekmede açabilirsin.";
    updateQuotaUI();
  }

  function runSearch(criteria) {
    if (!hasCriteria(criteria)) return;
    searchState.id += 1;
    const searchId = searchState.id;
    searchState.criteria = criteria;
    searchState.view = "loading";
    searchState.fallbackReason = "";
    pendingElement = null;
    window.clearTimeout(elementTimer);
    if (searchState.abortController) {
      try {
        searchState.abortController.abort();
      } catch (error) {
        /* Önceki istek zaten kapanmış olabilir. */
      }
      searchState.abortController = null;
    }

    const engine = resolveEngineMode();
    showResultsShell(criteria, engine);
    renderSkeleton();
    revealResultsIfNeeded();
    elements.results.setAttribute("aria-busy", "true");
    elements.resultsStatus.textContent = "";
    elements.searchFeedback.textContent = "Sinyaller taranıyor…";

    if (engine.mode === "json") {
      fetchJsonSearch(criteria, searchId);
      return;
    }
    if (engine.mode === "element") {
      startElementSearch(criteria, searchId);
      return;
    }
    finishFallback(engine.reason, criteria, searchId);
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

  /** Tanılama ve test için salt okunur yardımcı köprü; CONFIG alanı bilinçli olarak canlıdır. */
  function exposePublicApi() {
    window.Sinyal = {
      version: "2.0.0",
      CONFIG: CONFIG,
      compileQuery: buildSearchQuery,
      buildDorkUrl: buildSearchUrl,
      buildApiUrl: function (criteria) {
        const engine = resolveEngineMode();
        return engine.mode === "json" ? buildApiUrl(criteria, engine) : "";
      },
      parseProfile: parseProfile,
      resolveElementUrl: resolveElementUrl,
      findSpamTerm: findSpamTerm,
      processResults: processResults,
      shuffle: shuffle,
      buildFeedbackIssueUrl: buildFeedbackIssueUrl,
      parseFeedbackIssue: parseFeedbackIssue
    };
  }

  exposePublicApi();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();