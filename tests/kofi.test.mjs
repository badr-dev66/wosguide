// Quiet Ko-fi support links: post-OCR review on Foundry/Canyon, and static page footers.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, startSite } from "./helpers.mjs";
import { build } from "../build/pages.mjs";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const KOFI = "https://ko-fi.com/wosguide";
const COPY = { en: "Support WOS Guide", es: "Apoyar WOS Guide", tr: "WOS Guide'ı destekle" };
// Legal notices must remain informational, not solicit contributions.
// Keep the exception exact: every other generated guide still requires Ko-fi.
const PRIVACY = new Set(["privacy/index.html", "es/privacy/index.html", "tr/privacy/index.html"]);
const STATIC = [
  "codes/index.html",
  ...build().map(([f]) => f).filter(f => !PRIVACY.has(f)),
];

function footerLink(html) {
  const foot = /<footer[\s\S]*?<\/footer>/.exec(html)?.[0] || "";
  const a = /<a\b[^>]*href="https:\/\/ko-fi\.com\/wosguide"[^>]*>/.exec(foot)?.[0] || "";
  return { foot, a };
}

function contrast(fg, bg) {
  const lum = ([r, g, b]) => {
    const f = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const parse = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const [l1, l2] = [lum(parse(fg)), lum(parse(bg))].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}

test("static SEO pages keep a quiet footer Ko-fi link", () => {
  for (const f of STATIC) {
    const { foot, a } = footerLink(read(f));
    assert.ok(a, f + " footer Ko-fi link");
    assert.match(a, /target="_blank"/, f);
    assert.match(a, /rel="noopener noreferrer"/, f);
    const lang = f.startsWith("es/") ? "es" : f.startsWith("tr/") ? "tr" : "en";
    assert.match(foot, new RegExp(COPY[lang].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), f + " copy");
  }
  for (const f of PRIVACY) {
    const { a } = footerLink(read(f));
    assert.equal(a, "", f + " privacy notice must not solicit support");
  }
  const app = read("index.html");
  assert.match(app, /support:"Support WOS Guide"/);
  assert.match(app, /support:"Apoyar WOS Guide"/);
  assert.match(app, /support:"WOS Guide'ı destekle"/);
  assert.match(app, /class="note shsup"><a href="\$\{esc\(KOFI_URL\)\}" target="_blank" rel="noopener noreferrer">\$\{T\("support"\)\}<\/a>/);
});

let server, base, browser;
before(async () => { ({ server, base } = await startSite()); browser = await chromium.launch(); });
after(async () => { await browser.close(); server.close(); });

async function open(path, { lang } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  if (lang) await ctx.addInitScript(l => localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "", open: "2026-07-01", perfil: "f2p", stars: {}, ej: false, lang: l })), lang);
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  await page.goto(base + path);
  return { page, ctx };
}

async function picture(rows) {
  const page = await browser.newPage({ viewport: { width: 414, height: 420 }, deviceScaleFactor: 2 });
  await page.setContent(`<body style="margin:0;font-family:Arial;background:#d5e6f7;color:#21456d"><h1 style="font-size:20px;text-align:center">Foundry Battle</h1>${rows.map(([n, p]) => `<div style="margin:12px"><b style="font-size:17px">${n}</b><div style="font-size:15px">Power: ${p}</div></div>`).join("")}`);
  const buffer = await page.screenshot(); await page.close();
  return { name: "list.png", mimeType: "image/png", buffer };
}

test("static footers show the Ko-fi link on a phone without sideways scroll", async () => {
  for (const path of ["codes/", "svs-calculator/", "es/bear-hunt/", "tr/"]) {
    const { page, ctx } = await open(path);
    const link = page.locator(`footer a[href="${KOFI}"]`);
    await link.scrollIntoViewIfNeeded();
    assert.equal(await link.getAttribute("target"), "_blank", path);
    assert.equal(await link.getAttribute("rel"), "noopener noreferrer", path);
    const look = await link.evaluate(el => {
      const s = getComputedStyle(el), bg = getComputedStyle(el.closest("footer") || document.body);
      return { color: s.color, bg: bg.backgroundColor === "rgba(0, 0, 0, 0)" ? getComputedStyle(document.body).backgroundColor : bg.backgroundColor, text: el.textContent.trim(), wide: document.documentElement.scrollWidth > innerWidth };
    });
    assert.equal(look.wide, false, path + " overflow");
    assert.ok(look.text.length > 0, path);
    assert.ok(contrast(look.color, look.bg) >= 4.5, `${path} contrast ${contrast(look.color, look.bg).toFixed(2)} ${look.color} on ${look.bg}`);
    await ctx.close();
  }
});

for (const [hash, k, lang] of [["#foundry", "f", "en"], ["#canyon", "c", "en"], ["#foundry", "f", "es"], ["#canyon", "c", "tr"]]) {
  test(`${hash} ${lang}: Check the names shows a quiet Ko-fi link under the action buttons`, async () => {
    const { page, ctx } = await open(hash.slice(1) ? hash : "", { lang });
    await page.goto(base + hash);
    await page.waitForSelector("html.rdy");
    await page.setInputFiles(`#sh${k}F`, [await picture([["Hunter", "255,034,118"], ["Lady Frost", "298,112,450"]])]);
    await page.waitForSelector(`#sh${k}Box`, { timeout: 60000 });
    const box = page.locator(`#sh${k}Box`);
    const link = box.locator(`.shsup a[href="${KOFI}"]`);
    assert.equal(await link.count(), 1);
    assert.equal(await link.getAttribute("target"), "_blank");
    assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
    assert.equal((await link.textContent()).trim(), COPY[lang]);
    const layout = await page.evaluate(id => {
      const root = document.getElementById(id), buttons = [...root.querySelectorAll(".prow .btn")], a = root.querySelector(".shsup a");
      const ar = a.getBoundingClientRect();
      const crowd = buttons.some(b => { const r = b.getBoundingClientRect(); return !(ar.top >= r.bottom - 1 || ar.bottom <= r.top + 1); });
      const s = getComputedStyle(a), bg = getComputedStyle(root).backgroundColor === "rgba(0, 0, 0, 0)" ? getComputedStyle(document.body).backgroundColor : getComputedStyle(root).backgroundColor;
      return { crowd, below: ar.top >= Math.max(...buttons.map(b => b.getBoundingClientRect().bottom)) - 1, wide: document.documentElement.scrollWidth > innerWidth, color: s.color, bg, inRow: !!a.closest(".prow") };
    }, `sh${k}Box`);
    assert.equal(layout.inRow, false, "link stays out of the button row");
    assert.equal(layout.crowd, false, "link overlaps a primary button");
    assert.equal(layout.below, true, "link sits under the action buttons");
    assert.equal(layout.wide, false, "no sideways scroll");
    assert.ok(contrast(layout.color, layout.bg) >= 4.5, `contrast ${contrast(layout.color, layout.bg).toFixed(2)}`);
    await link.scrollIntoViewIfNeeded();
    const clear = await page.evaluate(id => {
      const nav = document.querySelector(".grps")?.getBoundingClientRect();
      const a = document.querySelector(`#${id} .shsup a`), ar = a.getBoundingClientRect();
      const linkHit = document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2);
      const buttonsClear = [...document.querySelectorAll(`#${id} .prow .btn`)].every(b => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return hit === b && (!nav || r.bottom <= nav.top + 1) && (ar.top >= r.bottom - 1 || ar.bottom <= r.top + 1);
      });
      return { buttonsClear, linkClear: linkHit === a && (!nav || ar.bottom <= nav.top + 1) };
    }, `sh${k}Box`);
    assert.equal(clear.buttonsClear, true, "action buttons stay clear of the link and tab bar");
    assert.equal(clear.linkClear, true, "Ko-fi link stays readable above the tab bar");
    await ctx.close();
  });
}
