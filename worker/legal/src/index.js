// Standalone legal-notice Worker. No payment, roster, KV, analytics or ad bindings.
const languages = {
  es: { title: "Aviso legal", nav: "Idioma", name: "Titular", address: "Domicilio", taxId: "NIF/NIE", email: "Contacto", effectiveDate: "Fecha de entrada en vigor", home: "Volver a WOS Guide", fan: "WOS Guide es una herramienta independiente creada por aficionados. No está afiliada a Century Games.", unavailable: "El aviso legal no está disponible en este momento.", notFound: "Página no encontrada.", method: "Método no permitido.", invalid: "Solicitud no válida." },
  en: { title: "Legal notice", nav: "Language", name: "Site operator", address: "Address", taxId: "Tax identification number (NIF/NIE)", email: "Contact", effectiveDate: "Effective date", home: "Back to WOS Guide", fan: "WOS Guide is an independent fan-made tool. It is not affiliated with Century Games.", unavailable: "The legal notice is not available at the moment.", notFound: "Page not found.", method: "Method not allowed.", invalid: "Invalid request." },
  tr: { title: "Yasal bildirim", nav: "Dil", name: "Site işletmecisi", address: "Adres", taxId: "Vergi kimlik numarası (NIF/NIE)", email: "İletişim", effectiveDate: "Yürürlük tarihi", home: "WOS Guide'a dön", fan: "WOS Guide bağımsız, hayran yapımı bir araçtır. Century Games ile bağlantılı değildir.", unavailable: "Yasal bildirim şu anda kullanılamıyor.", notFound: "Sayfa bulunamadı.", method: "Yönteme izin verilmiyor.", invalid: "Geçersiz istek." },
};
const localeNames = { es: "Español", en: "English", tr: "Türkçe" };
const safeHeaders = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store, max-age=0, must-revalidate",
  "cdn-cache-control": "no-store",
  "cloudflare-cdn-cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow, noarchive, noimageindex",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};
const html = value => String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const text = (value, limit, multiline = false) => {
  if (typeof value !== "string") return null;
  const clean = value.trim().replace(/\r\n?/g, "\n");
  if (!clean || clean.length > limit || /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(clean) || (!multiline && /[\n\t]/.test(clean))) return null;
  return clean;
};
const validDate = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
function operatorFrom(env) {
  // Explicit separate release flag. Missing, malformed or incomplete data fails closed.
  if (env?.LEGAL_NOTICE_ENABLED !== "1" || typeof env.LEGAL_NOTICE_JSON !== "string" || env.LEGAL_NOTICE_JSON.length > 5000) return null;
  try {
    const raw = JSON.parse(env.LEGAL_NOTICE_JSON);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const name = text(raw.name, 160), address = text(raw.address, 400, true),
      taxId = text(raw.taxId, 32), email = text(raw.email, 254), effectiveDate = text(raw.effectiveDate, 10);
    if (!name || !address || !taxId || !/^[A-Z0-9 -]{3,32}$/i.test(taxId) || !email || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(email) || !effectiveDate || !validDate(effectiveDate)) return null;
    // Do not return or render arbitrary extra properties.
    return { name, address, taxId, email, effectiveDate };
  } catch { return null; }
}
function render(lang, operator, error = "") {
  const l = languages[lang];
  const localizedHome = lang === "en" ? "https://wosguide.org/" : "https://wosguide.org/" + lang + "/";
  const menu = Object.entries(localeNames).map(([k, v]) => '<a href="/' + k + '" lang="' + k + '" hreflang="' + k + '"' + (k === lang ? ' aria-current="page"' : '') + '>' + html(v) + '</a>').join("");
  const fields = operator ? '<dl><dt>' + html(l.name) + '</dt><dd>' + html(operator.name) + '</dd><dt>' + html(l.address) + '</dt><dd><address>' + html(operator.address) + '</address></dd><dt>' + html(l.taxId) + '</dt><dd>' + html(operator.taxId) + '</dd><dt>' + html(l.email) + '</dt><dd><a href="mailto:' + html(encodeURIComponent(operator.email.split("@")[0]) + "@" + operator.email.split("@")[1]) + '">' + html(operator.email) + '</a></dd><dt>' + html(l.effectiveDate) + '</dt><dd><time datetime="' + html(operator.effectiveDate) + '">' + html(operator.effectiveDate) + '</time></dd></dl><p>' + html(l.fan) + '</p>' : '<p role="status">' + html(error) + '</p>';
  return '<!DOCTYPE html>\n<html lang="' + lang + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow, noarchive, noimageindex"><meta name="referrer" content="no-referrer"><title>' + html(l.title) + ' | WOS Guide</title><style>:root{color-scheme:dark;--bg:#0b3550;--ink:#f1f9fc;--accent:#9ad8f7}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}main,header,footer{max-width:760px;margin:auto;padding:16px}nav{display:flex;flex-wrap:wrap;gap:0 16px}a{color:var(--accent);text-decoration:underline}nav a,footer a{display:inline-flex;align-items:center;min-height:44px}a:focus-visible{outline:3px solid #ff9a5c;outline-offset:3px}h1{font-size:clamp(26px,6vw,36px);line-height:1.2}dl{margin:1rem 0}dt{font-weight:700;margin-top:1rem}dd{margin:0}address{font-style:normal;white-space:pre-line}</style></head><body><header><nav aria-label="' + html(l.nav) + '">' + menu + '</nav></header><main><h1>' + html(l.title) + '</h1>' + fields + '</main><footer><a href="' + localizedHome + '" referrerpolicy="no-referrer" rel="noreferrer">' + html(l.home) + '</a></footer></body></html>\n';
}
function response(request, lang, status, operator, error = "", extra = {}) {
  const body = request.method === "HEAD" ? null : render(lang, operator, error);
  return new Response(body, { status, headers: { ...safeHeaders, "content-language": lang, ...extra } });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname.replace(/\/$/, "") || "/";
    const lang = path === "/" ? "es" : path.slice(1);
    // Exact paths only; never reflect path, query, request data, or configuration errors.
    if (!Object.hasOwn(languages, lang) || (path !== "/" && path !== "/" + lang)) return response(request, "es", 404, null, languages.es.notFound);
    const l = languages[lang];
    if (request.method !== "GET" && request.method !== "HEAD") return response(request, lang, 405, null, l.method, { allow: "GET, HEAD" });
    if (url.search) return response(request, lang, 400, null, l.invalid);
    const operator = operatorFrom(env);
    if (!operator) return response(request, lang, 503, null, l.unavailable, { "retry-after": "300" });
    return response(request, lang, 200, operator);
  }
};
