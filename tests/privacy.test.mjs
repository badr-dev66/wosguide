import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, startSite } from "./helpers.mjs";
import { build } from "../build/pages.mjs";
let browser, server, base;
before(async () => { ({ server, base } = await startSite()); });
after(async () => { if (browser) await browser.close(); if (server) server.close(); });
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const urls = { en: ["privacy/", "Privacy", "Contact"], es: ["es/privacy/", "Privacidad", "Contacto"], tr: ["tr/privacy/", "Gizlilik", "İletişim"] };
test("generated privacy pages stay marked draft, offline-readable and not indexed; no ad scripts", () => {
  for (const [lang, [url]] of Object.entries(urls)) {
    const s = read(url + "index.html");
    assert.ok(s.includes('<html lang="' + lang + '">'));
    assert.match(s, /name="robots" content="noindex, nofollow"/);
    assert.match(s, /<section id="contact">/);
    assert.doesNotMatch(s, /<script\b|googlesyndication|adsbygoogle|ca-pub-/i);
    assert.ok(!read("sitemap.xml").includes("wosguide.org/" + url));
  }
  for(const [path, html] of build()) assert.equal(read(path), html, path);
});
test("verified ads.txt is exact and ad-serving code remains absent", () => {
  assert.equal(read("ads.txt"), "google.com, pub-6549270280292310, DIRECT, f08c47fec0942fa0\n");
  for (const path of ["index.html", "codes/index.html", ...build().map(([f]) => f)]) {
    assert.doesNotMatch(read(path), /pagead2\.googlesyndication\.com|adsbygoogle|ca-pub-/i, path);
  }
});
test("all built public guides have localized Privacy and Contact links, Codes includes all languages", () => {
  for (const [path, html] of build()) {
    if (path.endsWith("privacy/index.html")) continue;
    const lang = /^es\//.test(path) ? "es" : /^tr\//.test(path) ? "tr" : "en", [url, privacy, contact] = urls[lang];
    assert.ok(html.includes('<a href="/' + url + '">' + privacy + '</a>'), path);
    assert.ok(html.includes('<a href="/' + url + '#contact">' + contact + '</a>'), path);
  }
  for (const [url] of Object.values(urls)) {
    assert.ok(read("codes/index.html").includes('href="/' + url + '"'));
    assert.ok(read("codes/index.html").includes('href="/' + url + '#contact"'));
  }
});
for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test("privacy and contact navigation works on " + viewport.width + "px", async () => {
    browser ||= await chromium.launch();
    const ctx = await browser.newContext({ viewport, serviceWorkers: "block" });
    await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.addInitScript(() => localStorage.setItem("wosguia.snow","0"));
    for (const [lang, [url, privacy, contact]] of Object.entries(urls)) {
      for (const from of ["?lang=" + lang, (lang === "en" ? "" : lang + "/") + "bear-hunt/", "codes/"]) {
        await page.goto(base + from);
        if (from.startsWith("?")) await page.waitForSelector("html.rdy");
        const a = page.locator('a[href="/' + url + '"]').last(), b = page.locator('a[href="/' + url + '#contact"]').last();
        assert.equal(await a.textContent(), privacy);
        assert.equal(await b.textContent(), contact);
        const box = await b.boundingBox(); assert.ok(box && box.height >= 44 && box.width >= 24, from);
        await b.click();
        await page.waitForURL(base + url + "#contact");
        assert.equal(await page.locator("html").getAttribute("lang"),lang);
        assert.ok(await page.locator("#contact").isVisible());
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, url);
        assert.equal(await page.locator("h1").count(),1);
      }
    }
    assert.deepEqual(errors,[]);
    await ctx.close();
  });
}
