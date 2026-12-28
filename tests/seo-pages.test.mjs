// What search engines see: titles, links, languages, and the built tool pages.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { chromium, startSite } from "./helpers.mjs";
import { build, furnace } from "../build/pages.mjs";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const SITE = "https://wosguide.org/";
const urls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const fileOf = u => { const p = u.slice(SITE.length).split(/[?#]/)[0]; return p === "" || p.endsWith("/") ? p + "index.html" : p; };
let server, base, browser;
before(async () => { ({ server, base } = await startSite()); browser = await chromium.launch(); });
after(async () => { await browser.close(); server.close(); });
async function open(path) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort());
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem("wosguia.snow", "0"));
  await page.goto(base + path);
  return { page, errors, ctx };
}

test("built pages are up to date (run: node build/pages.mjs)", () => {
  for (const [f, html] of build()) assert.ok(existsSync(new URL("../" + f, import.meta.url)) && read(f) === html, f);
});

test("every page has its own title, description, canonical, and one h1", () => {
  assert.equal(new Set(urls).size, 23);
  const titles = new Set(), descs = new Set();
  for (const u of urls) {
    const s = read(fileOf(u)), title = /<title>([^<]+)</.exec(s)[1], desc = /name="description" content="([^"]+)"/.exec(s)?.[1];
    assert.ok(title.length <= 65 && title.length >= 25, `${u} title ${title.length}`);
    assert.ok(desc && desc.length <= 160 && desc.length >= 100, `${u} description ${desc?.length}`);
    assert.ok(s.includes(`<link rel="canonical" href="${u}">`), u + " canonical");
    assert.equal(s.match(/<h1[ >]/g).length, 1, u);
    titles.add(title); descs.add(desc);
    for (const m of s.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)) JSON.parse(m[1]);
  }
  assert.equal(titles.size, urls.length); assert.equal(descs.size, urls.length);
});

test("the three languages point at each other, and every internal link exists", () => {
  for (const u of urls) {
    const s = read(fileOf(u)), alts = [...s.matchAll(/hreflang="(en|es|tr)" href="(https[^"]+)"/g)];
    if (alts.length) assert.ok(alts.some(a => a[2] === u), u + " lists itself");
    for (const [, , a] of alts) assert.ok(read(fileOf(a)).includes(`href="${u}"`), `${a} links back to ${u}`);
    for (const [, h] of s.matchAll(/<a [^>]*href="(\/[^"]*)"/g)) if (!h.includes("$")) assert.ok(existsSync(new URL("../" + fileOf(SITE.slice(0, -1) + h), import.meta.url)), `${u} -> ${h}`);
  }
});

test("the home page keeps its full title and links to the real pages", async () => {
  const { page, ctx } = await open("");
  await page.waitForSelector("html.rdy");
  assert.equal(await page.title(), /<title>([^<]+)</.exec(read("index.html"))[1]);
  for (const h of ["/codes/", "/svs-calculator/", "/svs-history/", "/hero-calculator/", "/upgrade-costs/", "/bear-hunt/", "/foundry-planner/"]) assert.equal(await page.locator(`#pgLine a[href="${h}"]`).count(), 1, h);
  await page.click('[data-lang="es"]');
  assert.match(await page.title(), /planificador gratis/);
  assert.equal(await page.locator('#pgLine a[href="/es/svs-calculator/"]').count(), 1);
  await page.goto(base + "#herocalc");
  await page.waitForFunction(() => /\| WOS Guide$/.test(document.title));
  await ctx.close();
});

test("/?lang=tr opens the app in Turkish and remembers it", async () => {
  const { page, errors, ctx } = await open("?lang=tr#svshist");
  await page.waitForSelector("html.rdy");
  assert.equal(await page.evaluate(() => document.documentElement.lang + location.search + location.hash), "tr#svshist");
  await page.goto(base + "codes/"); await page.goto(base);
  await page.waitForSelector("html.rdy");
  assert.equal(await page.evaluate(() => document.documentElement.lang), "tr");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("without JavaScript the home page still has its text and links", async () => {
  const ctx = await browser.newContext({ javaScriptEnabled: false }), page = await ctx.newPage();
  await page.goto(base);
  assert.ok(await page.locator('#homeBox a[href="/svs-calculator/"]').isVisible());
  assert.ok(await page.getByText("Is this official?").isVisible());
  await ctx.close();
});

test("pages don't jump while they load", async () => {
  for (const v of ["svshist", "costs", "gear"]) {
    const { page, ctx } = await open("codes/");
    await page.evaluate(() => localStorage.setItem("wosguia.v1", JSON.stringify({ open: "2026-07-01", estado: "1532", perfil: "f2p", stars: {} })));
    await page.addInitScript(() => { window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); });
    await page.goto(base + "#" + v); await page.waitForTimeout(1200);
    const c = await page.evaluate(() => window.__cls);
    assert.ok(c < 0.1, `${v} ${c}`);
    await ctx.close();
  }
});

test("SvS calculator adds up points by day", async () => {
  const { page, errors, ctx } = await open("svs-calculator/");
  const f = n => page.locator(`input[aria-label="${n}"]`);
  await f("Construction speedups").fill("10"); await f("Mithril").fill("2"); await f("Beast kills").fill("-5");
  assert.equal(await page.textContent("#tot"), "306,000"); // 10 h x 60 x 30 + 2 x 144,000
  assert.equal(await page.textContent("#days"), "Day 1: 18,000 · Day 4: 288,000");
  assert.deepEqual(errors, []); await ctx.close();
});

test("hero shard calculator matches the shard table", async () => {
  const { page, errors, ctx } = await open("hero-calculator/");
  assert.equal(await page.textContent("#n"), "1,065");
  await page.selectOption("#s", "3"); assert.equal(await page.textContent("#n"), "900");
  await page.fill("#h", "120"); assert.equal(await page.textContent("#m"), "Still missing: 780");
  await page.selectOption("#t", "2"); assert.equal(await page.textContent("#n"), "–");
  assert.deepEqual(errors, []); await ctx.close();
});

test("Furnace costs match the app's own Fire Crystal table", async () => {
  const fcs = new Function("return " + /const FCS=(\[\[.*?\]\]);/.exec(read("index.html"))[1])().slice(1);
  assert.deepEqual(furnace().slice(-10).map(r => [r.n, r.c[4], r.c[5]]), fcs);
  const { page, errors, ctx } = await open("es/upgrade-costs/");
  assert.match(await page.textContent("#c"), /^5\.715 Cristales de fuego · /); // 660 + 790 + 1190 + 1400 + 1675
  assert.deepEqual(errors, []); await ctx.close();
});

test("SvS history page shows a record and a head to head that agree with the app", async () => {
  const { page, errors, ctx } = await open("svs-history/");
  await page.fill("#a", "1127");
  await page.waitForSelector("#res h2");
  assert.match(await page.textContent("#res"), /Castle battle: 30–1 \(97%\)/);
  const opp = await page.locator("#res tbody tr").first().locator("td").nth(1).textContent();
  await page.fill("#b", opp);
  await page.waitForFunction(() => /times met/.test(document.getElementById("res").textContent));
  await page.fill("#a", "999999");
  await page.waitForFunction(() => /No SvS found/.test(document.getElementById("res").textContent));
  assert.deepEqual(errors, []); await ctx.close();
});

test("new pages fit a phone in every language", async () => {
  await Promise.all(build().map(async ([f]) => {
    const { page, errors, ctx } = await open(f.replace("index.html", ""));
    const r = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth, raw: /undefined|NaN|\[object|\$\{/.test(document.body.innerText) }));
    assert.deepEqual({ ...r, errors }, { wide: false, raw: false, errors: [] }, f);
    await ctx.close();
  }));
});

test("pictures come from this site, and the share picture is a real file", () => {
  const app = read("index.html");
  assert.ok(!/cloudinary|subframe\.com/.test(app));
  for (const f of ["home-tall.webp", "home-wide.webp"]) { assert.ok(app.includes(f), f); assert.ok(readFileSync(new URL("../" + f, import.meta.url)).length < 150000, f); }
  for (const u of urls) { const m = /og:image" content="https:\/\/wosguide\.org\/([^"]+)"/.exec(read(fileOf(u))); assert.ok(m && existsSync(new URL("../" + m[1], import.meta.url)), u); }
});

test("SvS history keeps the last 6 results on one line", async () => {
  for (const lang of ["en", "es", "tr"]) {
    const { page, ctx } = await open("codes/");
    await page.setViewportSize({ width: 360, height: 740 });
    await page.evaluate(() => localStorage.setItem("wosguia.v1", JSON.stringify({ open: "2026-07-01", estado: "1532", stars: {} })));
    await page.goto(base + `?lang=${lang}#svshist`);
    await page.waitForSelector("#shLast span");
    assert.equal(await page.locator("#shLast span").evaluateAll(a => new Set(a.map(x => Math.round(x.getBoundingClientRect().top))).size), 1, lang);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), lang);
    await ctx.close();
  }
});

test("Bear Hunt page splits troops by hand-checked numbers and the same way as the app", async () => {
  const { page, errors, ctx } = await open("bear-hunt/");
  const put = async v => { for (const [k, x] of Object.entries(v)) await page.fill("#" + k, String(x)); };
  await put({ i: 20000, l: 20000, m: 60000, cap: 50000, ms: 30000, n: 2, ri: 10, rl: 10 });
  const rows = await page.locator("#o h3 + p").allTextContents();
  assert.deepEqual(rows, [
    "Infantry 5,000 (10%) · Lancers 5,000 (10%) · Marksmen 40,000 (80%)", // the rally: 10/10/80 of 50,000
    "Lancers 10,000 (33%) · Marksmen 20,000 (67%)", // the last 20,000 Marksmen, then Lancers
    "Infantry 15,000 (75%) · Lancers 5,000 (25%) · Short by 10,000", // what is left: 20,000 of 30,000
  ]);
  assert.match(await page.textContent("#o"), /run out of Marksmen/);
  await page.evaluate(() => localStorage.setItem("wosguia.v1", JSON.stringify({ open: "2026-07-01", estado: "1532", stars: {}, bear: { i: 20000, l: 20000, m: 60000, cap: 50000, ms: 30000, n: 2, ri: 10, rl: 10 } })));
  await put({ cap: 0, n: 0 }); assert.match(await page.textContent("#o"), /Set your rally size/);
  await page.goto(base + "#bear"); await page.waitForSelector("#bOut .brow");
  const nums = s => (s.match(/\d[\d,]{3,}/g) || []).map(x => +x.replace(/,/g, "")).filter(Boolean);
  assert.deepEqual((await page.locator("#bOut .brow").allInnerTexts()).map(nums), rows.map(nums));
  assert.deepEqual(errors, []); await ctx.close();
});

test("Foundry planner pages are indexable in every language", async () => {
  const built = Object.fromEntries(build());
  for (const [path, lang, canon, cta] of [
    ["foundry-planner/", "en", "https://wosguide.org/foundry-planner/", "/?lang=en#foundry"],
    ["es/foundry-planner/", "es", "https://wosguide.org/es/foundry-planner/", "/?lang=es#foundry"],
    ["tr/foundry-planner/", "tr", "https://wosguide.org/tr/foundry-planner/", "/?lang=tr#foundry"],
  ]) {
    const file = path + "index.html", html = read(file);
    assert.equal(html, built[file], file + " is stale");
    assert.ok(html.includes(`<link rel="canonical" href="${canon}">`), path + " canonical");
    for (const [l, href] of [["en", "https://wosguide.org/foundry-planner/"], ["es", "https://wosguide.org/es/foundry-planner/"], ["tr", "https://wosguide.org/tr/foundry-planner/"], ["x-default", "https://wosguide.org/foundry-planner/"]])
      assert.ok(html.includes(`hreflang="${l}" href="${href}"`), `${path} hreflang ${l}`);
    assert.ok(urls.includes(canon), path + " sitemap");
    assert.ok(html.includes(`href="${cta}"`), path + " CTA");
    const { page, errors, ctx } = await open(path);
    assert.equal(await page.evaluate(() => document.documentElement.lang), lang);
    assert.equal((await page.goto(base + path)).status(), 200);
    assert.equal(await page.locator(`a.cta[href="${cta}"]`).count(), 1, path + " CTA");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + " width");
    await page.click(`a.cta[href="${cta}"]`);
    await page.waitForSelector("html.rdy");
    assert.equal(await page.evaluate(() => location.hash), "#foundry");
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("gift-codes is a noindex alias of /codes/ and stays out of the sitemap", async () => {
  const html = read("gift-codes/index.html");
  assert.ok(html.includes('<link rel="canonical" href="https://wosguide.org/codes/">'));
  assert.ok(html.includes('<meta name="robots" content="noindex, follow">'));
  assert.ok(html.includes('<meta http-equiv="refresh" content="0; url=/codes/">'));
  assert.ok(html.includes('<a href="/codes/">Go to Whiteout Survival Gift Codes</a>'));
  assert.ok(!urls.some(u => u.includes("/gift-codes")));
  const { server, base } = await startSite();
  try {
    const res = await fetch(base + "gift-codes/");
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.ok(body.includes('href="https://wosguide.org/codes/"'));
    assert.ok(body.includes("url=/codes/"));
  } finally { server.close(); }
});

test("every hero note has a Turkish version", () => {
  const app = read("index.html"), get = (from, to) => { const i = app.indexOf(from) + from.length; return new Function("return " + app.slice(i, app.indexOf(to, i) + 1))(); };
  const tr = get("\nconst TRM=", "};\n"), notes = get("\nconst RO=", "};");
  assert.deepEqual(Object.entries(notes).filter(([, n]) => !n[3] && !tr[n[1]]).map(([h]) => h), []);
});
