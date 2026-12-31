// Builds the pages search engines can find on their own: 6 tools and a home page in each language.
// Run after changing data/, or the SvS point list, Bear Hunt texts or hero notes in index.html:   node build/pages.mjs
// tests/seo-pages.test.mjs fails when the built pages are out of date.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname } from "node:path";
import { privacyFooter, privacyFooterCSS, privacyPages } from "./privacy.mjs";

const at = p => new URL("../" + p, import.meta.url);
const read = p => readFileSync(at(p), "utf8");
const json = p => JSON.parse(read(p));
const SITE = "https://wosguide.org", LANGS = ["en", "es", "tr"], TOOLS = ["svs-calculator", "svs-history", "hero-calculator", "upgrade-costs", "bear-hunt", "foundry-planner"];
const pathOf = (lang, tool = "") => (lang === "en" ? "/" : `/${lang}/`) + (tool ? tool + "/" : "");
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ---- the same data the app uses ---- */
const app = read("index.html");
const cut = (from, to) => { const i = app.indexOf(from); if (i < 0) throw Error("not found in index.html: " + from); return app.slice(i + from.length, app.indexOf(to, i) + to.length - 1); };
const val = src => new Function("return " + src)();
const SVI = val(cut("const SVI=", "]];")), SVDAYS = val(cut("const SVDAYS=", "};")), SVS = val(cut("const SVS=", "]];")), SVTR = val(cut("const SVTR=", "};")), TRM = val(cut("\nconst TRM=", "};\n"));
const dayNames = [...Array(5)].map((_, i) => [...app.matchAll(new RegExp(`svs${i + 1}:"([^"]*)"`, "g"))].map(m => m[1]));
const pick = (x, l) => l === "en" ? x[0] : l === "es" ? x[1] : x[2] ?? TRM[x[0]] ?? x[0];
const heroes = json("data/heroes.json"), ups = json("data/upgrades.json"), svsIdx = json("data/svs/index.json");

/* ---- numbers, the same in every Node version ---- */
const num = (n, l) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, l === "en" ? "," : ".");
const dec = (n, l) => { const s = String(+n.toFixed(1)); return l === "en" ? s : s.replace(".", ","); };
const big = (n, l) => n >= 1e9 ? dec(n / 1e9, l) + "B" : n >= 1e6 ? dec(n / 1e6, l) + "M" : n >= 1e4 ? dec(n / 1e3, l) + "K" : num(n, l);
const MONTHS = { en: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec", es: "ene feb mar abr may jun jul ago sept oct nov dic", tr: "Oca Şub Mar Nis May Haz Tem Ağu Eyl Eki Kas Ara" };
const date = (s, l) => { const [y, m, d] = s.split("-").map(Number); return `${d} ${MONTHS[l].split(" ")[m - 1]} ${y}`; };
const U = { en: ["d", "h", "m"], es: ["d", "h", "min"], tr: ["g", "sa", "dk"] };
const dur = (s, l) => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), u = U[l]; return d ? `${d}${u[0]}${h ? ` ${h}${u[1]}` : ""}` : h ? `${h}${u[1]}${m ? ` ${m}${u[2]}` : ""}` : m ? `${m}${u[2]}` : s ? `${s} s` : "0"; };

/* ---- shared words ---- */
const LEGAL_URL = "https://wos-guide-legal-notice.sincerearch3.chatgpt.site";
const LEGAL_LABEL = { en: "Legal notice", es: "Aviso legal", tr: "Yasal bildirim" };
const W = {
  en: { open: "Open in WOS Guide", more: "More tools", home: "Home", codes: "Gift codes", total: "Total", foot: "Made by Badr. © 2026 Badr, all rights reserved. Fan-made site, not affiliated with Century Games.", langs: "Language", support: "Support WOS Guide" },
  es: { open: "Abrir en WOS Guide", more: "Más herramientas", home: "Inicio", codes: "Códigos de regalo", total: "Total", foot: "Hecho por Badr. © 2026 Badr, todos los derechos reservados. Web de fans, sin relación con Century Games.", langs: "Idioma", support: "Apoyar WOS Guide" },
  tr: { open: "WOS Guide'da aç", more: "Diğer araçlar", home: "Ana sayfa", codes: "Hediye kodları", total: "Toplam", foot: "Badr tarafından yapıldı. © 2026 Badr, tüm hakları saklıdır. Hayran yapımı site, Century Games ile bağlantılı değildir.", langs: "Dil", support: "WOS Guide'ı destekle" },
};
const NAME = {
  "svs-calculator": { en: "SvS points calculator", es: "Calculadora de puntos de SvS", tr: "SvS puan hesaplayıcı" },
  "svs-history": { en: "SvS history", es: "Historial de SvS", tr: "SvS geçmişi" },
  "hero-calculator": { en: "Hero shard calculator", es: "Calculadora de fragmentos de héroe", tr: "Kahraman parçası hesaplayıcı" },
  "upgrade-costs": { en: "Furnace upgrade costs", es: "Costes de mejora del Horno", tr: "Fırın geliştirme maliyetleri" },
  "bear-hunt": { en: "Bear Hunt calculator", es: "Calculadora de la caza del oso", tr: "Ayı avı hesaplayıcı" },
  "foundry-planner": { en: "Foundry Battle planner", es: "Planificador de Foundry", tr: "Foundry planlayıcısı" },
};
const HASH = { "svs-calculator": "svs-points", "svs-history": "svshist", "hero-calculator": "herocalc", "upgrade-costs": "costs", "bear-hunt": "bear", "foundry-planner": "foundry" };

const CSS = `:root{color-scheme:dark;--bg:#0b3550;--card:#17496a;--ink:#f1f9fc;--mute:#c4dce8;--line:#35698c;--band:#0b3550;--fire:#ff9a5c;--ember:#ff7a2f;--on:#0a2436;--ice:#9ad8f7;--good:#7be0a4;--bad:#ffa39b}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Barlow,system-ui,-apple-system,"Segoe UI",sans-serif}
.w{max-width:760px;margin:0 auto;padding:0 16px}
header{background:var(--band);color:#fff;padding:8px 0}
header .w{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
header a{color:#fff;text-decoration:none;display:inline-flex;align-items:center;min-height:44px}
header .b{font-weight:700;font-size:20px}
header .b,h1,h2,h3{font-family:Rubik,system-ui,sans-serif;letter-spacing:-.01em}
header nav a{padding:0 11px;font-weight:600;border-radius:9px}
header nav a[aria-current]{color:var(--fire)}
main.w{padding-top:20px;padding-bottom:30px}
h1{font-size:clamp(26px,6vw,34px);line-height:1.15;margin:0 0 8px;padding-left:14px;border-left:4px solid var(--fire)}
h2{font-size:21px;line-height:1.25;margin:0 0 8px}h3{font-size:17px;margin:14px 0 4px}
p{margin:0 0 10px}.note{color:var(--mute);font-size:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;margin:0 0 16px}
.cta{display:inline-flex;align-items:center;min-height:44px;padding:8px 16px;border-radius:10px;background:var(--ember);color:var(--on);text-decoration:none;font-weight:700}
.card a:not(.cta){color:var(--ice);font-weight:600}
a:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid var(--ice);outline-offset:2px}
.t{overflow-x:auto;margin:0 -4px;background-color:var(--card);background-image:linear-gradient(to right,var(--card) 30%,rgba(23,73,106,0)),linear-gradient(to left,var(--card) 30%,rgba(23,73,106,0)),linear-gradient(to right,rgba(0,0,0,.45),rgba(0,0,0,0)),linear-gradient(to left,rgba(0,0,0,.45),rgba(0,0,0,0));background-repeat:no-repeat;background-size:36px 100%,36px 100%,16px 100%,16px 100%;background-attachment:local,local,scroll,scroll;background-position:left,right,left,right}
.t:focus-visible{outline:3px solid var(--ice);outline-offset:2px}
table{width:100%;border-collapse:collapse;font-size:15px}
th,td{padding:7px 6px;border-bottom:1px solid var(--line);text-align:right;font-variant-numeric:tabular-nums}
th{color:var(--mute);font-size:13px;vertical-align:bottom}
th:first-child,td:first-child{text-align:left;position:sticky;left:0;background:var(--card);z-index:1}
.swipe{display:none;margin:0 0 8px}
@media(max-width:600px){.swipe{display:block}}
.nw{white-space:nowrap}
input,select,textarea{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:10px;min-height:44px;padding:6px 10px;width:100%}
input::placeholder,textarea::placeholder{color:#9fb6c4;opacity:1}
td input{width:92px;text-align:right}
.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:12px;align-items:end}
label span{display:block;font-size:14px;font-weight:600;margin-bottom:3px}
.out{background:var(--bg);border:2px solid var(--ember);border-radius:12px;padding:10px 14px}
.out b{font-size:24px;line-height:1.2;display:block}.out p{margin:0}
ul{margin:0;padding-left:20px}li{margin:5px 0}
.win{color:var(--good);font-weight:700}.loss{color:var(--bad);font-weight:700}
footer{color:var(--mute);font-size:13px;padding-bottom:30px}
footer p{margin:0 0 8px}footer a{color:var(--fire);font-weight:600}
${privacyFooterCSS}
footer .legal-footer a{display:inline-flex;align-items:center;min-height:44px;text-decoration:underline}`;

/* ---- number format for the small scripts in the pages ---- */
const JS_NUM = l => `const N=n=>String(Math.round(n)).replace(/\\B(?=(\\d{3})+$)/g,"${l === "en" ? "," : "."}");const Q=v=>{v=+v;return v>0&&v<1e9?v:0};`;

function page(lang, tool, { title, desc, h1, body, script = "" }) {
  const url = SITE + pathOf(lang, tool), w = W[lang];
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": tool ? "WebApplication" : "WebPage", name: h1, url, description: desc, inLanguage: lang, ...(tool ? { applicationCategory: "GameApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, author: { "@type": "Person", name: "Badr" } } : {}) },
    ...(tool ? [{ "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "WOS Guide", item: SITE + pathOf(lang) }, { "@type": "ListItem", position: 2, name: NAME[tool][lang], item: url }] }] : []),
  ] };
  const more = TOOLS.filter(t => t !== tool).map(t => `<li><a href="${pathOf(lang, t)}">${NAME[t][lang]}</a></li>`).join("");
  return `<!DOCTYPE html>
<!-- Built by build/pages.mjs. Change that file, not this one. -->
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="author" content="Badr">
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
${LANGS.map(l => `<link rel="alternate" hreflang="${l}" href="${SITE + pathOf(l, tool)}">`).join("\n")}
<link rel="alternate" hreflang="x-default" href="${SITE + pathOf("en", tool)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="WOS Guide">
<meta property="og:title" content="${esc(h1)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0b3550">
<link rel="icon" href="/icon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script data-goatcounter="https://wosguide.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700&family=Rubik:wght@600;700&display=optional" rel="stylesheet">
<style>
${CSS}
</style>
</head>
<body>
<header><div class="w"><a class="b" href="${pathOf(lang)}">WOS Guide</a><nav aria-label="${w.langs}">${LANGS.map(l => `<a href="${pathOf(l, tool)}" hreflang="${l}" lang="${l}"${l === lang ? ' aria-current="page"' : ""}>${l.toUpperCase()}</a>`).join("")}</nav></div></header>
<main class="w">
<h1>${esc(h1)}</h1>
${body}
${tool ? `<div class="card"><h2>${w.more}</h2><ul>${more}<li><a href="/codes/">${w.codes}</a></li></ul></div>` : ""}
</main>
<footer class="w"><p><a href="https://ko-fi.com/wosguide" target="_blank" rel="noopener noreferrer">${w.support}</a></p><p class="legal-footer"><a data-legal-notice href="${LEGAL_URL}#${lang}" rel="noopener noreferrer" referrerpolicy="no-referrer">${LEGAL_LABEL[lang]}</a></p>${privacyFooter(lang)}${w.foot}</footer>
${script ? `<script>\n${script}\n</script>\n` : ""}</body>
</html>
`;
}
const openApp = (lang, tool, text) => `<div class="card"><p>${text}</p><a class="cta" href="/?lang=${lang}#${HASH[tool]}">${W[lang].open}</a></div>`;

/* ================= SvS points calculator ================= */
function svsCalc(lang) {
  const t = {
    en: { title: "Whiteout Survival SvS points calculator, day by day | WOS Guide", desc: "Free SvS points calculator for Whiteout Survival: type your speedups, Fire Crystals, Mithril and troops and see your preparation points for each day.", h1: "Whiteout Survival SvS points calculator", intro: "Type what you have saved. The calculator adds up your State vs State preparation points and shows which day to use each item.", item: "Item", each: "Points each", day: "Day", have: "You have", any: "1/2/5", also: "also", hour: "per hour", list: "What to use each day", src: "Approximate points from community calculators (WoS Tools and WoS Guru, checked December 2026). Your event screen shows the exact values.", gen: "General speedups count on days 1, 2 and 5: use them where you need the points.", app: "The full planner saves your numbers, has a quick answer for small, medium and big accounts, and a checklist to tick off.", days: "Points per day" },
    es: { title: "Calculadora de puntos de SvS de Whiteout Survival | WOS Guide", desc: "Calculadora gratis de puntos de SvS para Whiteout Survival: escribe tus aceleradores, cristales de fuego, Mithril y tropas y mira los puntos de cada día.", h1: "Calculadora de puntos de SvS de Whiteout Survival", intro: "Escribe lo que tienes guardado. La calculadora suma tus puntos de preparación de Estado contra Estado y te dice qué día usar cada cosa.", item: "Objeto", each: "Puntos c/u", day: "Día", have: "Tienes", any: "1/2/5", also: "también", hour: "por hora", list: "Qué usar cada día", src: "Puntos aproximados de calculadoras de la comunidad (WoS Tools y WoS Guru, revisados en diciembre de 2026). La pantalla del evento muestra los valores exactos.", gen: "Los aceleradores generales cuentan los días 1, 2 y 5: úsalos donde te falten puntos.", app: "El planificador completo guarda tus números, da una respuesta rápida según el tamaño de tu cuenta y tiene una lista para ir marcando.", days: "Puntos por día" },
    tr: { title: "Whiteout Survival SvS puan hesaplayıcı, gün gün | WOS Guide", desc: "Whiteout Survival için ücretsiz SvS puan hesaplayıcı: hızlandırıcılarını, Ateş Kristallerini, Mithril ve askerlerini yaz, her günün puanını gör.", h1: "Whiteout Survival SvS puan hesaplayıcı", intro: "Elinde biriktirdiklerini yaz. Hesaplayıcı SvS hazırlık puanlarını toplar ve her eşyayı hangi gün kullanacağını gösterir.", item: "Eşya", each: "Tanesi", day: "Gün", have: "Sende olan", any: "1/2/5", also: "ayrıca", hour: "saat başı", list: "Her gün ne kullanmalı", src: "Topluluk hesaplayıcılarından yaklaşık puanlar (WoS Tools ve WoS Guru, Aralık 2026'da kontrol edildi). Kesin değerleri etkinlik ekranın gösterir.", gen: "Genel hızlandırıcılar 1, 2 ve 5. günlerde sayılır: puana ihtiyacın olan günde kullan.", app: "Tam planlayıcı sayılarını kaydeder, küçük, orta ve büyük hesaplar için hızlı cevap verir ve işaretleyebileceğin bir liste içerir.", days: "Günlük puan" },
  }[lang];
  // speedups are stored as points per minute; players count them in hours
  const rows = SVI.map(([k, n, pts, d, hours]) => ({ k, n: hours ? pick(n, lang).replace(/ \(.*\)/, "") : pick(n, lang), pts: hours ? pts * 60 : pts, d, hours, also: d ? SVDAYS[k].filter(x => x !== d).join(", ") : "" }));
  const body = `<p>${t.intro}</p>
<div class="card"><div class="t"><table><thead><tr><th>${t.item}</th><th>${t.day}</th><th>${t.each}</th><th>${t.have}</th></tr></thead><tbody>
${rows.map(r => `<tr><td>${esc(r.n)}</td><td>${r.d || t.any}${r.also ? `<br><span class="note">${t.also} ${r.also}</span>` : ""}</td><td>${r.pts % 1 ? r.pts.toLocaleString(lang) : num(r.pts, lang)}${r.hours ? `<br><span class="note">${t.hour}</span>` : ""}</td><td><input type="number" min="0" step="any" inputmode="decimal" data-p="${r.pts}" data-d="${r.d}" aria-label="${esc(r.n)}" placeholder="0"></td></tr>`).join("\n")}
</tbody></table></div>
<div class="out" aria-live="polite" style="margin-top:12px"><p>${W[lang].total}</p><b id="tot">0</b><p class="note" id="days">&nbsp;</p></div>
<p class="note" style="margin:10px 0 0">${t.gen} ${t.src}</p></div>
<div class="card"><h2>${t.list}</h2>
${SVS.map(([k, en, es], i) => `<h3>${dayNames[i][LANGS.indexOf(lang)]}</h3><ul>${(lang === "es" ? es : lang === "tr" ? SVTR[k] : en).map(x => `<li>${esc(x)}</li>`).join("")}</ul>`).join("\n")}</div>
${openApp(lang, "svs-calculator", t.app)}`;
  const script = `${JS_NUM(lang)}
const I=[...document.querySelectorAll("[data-p]")];
function run(){const d=[0,0,0,0,0,0];for(const i of I)d[i.dataset.d]+=Q(i.value)*i.dataset.p;
 document.getElementById("tot").textContent=N(d.reduce((a,b)=>a+b));
 document.getElementById("days").textContent=d.map((v,k)=>v?"${t.day} "+(k||"${t.any}")+": "+N(v):"").filter(Boolean).sort().join(" · ")||"\\u00a0"}
addEventListener("input",run);run();`;
  return page(lang, "svs-calculator", { ...t, body, script });
}

/* ================= SvS history ================= */
function svsStats() {
  const st = {}; let both = 0, same = 0, rows = 0;
  for (let lo = 1; lo <= svsIdx.max; lo += svsIdx.chunk) {
    const c = json(`data/svs/${String(lo).padStart(4, "0")}-${String(lo + svsIdx.chunk - 1).padStart(4, "0")}.json`);
    for (const [s, r] of Object.entries(c.s)) {
      if (!r.length) continue;
      st[s] = { n: r.length, w: r.filter(e => e[2] % 2).length }; rows += r.length;
      for (const e of r) if (e[2] < 4) { both++; if ((e[2] >= 2) === (e[2] % 2 === 1)) same++; }
    }
  }
  const top = Object.entries(st).filter(([, x]) => x.n >= 20).map(([s, x]) => ({ s: +s, ...x, p: x.w / x.n })).sort((a, b) => b.p - a.p || b.n - a.n || a.s - b.s).slice(0, 20);
  return { states: Object.keys(st).length, rows, same: Math.round(1000 * same / both) / 10, top };
}
const SV = svsStats();
function svsHist(lang) {
  const n = num(SV.states, lang), r = num(SV.rows, lang), pc = dec(SV.same, lang), from = date(svsIdx.first, lang), to = date(svsIdx.last, lang);
  const t = {
    en: { title: "Whiteout Survival SvS history: every state's record | WOS Guide", desc: `Look up any Whiteout Survival state's SvS record: castle and preparation wins, every opponent, and two states head to head. ${n} states.`, h1: "Whiteout Survival SvS history by state", intro: "Type a state number to see its State vs State record. Add a second state to compare them.", a: "State", b: "Compare with (optional)", castle: "Castle battle", prep: "Preparation", all: "All SvS", date: "Date", opp: "Opponent", won: "Won", lost: "Lost", none: "No SvS found for state", fail: "Couldn't load the data. Check your connection and try again.", h2h: "Head to head", met: "times met", never: "They have never met in SvS.", winsBy: "castle wins for state", facts: "What the numbers show", f: [`${n} states and ${r} state results, from ${from} to ${to}.`, `The state that won the preparation also won the castle battle ${pc}% of the time.`], top: "States with the best castle record", topn: "States with at least 20 SvS played.", st: "State", rec: "Won–lost", pct: "Won", app: "WOS Guide also shows the last 6 battles, the usual opponents, and a rough strength bar from the power of each state's top players.", src: "SvS results: WOS Nerds wos-data, up to" },
    es: { title: "Historial de SvS de Whiteout Survival por estado | WOS Guide", desc: `Mira el historial de SvS de cualquier estado de Whiteout Survival: castillos y preparaciones, rivales y dos estados cara a cara. ${n} estados.`, h1: "Historial de SvS de Whiteout Survival por estado", intro: "Escribe el número de un estado para ver su historial de Estado contra Estado. Añade otro para compararlos.", a: "Estado", b: "Comparar con (opcional)", castle: "Batalla del castillo", prep: "Preparación", all: "Todos los SvS", date: "Fecha", opp: "Rival", won: "Ganado", lost: "Perdido", none: "No hay SvS para el estado", fail: "No se pudieron cargar los datos. Revisa tu conexión e inténtalo otra vez.", h2h: "Cara a cara", met: "enfrentamientos", never: "Nunca se han enfrentado en SvS.", winsBy: "castillos ganados por el estado", facts: "Qué dicen los números", f: [`${n} estados y ${r} resultados de estado, del ${from} al ${to}.`, `El estado que ganó la preparación también ganó el castillo el ${pc} % de las veces.`], top: "Estados con mejor historial de castillo", topn: "Estados con al menos 20 SvS jugados.", st: "Estado", rec: "Ganados–perdidos", pct: "Ganado", app: "WOS Guide también muestra las últimas 6 batallas, los rivales habituales y una barra de fuerza aproximada según el poder de los mejores jugadores.", src: "Resultados de SvS: WOS Nerds wos-data, hasta el" },
    tr: { title: "Whiteout Survival SvS geçmişi: tüm eyaletler | WOS Guide", desc: `Whiteout Survival eyaletlerinin SvS geçmişi: kale ve hazırlık galibiyetleri, tüm rakipler ve iki eyaletin karşılaştırması. ${n} eyalet.`, h1: "Eyalete göre Whiteout Survival SvS geçmişi", intro: "SvS geçmişini görmek için bir eyalet numarası yaz. Karşılaştırmak için ikinci bir eyalet ekle.", a: "Eyalet", b: "Karşılaştır (isteğe bağlı)", castle: "Kale savaşı", prep: "Hazırlık", all: "Tüm SvS'ler", date: "Tarih", opp: "Rakip", won: "Kazandı", lost: "Kaybetti", none: "SvS bulunamadı, eyalet", fail: "Veriler yüklenemedi. Bağlantını kontrol edip tekrar dene.", h2h: "Karşılıklı", met: "karşılaşma", never: "SvS'te hiç karşılaşmadılar.", winsBy: "kale galibiyeti, eyalet", facts: "Sayılar ne gösteriyor", f: [`${from} – ${to} arasında ${n} eyalet ve ${r} eyalet sonucu.`, `Hazırlığı kazanan eyalet, savaşların %${pc} kadarında kaleyi de kazandı.`], top: "Kale geçmişi en iyi eyaletler", topn: "En az 20 SvS oynamış eyaletler.", st: "Eyalet", rec: "Galibiyet–yenilgi", pct: "Kazanma", app: "WOS Guide ayrıca son 6 savaşı, sık rakipleri ve en güçlü oyuncuların gücüne göre kaba bir güç çubuğunu gösterir.", src: "SvS sonuçları: WOS Nerds wos-data, şu tarihe kadar:" },
  }[lang];
  const pct = p => lang === "tr" ? `%${Math.round(p * 100)}` : `${Math.round(p * 100)}${lang === "es" ? " " : ""}%`;
  const body = `<p>${t.intro}</p>
<div class="card"><div class="g"><label><span>${t.a}</span><input id="a" type="number" min="1" inputmode="numeric" placeholder="1532"></label><label><span>${t.b}</span><input id="b" type="number" min="1" inputmode="numeric"></label></div><div id="res" aria-live="polite"></div></div>
<div class="card"><h2>${t.facts}</h2><ul>${t.f.map(x => `<li>${x}</li>`).join("")}</ul></div>
<div class="card"><h2>${t.top}</h2><p class="note">${t.topn}</p><div class="t"><table><thead><tr><th>${t.st}</th><th>${t.rec}</th><th>${t.pct}</th></tr></thead><tbody>
${SV.top.map(x => `<tr><td>${x.s}</td><td>${x.w}–${x.n - x.w}</td><td>${pct(x.p)}</td></tr>`).join("\n")}
</tbody></table></div>
<p class="note" style="margin:10px 0 0">${t.src} ${to}. <a href="https://github.com/wosnerdwarriors/wos-data" target="_blank" rel="noopener">GitHub</a></p></div>
${openApp(lang, "svs-history", t.app)}`;
  const js = ["castle", "prep", "all", "date", "opp", "won", "lost", "none", "fail", "h2h", "met", "never", "winsBy", "st"].reduce((o, k) => (o[k] = t[k], o), {});
  const script = `const X=${JSON.stringify(js)},M=${svsIdx.max},K=${svsIdx.chunk},C={},A=document.getElementById("a"),B=document.getElementById("b"),R=document.getElementById("res");
const P=(w,n)=>n?Math.round(100*w/n):0,F=p=>${lang === "tr" ? '"%"+p' : lang === "es" ? 'p+" %"' : 'p+"%"'};
async function get(n){if(!(Number.isInteger(n)&&n>0&&n<=M))return null;const lo=Math.floor((n-1)/K)*K+1,p=x=>String(x).padStart(4,"0"),u="/data/svs/"+p(lo)+"-"+p(lo+K-1)+".json";
 if(!C[u]){C[u]=fetch(u).then(r=>{if(!r.ok)throw 0;return r.json()});C[u].catch(()=>{delete C[u]})}
 const c=await C[u];return{d:c.d,r:c.s[n]||[]}}
const wl=v=>'<span class="'+(v?"win":"loss")+'">'+(v?X.won:X.lost)+"</span>";
function one(n,s){if(!s||!s.r.length)return"<p>"+X.none+" "+n+".</p>";const r=s.r,k=r.filter(e=>e[2]<4),cw=r.filter(e=>e[2]%2).length,pw=k.filter(e=>e[2]>=2).length;
 return"<h2>"+X.st+" "+n+"</h2><p>"+X.castle+": <b>"+cw+"–"+(r.length-cw)+"</b> ("+F(P(cw,r.length))+") · "+X.prep+": <b>"+pw+"–"+(k.length-pw)+"</b> ("+F(P(pw,k.length))+")</p>"}
function all(s){return'<details><summary style="cursor:pointer;min-height:44px;align-content:center;font-weight:600">'+X.all+" ("+s.r.length+')</summary><div class="t"><table><thead><tr><th>'+X.date+"</th><th>"+X.opp+"</th><th>"+X.prep+"</th><th>"+X.castle+"</th></tr></thead><tbody>"+s.r.slice().reverse().map(e=>"<tr><td>"+s.d[e[0]]+"</td><td>"+e[1]+"</td><td>"+(e[2]>=4?"?":wl(e[2]>=2))+"</td><td>"+wl(e[2]%2)+"</td></tr>").join("")+"</tbody></table></div></details>"}
let turn=0;
async function run(){const me=++turn,a=Math.floor(+A.value),b=Math.floor(+B.value);if(!(a>0)){R.innerHTML="";return}
 let x,y;try{[x,y]=await Promise.all([get(a),b>0?get(b):null])}catch(e){if(me===turn)R.innerHTML="<p>"+X.fail+"</p>";return}
 if(me!==turn)return;let h=one(a,x);if(x&&x.r.length)h+=all(x);
 if(b>0){h+=one(b,y);if(x&&x.r.length&&y&&y.r.length&&a!==b){const m=x.r.filter(e=>e[1]===b),w=m.filter(e=>e[2]%2).length;
  h+="<h2>"+X.h2h+"</h2><p>"+(m.length?m.length+" "+X.met+" · "+X.winsBy+" "+a+": <b>"+w+"</b> · "+X.winsBy+" "+b+": <b>"+(m.length-w)+"</b>":X.never)+"</p>"}}
 R.innerHTML=h}
addEventListener("input",run);run();`;
  return page(lang, "svs-history", { ...t, body, script });
}

/* ================= Hero shards ================= */
const SH = heroes.shards, shTot = SH.flat().reduce((a, b) => a + b, 0);
function heroCalc(lang) {
  const tot = num(shTot, lang), CLS = { I: ["Infantry", "Infantería", "Piyade"], L: ["Lancer", "Lancero", "Mızrakçı"], M: ["Marksman", "Tirador", "Nişancı"] };
  const t = {
    en: { title: "Whiteout Survival hero shard calculator, 0-5 stars | WOS Guide", desc: `How many shards a hero needs for every star in Whiteout Survival. It takes ${tot} shards to 5 stars. Pick your stars and see what you still need.`, h1: "Whiteout Survival hero shard calculator", intro: "Pick your hero's stars now and the stars you want. You get the shards it takes and how many you still need.", now: "Stars now", step: "Step (of 6)", want: "Target", have: "Shards I have", need: "Shards needed", miss: "Still missing", ok: "You have enough.", high: "Pick a target above your stars now.", tab: "Shards per star", star: "Star", steps: "Each of the 6 steps", sum: "Shards", run: "Total so far", rec: "Recruiting a hero takes 10 more shards on top of this table.", list: "Every hero by generation", gen: "Generation", early: "Early heroes", app: "In WOS Guide you can also see what each hero's stars, widget and gear give.", src: "Game data: whiteout-survival-data (MIT License), 24 Dec 2026." },
    es: { title: "Calculadora de fragmentos, Whiteout Survival | WOS Guide", desc: `Cuántos fragmentos necesita un héroe para cada estrella en Whiteout Survival. Son ${tot} hasta 5 estrellas. Elige tus estrellas y mira cuánto te falta.`, h1: "Calculadora de fragmentos de héroe de Whiteout Survival", intro: "Elige las estrellas que tiene tu héroe y las que quieres. Verás los fragmentos que cuesta y cuántos te faltan.", now: "Estrellas ahora", step: "Paso (de 6)", want: "Objetivo", have: "Fragmentos que tengo", need: "Fragmentos necesarios", miss: "Te faltan", ok: "Tienes suficientes.", high: "Elige un objetivo por encima de tus estrellas.", tab: "Fragmentos por estrella", star: "Estrella", steps: "Cada uno de los 6 pasos", sum: "Fragmentos", run: "Total acumulado", rec: "Reclutar a un héroe cuesta 10 fragmentos más, aparte de esta tabla.", list: "Todos los héroes por generación", gen: "Generación", early: "Primeros héroes", app: "En WOS Guide también ves lo que dan las estrellas, el widget y el equipo de cada héroe.", src: "Datos del juego: whiteout-survival-data (Licencia MIT), 24 dic 2026." },
    tr: { title: "Whiteout Survival kahraman parçası hesaplayıcı | WOS Guide", desc: `Whiteout Survival'da bir kahramanın her yıldızı için kaç parça gerekir? 5 yıldıza kadar ${tot} parça. Yıldızını seç, ne kadar eksik olduğunu gör.`, h1: "Whiteout Survival kahraman parçası hesaplayıcı", intro: "Kahramanının şu anki yıldızını ve istediğin yıldızı seç. Kaç parça gerektiğini ve ne kadar eksiğin olduğunu gör.", now: "Şu anki yıldız", step: "Adım (6 üzerinden)", want: "Hedef", have: "Elimdeki parçalar", need: "Gereken parça", miss: "Eksik", ok: "Yeterince parçan var.", high: "Şu anki yıldızının üstünde bir hedef seç.", tab: "Yıldız başına parça", star: "Yıldız", steps: "6 adımın her biri", sum: "Parça", run: "Şimdiye kadar toplam", rec: "Bir kahramanı işe almak, bu tabloya ek olarak 10 parça ister.", list: "Nesle göre tüm kahramanlar", gen: "Nesil", early: "İlk kahramanlar", app: "WOS Guide'da her kahramanın yıldızlarının, widget'ının ve ekipmanının ne verdiğini de görebilirsin.", src: "Oyun verisi: whiteout-survival-data (MIT Lisansı), 24 Ara 2026." },
  }[lang];
  const gens = [...new Set(heroes.heroes.map(h => h.g))].sort((a, b) => a - b); let run = 0;
  const body = `<p>${t.intro}</p>
<div class="card"><div class="g"><label><span>${t.now}</span><select id="s">${[0, 1, 2, 3, 4].map(i => `<option value="${i}">${i} ★</option>`).join("")}</select></label>
<label><span>${t.step}</span><select id="p">${[0, 1, 2, 3, 4, 5].map(i => `<option value="${i}">${i}/6</option>`).join("")}</select></label>
<label><span>${t.want}</span><select id="t">${[1, 2, 3, 4, 5].map(i => `<option value="${i}"${i === 5 ? " selected" : ""}>${i} ★</option>`).join("")}</select></label>
<label><span>${t.have}</span><input id="h" type="number" min="0" inputmode="numeric" placeholder="0"></label></div>
<div class="out" aria-live="polite"><p>${t.need}</p><b id="n">${tot}</b><p id="m">&nbsp;</p></div></div>
<div class="card"><h2>${t.tab}</h2><div class="t"><table><thead><tr><th>${t.star}</th><th>${t.steps}</th><th>${t.sum}</th><th>${t.run}</th></tr></thead><tbody>
${SH.map((x, i) => { const a = x.reduce((p, q) => p + q, 0); run += a; return `<tr><td class="nw">${i} → ${i + 1} ★</td><td>${x.join(" + ")}</td><td>${num(a, lang)}</td><td>${num(run, lang)}</td></tr>`; }).join("\n")}
</tbody></table></div><p class="note" style="margin:10px 0 0">${t.rec} ${t.src}</p></div>
<div class="card"><h2>${t.list}</h2>
${gens.map(g => `<h3>${g ? t.gen + " " + g : t.early}</h3><p>${heroes.heroes.filter(h => h.g === g).map(h => `${esc(h.n)} <span class="note">(${pick(CLS[h.c], lang)})</span>`).join(", ")}</p>`).join("\n")}</div>
${openApp(lang, "hero-calculator", t.app)}`;
  const script = `${JS_NUM(lang)}
const S=${JSON.stringify(SH)},$=i=>document.getElementById(i);
function run(){const s=+$("s").value,p=+$("p").value,t=+$("t").value;
 if(t<=s){$("n").textContent="–";$("m").textContent=${JSON.stringify(t.high)};return}
 const n=S.slice(s,t).flat().slice(p).reduce((a,b)=>a+b,0),h=Math.floor(Q($("h").value));
 $("n").textContent=N(n);$("m").textContent=h?(h>=n?${JSON.stringify(t.ok)}:${JSON.stringify(t.miss)}+": "+N(n-h)):"\\u00a0"}
addEventListener("input",run);run();`;
  return page(lang, "hero-calculator", { ...t, body, script });
}

/* ================= Furnace costs ================= */
// One row per level a player talks about: 1-30, then FC1-FC10 (each FC level is 5 small steps, added up here).
export function furnace() {
  const rows = ups.buildings.find(b => b.n === "Furnace").r, out = []; let acc = null;
  for (const [n, c, s, p] of rows) {
    acc ??= { c: c.map(() => 0), s: 0 };
    acc.c = acc.c.map((v, i) => v + c[i]); acc.s += s;
    if (/-\d+$/.test(n)) continue;
    out.push({ n: n.replace("FC ", "FC"), c: acc.c, s: acc.s, p }); acc = null;
  }
  return out;
}
const FU = furnace();
function costs(lang) {
  const fc = FU.filter(r => r.n.startsWith("FC")), sum = i => num(fc.reduce((a, r) => a + r.c[i], 0), lang);
  const t = {
    en: { title: "Whiteout Survival Furnace upgrade costs, 1 to FC10 | WOS Guide", desc: `Every Furnace level in Whiteout Survival: meat, wood, coal, iron, Fire Crystals and time. Level 30 to FC10 takes ${sum(4)} Fire Crystals.`, h1: "Whiteout Survival Furnace upgrade costs", intro: "Pick your Furnace level and your target. You get the resources, Fire Crystals and time it takes in total.", from: "Furnace now", to: "Target", high: "Pick a target above your level.", lv: "Level", r: ["Wood", "Coal", "Iron", "Meat", "Fire Crystals", "Refined"], time: "Time", fc: "Fire Crystal levels: FC1 to FC10", nor: "Levels 2 to 30", swipe: "Swipe sideways to see Iron, Time and every other column.", table: "Fire Crystal upgrade costs", table2: "Furnace upgrade costs, levels 2 to 30", note: "Furnace only: other buildings needed to unlock each level aren't included. Time is before your construction speed bonuses, so yours will be shorter.", app: "WOS Guide does the same for 18 buildings, chief gear, charms, hero gear and pets, and shows the SvS points you score.", src: "Game data: whiteout-survival-data (MIT License), 24 Dec 2026." },
    es: { title: "Costes del Horno en Whiteout Survival, hasta FC10 | WOS Guide", desc: `Todos los niveles del Horno en Whiteout Survival: carne, madera, carbón, hierro, cristales de fuego y tiempo. De nivel 30 a FC10: ${sum(4)}.`, h1: "Costes de mejora del Horno en Whiteout Survival", intro: "Elige el nivel de tu Horno y tu objetivo. Verás los recursos, los cristales de fuego y el tiempo que cuesta en total.", from: "Horno ahora", to: "Objetivo", high: "Elige un objetivo por encima de tu nivel.", lv: "Nivel", r: ["Madera", "Carbón", "Hierro", "Carne", "Cristales de fuego", "Refinados"], time: "Tiempo", fc: "Niveles de cristal de fuego: FC1 a FC10", nor: "Niveles 2 a 30", swipe: "Desliza de lado para ver Hierro, Tiempo y el resto de columnas.", table: "Costes de mejora con cristales de fuego", table2: "Costes de mejora del Horno, niveles 2 a 30", note: "Solo el Horno: no incluye los otros edificios que hacen falta para cada nivel. El tiempo es antes de tus bonus de construcción, así que el tuyo será menor.", app: "WOS Guide hace lo mismo con 18 edificios, equipo de jefe, amuletos, equipo de héroe y mascotas, y muestra los puntos de SvS que consigues.", src: "Datos del juego: whiteout-survival-data (Licencia MIT), 24 dic 2026." },
    tr: { title: "Whiteout Survival Fırın maliyetleri, FC10'a kadar | WOS Guide", desc: `Whiteout Survival'da tüm Fırın seviyeleri: et, odun, kömür, demir, Ateş Kristali ve süre. 30. seviyeden FC10'a ${sum(4)} Ateş Kristali.`, h1: "Whiteout Survival Fırın geliştirme maliyetleri", intro: "Fırın seviyeni ve hedefini seç. Toplamda gereken kaynakları, Ateş Kristallerini ve süreyi gör.", from: "Fırın şu an", to: "Hedef", high: "Seviyenin üstünde bir hedef seç.", lv: "Seviye", r: ["Odun", "Kömür", "Demir", "Et", "Ateş Kristali", "Rafine"], time: "Süre", fc: "Ateş Kristali seviyeleri: FC1 – FC10", nor: "2 – 30. seviyeler", swipe: "Demir, Süre ve diğer sütunları görmek için yana kaydır.", table: "Ateş Kristali geliştirme maliyetleri", table2: "Fırın geliştirme maliyetleri, 2 – 30. seviyeler", note: "Yalnızca Fırın: her seviye için gereken diğer binalar dahil değildir. Süre, inşaat hızı bonuslarından öncedir; seninki daha kısa olur.", app: "WOS Guide aynısını 18 bina, şef ekipmanı, tılsımlar, kahraman ekipmanı ve evcil hayvanlar için yapar ve kazandığın SvS puanını gösterir.", src: "Oyun verisi: whiteout-survival-data (MIT Lisansı), 24 Ara 2026." },
  }[lang];
  const ORD = [3, 0, 1, 2], nor = FU.filter(r => !r.n.startsWith("FC")).slice(1), i30 = FU.findIndex(r => r.n === "30");
  const opts = sel => FU.map((r, i) => `<option value="${i}"${i === sel ? " selected" : ""}>${r.n}</option>`).join("");
  const body = `<p>${t.intro}</p>
<div class="card"><div class="g"><label><span>${t.from}</span><select id="f">${opts(i30)}</select></label><label><span>${t.to}</span><select id="t">${opts(i30 + 5)}</select></label></div>
<div class="out" aria-live="polite"><p id="k">&nbsp;</p><b id="c">&nbsp;</b><p id="r">&nbsp;</p></div>
<p class="note" style="margin:10px 0 0">${t.note} ${t.src}</p></div>
<div class="card"><h2>${t.fc}</h2><p class="note swipe">${t.swipe}</p><div class="t" tabindex="0" role="region" aria-label="${esc(t.table)}"><table><thead><tr><th>${t.lv}</th><th>${t.r[4]}</th><th>${t.r[5]}</th>${ORD.map(i => `<th>${t.r[i]}</th>`).join("")}<th>${t.time}</th></tr></thead><tbody>
${fc.map(r => `<tr><td>${r.n}</td><td>${num(r.c[4], lang)}</td><td>${num(r.c[5], lang)}</td>${ORD.map(i => `<td>${big(r.c[i], lang)}</td>`).join("")}<td>${dur(r.s, lang)}</td></tr>`).join("\n")}
</tbody></table></div></div>
<div class="card"><h2>${t.nor}</h2><div class="t" tabindex="0" role="region" aria-label="${esc(t.table2)}"><table><thead><tr><th>${t.lv}</th>${ORD.map(i => `<th>${t.r[i]}</th>`).join("")}<th>${t.time}</th></tr></thead><tbody>
${nor.map(r => `<tr><td>${r.n}</td>${ORD.map(i => `<td>${big(r.c[i], lang)}</td>`).join("")}<td>${dur(r.s, lang)}</td></tr>`).join("\n")}
</tbody></table></div></div>
${openApp(lang, "upgrade-costs", t.app)}`;
  const script = `${JS_NUM(lang)}
const L=${JSON.stringify(FU.map(r => [r.n, r.c, r.s]))},R=${JSON.stringify(t.r)},$=i=>document.getElementById(i);
const D=s=>{const d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);return d?d+"${U[lang][0]}"+(h?" "+h+"${U[lang][1]}":""):h?h+"${U[lang][1]}"+(m?" "+m+"${U[lang][2]}":""):m?m+"${U[lang][2]}":s+" s"};
function run(){const f=+$("f").value,t=+$("t").value;$("k").textContent=L[f][0]+" → "+L[t][0];
 if(t<=f){$("c").textContent="–";$("r").textContent=${JSON.stringify(t.high)};return}
 const c=[0,0,0,0,0,0];let s=0;for(const r of L.slice(f+1,t+1)){r[1].forEach((v,i)=>c[i]+=v);s+=r[2]}
 $("c").textContent=(c[4]?N(c[4])+" "+R[4]+(c[5]?" + "+N(c[5])+" "+R[5]:"")+" · ":"")+D(s);
 $("r").textContent=[3,0,1,2].map(i=>R[i]+": "+N(c[i])).join(" · ")}
addEventListener("input",run);run();`;
  return page(lang, "upgrade-costs", { ...t, body, script });
}

/* ================= Bear Hunt ================= */
// The words, the hero notes and the troop split all come from the app, so the two always agree.
const say = (start, l) => { const m = new RegExp(`\\["(${start.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^"]*)","([^"]*)"`).exec(app); if (!m) throw Error("not found in index.html: " + start); return pick([m[1], m[2]], l); };
const SPLIT = /function bSplit\(\)\{[\s\S]*?\n\}/.exec(app)[0];
const RO = val(cut("\nconst RO=", "};"));
function bear(lang) {
  const t = {
    en: { title: "Whiteout Survival Bear Hunt calculator and guide | WOS Guide", desc: "Free Bear Hunt calculator for Whiteout Survival: split your Infantry, Lancers and Marksmen between your rally and your joins, plus the best heroes to use.", h1: "Whiteout Survival Bear Hunt calculator", intro: "Bear Hunt (Bear Trap) is a 30-minute alliance event with no troop losses, about every 2 days. Damage decides your rewards. Type your troops and see what to put in each march.", rally: "Your rally", march: "Join march", tr: ["Infantry", "Lancers", "Marksmen"], short: "Short by", mix: "You run out of Marksmen: some marches get Lancers or Infantry, which hit the bear less. Send fewer marches with only Marksmen, or train more.", none: "Set your rally size or the number of marches.", cap: "Joiners: 100% Marksmen. Leader: the ratio you typed.", ratio: "Best Bear Hunt troop ratio", rat: ["<b>Joining:</b> 100% Marksmen.", "<b>Leading:</b> most guides start at 10% Infantry, 10% Lancers and 80% Marksmen.", "<b>Gen 9–15:</b> one hero-rating site models 1% / 1% / 98% as strongest.", "No fixed ratio is perfect: change it by 1–5% and keep what hits hardest."], best: "Heroes for Bear Hunt", bestn: "Notes from community guides. Use the ones you own.", gen: "Gen", early: "Early", app: "WOS Guide also has a trap timer, joiner heroes for your account and calendar reminders for your hunts. Free, no download." },
    es: { title: "Calculadora de la caza del oso, Whiteout Survival | WOS Guide", desc: "Calculadora gratis de la caza del oso (Bear Hunt) de Whiteout Survival: reparte infantería, lanceros y tiradores entre tu rally y tus apoyos, y qué héroes usar.", h1: "Calculadora de la caza del oso (Bear Hunt) de Whiteout Survival", intro: "La caza del oso (Bear Hunt o Bear Trap) es un evento de alianza de 30 minutos sin pérdida de tropas, más o menos cada 2 días. El daño decide tus recompensas. Escribe tus tropas y mira qué poner en cada marcha.", rally: "Tu rally", march: "Marcha de apoyo", tr: ["Infantería", "Lanceros", "Tiradores"], short: "Faltan", mix: "Te quedas sin tiradores: algunas marchas llevan lanceros o infantería, que hacen menos daño al oso. Manda menos marchas, solo de tiradores, o entrena más.", none: "Pon el tamaño de tu rally o el número de marchas.", cap: "Apoyo: 100% tiradores. Líder: el reparto que has escrito.", ratio: "El mejor reparto de tropas para el oso", rat: ["<b>Al unirte:</b> 100% tiradores.", "<b>Liderando:</b> la mayoría de guías empiezan con 10% infantería, 10% lanceros y 80% tiradores.", "<b>Gen 9–15:</b> una web de valoración de héroes calcula que 1% / 1% / 98% es lo más fuerte.", "No hay un reparto fijo perfecto: cámbialo un 1–5% y quédate con el que más daño haga."], best: "Héroes para la caza del oso", bestn: "Notas de guías de la comunidad. Usa los que tengas.", gen: "Gen", early: "Inicio", app: "WOS Guide también tiene temporizador de la trampa, héroes de apoyo para tu cuenta y recordatorios de tus cazas en el calendario. Gratis y sin descargas." },
    tr: { title: "Whiteout Survival ayı avı (Bear Hunt) hesaplayıcı | WOS Guide", desc: "Whiteout Survival için ücretsiz ayı avı (Bear Hunt) hesaplayıcı: Piyade, Mızrakçı ve Nişancılarını rallin ve katılımların arasında böl, en iyi kahramanları gör.", h1: "Whiteout Survival ayı avı (Bear Hunt) hesaplayıcı", intro: "Ayı avı (Bear Hunt veya Bear Trap), yaklaşık 2 günde bir yapılan, asker kaybı olmayan 30 dakikalık bir ittifak etkinliği. Ödüllerini hasar belirler. Askerlerini yaz, her yürüyüşe ne koyacağını gör.", rally: "Rallin", march: "Katılım yürüyüşü", tr: ["Piyade", "Mızrakçı", "Nişancı"], short: "Eksik", mix: "Nişancıların bitiyor: bazı yürüyüşler Mızrakçı veya Piyade alıyor, bunlar ayıya daha az vurur. Sadece Nişancıyla daha az yürüyüş gönder ya da daha çok Nişancı eğit.", none: "Ralli boyutunu veya yürüyüş sayısını gir.", cap: "Katılanlar: %100 Nişancı. Lider: yazdığın oran.", ratio: "Ayı avı için en iyi asker oranı", rat: ["<b>Katılırken:</b> %100 Nişancı.", "<b>Liderlik ederken:</b> çoğu rehber %10 Piyade, %10 Mızrakçı ve %80 Nişancı ile başlar.", "<b>Nesil 9–15:</b> bir kahraman değerlendirme sitesi en güçlü olarak %1 / %1 / %98 hesaplıyor.", "Mükemmel sabit oran yok: %1–5 değiştir ve en sert vuranı tut."], best: "Ayı avı kahramanları", bestn: "Topluluk rehberlerinden notlar. Sende olanları kullan.", gen: "Nesil", early: "Başlangıç", app: "WOS Guide'da ayrıca tuzak zamanlayıcısı, hesabına göre katılım kahramanları ve avların için takvim hatırlatıcıları var. Ücretsiz, indirme yok." },
  }[lang];
  const D = val(cut("const BD=", "};")), s = x => say(x, lang);
  const f = (k, label, max) => `<label><span>${label}</span><input id="${k}" type="number" min="0"${max ? ` max="${max}"` : ""} inputmode="numeric" value="${D[k]}"></label>`;
  const list = heroes.heroes.filter(h => RO[h.n]?.[0].split(" ").includes("bear")).sort((a, b) => a.g - b.g);
  const body = `<p>${t.intro}</p>
<div class="card"><div class="g">${f("i", t.tr[0])}${f("l", t.tr[1])}${f("m", t.tr[2])}</div>
<div class="g">${f("cap", s("Your rally size"))}${f("ms", s("Size of one march"))}${f("n", s("Marches you send to join"), 8)}</div>
<div class="g">${f("ri", s("Leader: Infantry %"), 50)}${f("rl", s("Leader: Lancer %"), 50)}</div>
<div class="out" id="o" aria-live="polite"></div></div>
<div class="card"><h2>${t.ratio}</h2><ul>${t.rat.map(x => `<li>${x}</li>`).join("")}</ul></div>
<div class="card"><h2>${t.best}</h2><ul><li>${s("<b>Joining:</b>")}</li><li>${s("<b>Leading:</b>")}</li></ul>
<p class="note" style="margin:12px 0 0">${t.bestn}</p>
${list.map(h => `<h3>${esc(h.n)} <span class="note">${h.g ? t.gen + " " + h.g : t.early}</span></h3><p>${esc(pick(RO[h.n].slice(1), lang))}</p>`).join("\n")}</div>
<div class="card"><h2>${s("Before the hunt")}</h2><ul>${["Move your city close", "Save your Bear formation", "Enhance the trap", "Leaders: start a new rally"].map(x => `<li>${s(x)}</li>`).join("")}</ul></div>
${openApp(lang, "bear-hunt", t.app)}`;
  const script = `${JS_NUM(lang)}
const X=${JSON.stringify({ rally: t.rally, march: t.march, tr: t.tr, short: t.short, mix: t.mix, none: t.none, cap: t.cap })};
const BB=()=>Object.fromEntries(["i","l","m","cap","ms","n","ri","rl"].map(k=>[k,Math.floor(Q(document.getElementById(k).value))]));
${SPLIT}
const row=(t,x)=>{const s=x.i+x.l+x.m;return"<h3>"+t+"</h3><p>"+[x.i,x.l,x.m].map((v,k)=>v?X.tr[k]+" <strong>"+N(v)+"</strong> ("+${lang === "tr" ? '"%"+Math.round(100*v/s)' : lang === "es" ? 'Math.round(100*v/s)+" %"' : 'Math.round(100*v/s)+"%"'}+")":"").filter(Boolean).join(" · ")+(x.s>0?(s?" · ":"")+'<span class="loss">'+X.short+" "+N(x.s)+"</span>":"")+"</p>"};
function run(){const{r,js}=bSplit();
 document.getElementById("o").innerHTML=(r?row(X.rally,r):"")+js.map((j,k)=>row(X.march+" "+(k+1),j)).join("")+(js.some(j=>j.i+j.l>0)?'<p class="loss" style="margin:10px 0 0">'+X.mix+"</p>":"")+'<p class="note" style="margin:10px 0 0">'+(r||js.length?X.cap:X.none)+"</p>"}
addEventListener("input",run);run();`;
  return page(lang, "bear-hunt", { ...t, body, script });
}

/* ================= Foundry Battle planner ================= */
function foundry(lang) {
  const t = {
    en: { title: "Whiteout Survival Foundry Battle planner | WOS Guide", desc: "Free Foundry Battle planner for Whiteout Survival: balance Legion 1 and Legion 2, split 4 groups, import members from screenshots, and copy the call-up.", h1: "Whiteout Survival Foundry Battle planner", intro: "Foundry Battle is a 1-hour alliance fight. Collect sign-ups, split members into 4 groups and share the battle plan. This page covers the planner; the full tool is in WOS Guide.", bal: "Balance Legion 1, Legion 2 and the 4 lanes", b: ["Put your strongest players in Legion 1: only its result sets your Foundry tier and alliance rewards.", "Split members into 4 groups: Prototype I, Prototype II, Boiler Room and Transit Station. The split balances power between groups.", "Each group takes its building at 3:00 and sends second marches to a repair facility. At 15:00 the centre opens."], ocr: "Import members from screenshots", ocrp: "Upload screenshots of the in-game member list. The planner reads names and power on your device, so you can tick who is joining and add them to the sign-up list.", call: "Copy the call-up and save the plan", callp: "Write a Foundry call-up for alliance chat, copy it in one tap, then copy the 4-group plan or save it as a PNG image.", app: "The full planner keeps sign-ups, balances the 4 groups, reads screenshots and copies the call-up. Free, no download." },
    es: { title: "Planificador de Foundry Battle, Whiteout Survival | WOS Guide", desc: "Planificador gratis de Foundry Battle: equilibra Legión 1 y Legión 2, reparte 4 grupos, importa miembros desde capturas y copia la convocatoria.", h1: "Planificador de Foundry Battle de Whiteout Survival", intro: "Foundry Battle es un combate de alianza de 1 hora. Recoge las inscripciones, reparte a los miembros en 4 grupos y comparte el plan de batalla. Esta página explica el planificador; la herramienta completa está en WOS Guide.", bal: "Equilibra la Legión 1, la Legión 2 y los 4 grupos", b: ["Pon a los más fuertes en la Legión 1: solo su resultado decide vuestro nivel de Foundry y las recompensas.", "Reparte a los miembros en 4 grupos: Prototipo I, Prototipo II, Sala de calderas y Estación de tránsito. El reparto equilibra el poder entre grupos.", "Cada grupo toma su edificio en el minuto 3 y manda las segundas marchas a una reparación. En el minuto 15 se abre el centro."], ocr: "Importa miembros desde capturas", ocrp: "Sube capturas de la lista de miembros del juego. El planificador lee nombres y poder en tu dispositivo, para que marques quién participa y los añadas a las inscripciones.", call: "Copia la convocatoria y guarda el plan", callp: "Prepara una convocatoria de Foundry para el chat de alianza, cópiala de un toque y luego copia el plan de 4 grupos o guárdalo como imagen PNG.", app: "El planificador completo guarda las inscripciones, equilibra los 4 grupos, lee capturas y copia la convocatoria. Gratis y sin descargas." },
    tr: { title: "Whiteout Survival Foundry Savaşı planlayıcı | WOS Guide", desc: "Whiteout Survival için ücretsiz Foundry Savaşı planlayıcı: Lejyon 1 ve 2'yi dengele, 4 grubu ayır, ekran görüntüsünden üye aktar, çağrıyı kopyala.", h1: "Whiteout Survival Foundry Savaşı planlayıcı", intro: "Foundry Savaşı 1 saatlik bir ittifak mücadelesidir. Kayıtları topla, üyeleri 4 gruba ayır ve savaş planını paylaş. Bu sayfa planlayıcıyı anlatır; tam araç WOS Guide içindedir.", bal: "Lejyon 1, Lejyon 2 ve 4 hattı dengele", b: ["En güçlü oyuncuları Lejyon 1'e koy: Foundry seviyenizi ve ittifak ödüllerini yalnızca onun sonucu belirler.", "Üyeleri 4 gruba ayır: Prototip I, Prototip II, Kazan Dairesi ve Transit İstasyonu. Dağılım gruplar arasındaki gücü dengeler.", "Her grup 3:00'te kendi binasını alır ve ikinci yürüyüşlerini bir onarım tesisine gönderir. 15:00'te merkez açılır."], ocr: "Ekran görüntüsünden üye aktar", ocrp: "Oyundaki üye listesinin ekran görüntülerini yükle. Planlayıcı isimleri ve gücü cihazında okur; katılanları işaretleyip kayıt listesine ekleyebilirsin.", call: "Çağrıyı kopyala ve planı kaydet", callp: "İttifak sohbeti için bir Foundry çağrısı yaz, tek dokunuşla kopyala, sonra 4 grup planını kopyala veya PNG görüntü olarak kaydet.", app: "Tam planlayıcı kayıtları tutar, 4 grubu dengeler, ekran görüntülerini okur ve çağrıyı kopyalar. Ücretsiz, indirme yok." },
  }[lang];
  const body = `<p>${t.intro}</p>
<div class="card"><h2>${t.bal}</h2><ul>${t.b.map(x => `<li>${x}</li>`).join("")}</ul></div>
<div class="card"><h2>${t.ocr}</h2><p>${t.ocrp}</p></div>
<div class="card"><h2>${t.call}</h2><p>${t.callp}</p></div>
${openApp(lang, "foundry-planner", t.app)}`;
  return page(lang, "foundry-planner", { ...t, body });
}

/* ================= Spanish and Turkish home pages ================= */
function home(lang) {
  const t = {
    es: { title: "WOS Guide en español: guía y calculadoras de Whiteout Survival", desc: "Planificador gratis de Whiteout Survival en español: puntos y historial de SvS, fragmentos de héroe, costes del Horno, Foundry, oso y códigos de regalo.", h1: "WOS Guide: guía y calculadoras de Whiteout Survival en español", intro: "Planificadores gratis para el oso, Foundry, Canyon y rallies, más una guía hecha para tu cuenta. Sin descargas y sin registro.", open: "Abrir WOS Guide en español", tools: "Calculadoras", d: ["puntos de tus aceleradores, cristales de fuego y Mithril, día a día.", "victorias, derrotas y rivales de cada estado, y dos estados cara a cara.", "fragmentos para cada estrella y cuántos te faltan.", "recursos, cristales de fuego y tiempo desde el nivel 1 hasta FC10.", "reparto de tropas para tu rally y tus marchas de apoyo, y los mejores héroes.", "inscripciones, 4 grupos, convocatoria y plan de batalla."], codes: "los códigos activos de Whiteout Survival, con copia de un toque.", inside: "Dentro de la app", list: [["hoy", "Eventos de hoy y cuentas atrás"], ["guia", "Tu plan: la marcha y qué mejorar primero"], ["foundry", "Planificador de Foundry con 4 grupos"], ["canyon", "Planificador de Canyon"], ["bear", "Calculadora del oso (Bear Hunt)"], ["rally", "Plan de rallies y héroes de apoyo"], ["gear", "Guía de equipo de jefe y de héroe"], ["tiendas", "Qué comprar en cada tienda"]] },
    tr: { title: "WOS Guide Türkçe: Whiteout Survival rehberi ve hesaplayıcılar", desc: "Türkçe ücretsiz Whiteout Survival planlayıcı: SvS puanı ve geçmişi, kahraman parçaları, Fırın maliyetleri, Foundry, ayı avı ve hediye kodları.", h1: "WOS Guide: Türkçe Whiteout Survival rehberi ve hesaplayıcılar", intro: "Bear Hunt, Foundry, Canyon ve ralliler için ücretsiz planlayıcılar, artı hesabına özel bir rehber. İndirme ve kayıt yok.", open: "WOS Guide'ı Türkçe aç", tools: "Hesaplayıcılar", d: ["hızlandırıcılarından, Ateş Kristallerinden ve Mithril'den gün gün puan.", "her eyaletin galibiyetleri, yenilgileri ve rakipleri; iki eyaleti karşılaştır.", "her yıldız için gereken parça ve ne kadar eksiğin olduğu.", "1. seviyeden FC10'a kaynaklar, Ateş Kristalleri ve süre.", "rallin ve katılımların için asker dağılımı ve en iyi kahramanlar.", "kayıtlar, 4 grup, çağrı ve savaş planı."], codes: "aktif Whiteout Survival kodları, tek dokunuşla kopyala.", inside: "Uygulamanın içinde", list: [["hoy", "Bugünün etkinlikleri ve geri sayımlar"], ["guia", "Planın: yürüyüşün ve önce neyi geliştireceğin"], ["foundry", "4 gruplu Foundry planlayıcı"], ["canyon", "Canyon planlayıcı"], ["bear", "Ayı avı hesaplayıcı (Bear Hunt)"], ["rally", "Ralli planı ve katılımcı kahramanlar"], ["gear", "Şef ve kahraman ekipmanı rehberi"], ["tiendas", "Her mağazada ne alınmalı"]] },
  }[lang];
  const faq = [1, 2, 3, 5].map(i => { const g = k => [...app.matchAll(new RegExp(`[,{\\n]${k}${i}:"([^"]*)"`, "g"))].map(m => m[1])[LANGS.indexOf(lang)]; return `<h3>${esc(g("q"))}</h3><p>${esc(g("a"))}</p>`; }).join("\n");
  const pass = {
    es: { title: "Pase de Alianza Fundadora", price: "15 € · pago único", features: "Guarda las listas de Rally en la nube, compártelas por enlace, envía convocatorias de Foundry a Discord y elimina la marca WOS Guide de las imágenes de tus planes.", note: "Opcional. Todos los planificadores siguen siendo gratuitos. Las inscripciones, los planes y la asistencia de Foundry y Canyon se quedan en tu dispositivo.", cta: "Ver pase de alianza" },
    tr: { title: "Kurucu İttifak Kartı", price: "15 € · tek seferlik ödeme", features: "Ralli kadrolarını buluta kaydet, bağlantıyla paylaş, Foundry çağrılarını Discord’a gönder ve plan görsellerinden WOS Guide markasını kaldır.", note: "İsteğe bağlı. Tüm planlayıcılar ücretsiz kalır. Foundry ve Canyon kayıtları, planları ve katılım bilgileri cihazında kalır.", cta: "İttifak kartını gör" },
  }[lang];
  const body = `<p>${t.intro}</p><p><a class="cta" href="/?lang=${lang}">${t.open}</a></p>
<div class="card"><h2 id="pass-title">${pass.title}</h2><p><b>${pass.price}</b></p><p>${pass.features}</p><p class="note">${pass.note}</p><a class="cta" href="/?lang=${lang}#rally~h_pass">${pass.cta}</a></div>
<div class="card"><h2>${t.tools}</h2><ul>${TOOLS.map((k, i) => `<li><a href="${pathOf(lang, k)}">${NAME[k][lang]}</a>: ${t.d[i]}</li>`).join("\n")}
<li><a href="/codes/">${W[lang].codes}</a>: ${t.codes}</li></ul></div>
<div class="card"><h2>${t.inside}</h2><ul>${t.list.map(([h, x]) => `<li><a href="/?lang=${lang}#${h}">${x}</a></li>`).join("\n")}</ul></div>
<div class="card">${faq}</div>`;
  return page(lang, "", { ...t, body });
}

/** Every built page: [file path, content]. */
export function build() {
  const make = { "svs-calculator": svsCalc, "svs-history": svsHist, "hero-calculator": heroCalc, "upgrade-costs": costs, "bear-hunt": bear, "foundry-planner": foundry };
  return [...LANGS.flatMap(l => [...(l === "en" ? [] : [[pathOf(l).slice(1) + "index.html", home(l)]]), ...TOOLS.map(t => [pathOf(l, t).slice(1) + "index.html", make[t](l)])]), ...privacyPages()];
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [p, s] of build()) { const f = fileURLToPath(at(p)); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); console.log(p, s.length); }
}
