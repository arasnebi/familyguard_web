/**
 * Sinyal — Brave Search API köprüsü (Cloudflare Worker, tek dosya)
 * ---------------------------------------------------------------------------
 * Görev: Tarayıcıdan gelen CORS'lu GET isteğini Brave Search API'ye iletir.
 * Brave API anahtarı bu kodun içinde TUTULMAZ; Cloudflare panelinde
 * "Secret" olarak eklenen BRAVE_API_KEY ortam değişkeninden okunur.
 *
 * Kurulum (Dashboard):
 *   1. dash.cloudflare.com → Workers & Pages → Create → Create Worker
 *   2. İsim: sinyal-brave → Deploy → Edit code → bu dosyanın tamamını yapıştır → Deploy
 *   3. Settings → Variables and Secrets → Add:
 *        Type: Secret   Name: BRAVE_API_KEY   Value: <Brave Search API anahtarın>
 *   4. Worker adresini kopyala (ör. https://sinyal-brave.<hesap>.workers.dev)
 *   5. app.js içinde CONFIG.BRAVE_PROXY_URL alanına bu adresi yaz.
 *
 * İsteğe bağlı ortam değişkenleri:
 *   ALLOWED_ORIGINS : Virgülle ayrılmış ek kaynak adresleri (ör. https://ornek.com)
 *   BRAVE_TIMEOUT_MS: Brave'e giden isteğin zaman aşımı (varsayılan 9000 ms)
 *
 * Uç noktalar:
 *   GET /health   → { ok:true, service, configured }
 *   GET /search   → q, count (1-20), offset (0-9), country, search_lang, ui_lang,
 *                   safesearch (off|moderate|strict), freshness (pd|pw|pm|py)
 *   GET /         → /search ile aynı
 *
 * Güvenlik notları:
 *   - CORS yalnızca varsayılan olarak https://www.androforge.online ve
 *     https://androforge.online kaynaklarına açıktır; yerel geliştirme için
 *     http://localhost:* ve http://127.0.0.1:* kabul edilir.
 *   - Brave'den gelen yük sadeleştirilir; yalnızca title, url, description,
 *     page_age ve age alanları istemciye dönülür.
 *   - API anahtarı hiçbir yanıt gövdesine, başlığa veya log'a yazılmaz.
 */

const BRAVE_ENDPOINT = "https://api.search.brave.com/res/v1/web/search";
const SERVICE_NAME = "sinyal-brave-proxy";
const SERVICE_VERSION = "1.0.0";

const DEFAULT_ALLOWED_ORIGINS = Object.freeze([
  "https://www.androforge.online",
  "https://androforge.online"
]);
const LOCAL_ORIGIN_PATTERN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

const MAX_QUERY_LENGTH = 400;
const MAX_COUNT = 20;
const MAX_OFFSET = 9;
const ALLOWED_FRESHNESS = new Set(["pd", "pw", "pm", "py"]);
const ALLOWED_SAFESEARCH = new Set(["off", "moderate", "strict"]);
const COUNTRY_PATTERN = /^[A-Za-z]{2}$/;
const LANG_PATTERN = /^[A-Za-z]{2,3}(?:-[A-Za-z]{2,4})?$/;

function normalizeOrigin(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function getAllowedOrigins(env) {
  const configured = String((env && env.ALLOWED_ORIGINS) || "")
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);
  return new Set(DEFAULT_ALLOWED_ORIGINS.concat(configured));
}

function isOriginAllowed(origin, env) {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (getAllowedOrigins(env).has(normalized)) return true;
  return LOCAL_ORIGIN_PATTERN.test(normalized);
}

function buildCorsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Accept, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function jsonResponse(status, body, origin) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  if (origin) {
    const cors = buildCorsHeaders(origin);
    Object.keys(cors).forEach(function (key) { headers.set(key, cors[key]); });
  }
  return new Response(JSON.stringify(body), { status: status, headers: headers });
}

function readInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value == null ? "" : value), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function readTimeout(env) {
  const fallback = 9000;
  const parsed = Number.parseInt(String((env && env.BRAVE_TIMEOUT_MS) || ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(15000, Math.max(3000, parsed));
}

function toPublicResult(item) {
  if (!item || typeof item !== "object") return null;
  const url = String(item.url || "").trim();
  if (!url) return null;
  return {
    title: String(item.title || ""),
    url: url,
    description: String(item.description || ""),
    page_age: String(item.page_age || ""),
    age: String(item.age || "")
  };
}

export default {
  async fetch(request, env) {
    const runtimeEnv = env || {};
    const originHeader = normalizeOrigin(request.headers.get("Origin") || "");
    const originAllowed = originHeader ? isOriginAllowed(originHeader, runtimeEnv) : true;
    const corsOrigin = originHeader && originAllowed ? originHeader : "";

    /* Tarayıcı ön uçuş (preflight) isteği */
    if (request.method === "OPTIONS") {
      if (originHeader && !originAllowed) {
        return new Response(null, { status: 403 });
      }
      if (!originHeader) {
        return new Response(null, { status: 204, headers: { "Allow": "GET, OPTIONS" } });
      }
      return new Response(null, { status: 204, headers: buildCorsHeaders(originHeader) });
    }

    /* Yalnızca bu site dışındaki tarayıcı kaynakları reddedilir */
    if (originHeader && !originAllowed) {
      return jsonResponse(403, { error: "origin_not_allowed" }, "");
    }

    if (request.method !== "GET") {
      return jsonResponse(405, { error: "method_not_allowed" }, corsOrigin);
    }

    const requestUrl = new URL(request.url);
    const path = requestUrl.pathname.replace(/\/+$/, "") || "/";

    if (path === "/health") {
      return jsonResponse(200, {
        ok: true,
        service: SERVICE_NAME,
        version: SERVICE_VERSION,
        configured: Boolean(String(runtimeEnv.BRAVE_API_KEY || "").trim())
      }, corsOrigin);
    }

    if (path !== "/" && path !== "/search") {
      return jsonResponse(404, { error: "not_found" }, corsOrigin);
    }

    const q = String(requestUrl.searchParams.get("q") || "").trim();
    if (!q) {
      return jsonResponse(400, { error: "missing_query" }, corsOrigin);
    }
    if (q.length > MAX_QUERY_LENGTH) {
      return jsonResponse(400, { error: "query_too_long", max: MAX_QUERY_LENGTH }, corsOrigin);
    }

    const braveKey = String(runtimeEnv.BRAVE_API_KEY || "").trim();
    if (!braveKey) {
      return jsonResponse(500, { error: "brave_key_missing" }, corsOrigin);
    }

    const count = readInteger(requestUrl.searchParams.get("count"), MAX_COUNT, 1, MAX_COUNT);
    const offset = readInteger(requestUrl.searchParams.get("offset"), 0, 0, MAX_OFFSET);

    const countryParam = String(requestUrl.searchParams.get("country") || "tr").trim();
    const country = COUNTRY_PATTERN.test(countryParam) ? countryParam.toLowerCase() : "tr";

    const searchLangParam = String(requestUrl.searchParams.get("search_lang") || "tr").trim();
    const searchLang = LANG_PATTERN.test(searchLangParam) ? searchLangParam : "tr";

    const uiLangParam = String(requestUrl.searchParams.get("ui_lang") || "tr-TR").trim();
    const uiLang = LANG_PATTERN.test(uiLangParam) ? uiLangParam : "tr-TR";

    const safeSearchParam = String(requestUrl.searchParams.get("safesearch") || "moderate").trim().toLowerCase();
    const safeSearch = ALLOWED_SAFESEARCH.has(safeSearchParam) ? safeSearchParam : "moderate";

    const freshnessParam = String(requestUrl.searchParams.get("freshness") || "").trim().toLowerCase();
    const freshness = ALLOWED_FRESHNESS.has(freshnessParam) ? freshnessParam : "";

    const upstreamParams = new URLSearchParams();
    upstreamParams.set("q", q);
    upstreamParams.set("count", String(count));
    upstreamParams.set("country", country);
    upstreamParams.set("search_lang", searchLang);
    upstreamParams.set("ui_lang", uiLang);
    upstreamParams.set("safesearch", safeSearch);
    upstreamParams.set("text_decorations", "false");
    if (freshness) upstreamParams.set("freshness", freshness);
    if (offset > 0) upstreamParams.set("offset", String(offset));

    let upstream;
    try {
      upstream = await fetch(BRAVE_ENDPOINT + "?" + upstreamParams.toString(), {
        method: "GET",
        headers: {
          "Accept": "application/json",
          "Accept-Encoding": "gzip",
          "X-Subscription-Token": braveKey,
          "User-Agent": "sinyal-brave-proxy/" + SERVICE_VERSION
        },
        signal: AbortSignal.timeout(readTimeout(runtimeEnv))
      });
    } catch (error) {
      return jsonResponse(502, { error: "brave_unreachable" }, corsOrigin);
    }

    if (!upstream.ok) {
      const status = upstream.status === 429 ? 429 : 502;
      return jsonResponse(status, {
        error: upstream.status === 429 ? "brave_rate_limited" : "brave_upstream_error",
        upstream_status: upstream.status
      }, corsOrigin);
    }

    let payload;
    try {
      payload = await upstream.json();
    } catch (error) {
      return jsonResponse(502, { error: "brave_invalid_json" }, corsOrigin);
    }

    const list = payload && payload.web && Array.isArray(payload.web.results) ? payload.web.results : [];
    const results = list.slice(0, MAX_COUNT).map(toPublicResult).filter(Boolean);

    return jsonResponse(200, {
      type: "search",
      query: { original: q },
      web: { results: results }
    }, corsOrigin);
  }
};
