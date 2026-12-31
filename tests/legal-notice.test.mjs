// All identities below are fabricated. No real PII, network calls or production endpoints used.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "./helpers.mjs";
import worker from "../worker/legal/src/index.js";

const SAMPLE = {
  name: "Synthetic Example & Co",
  address: "100 Fictional Road\nExample City",
  taxId: "TEST-TAX-ID",
  email: "operator+test@example.invalid",
  effectiveDate: "2027-01-01",
  extraDoNotRender: "SYNTHETIC_IGNORED_FIELD",
};
const enabled = { LEGAL_NOTICE_ENABLED: "1", LEGAL_NOTICE_JSON: JSON.stringify(SAMPLE) };
const request = (path, method = "GET") => new Request("https://legal.example.invalid" + path, { method });

function protection(res) {
  assert.match(res.headers.get("cache-control"), /no-store/);
  assert.equal(res.headers.get("cdn-cache-control"), "no-store");
  assert.equal(res.headers.get("cloudflare-cdn-cache-control"), "no-store");
  assert.match(res.headers.get("x-robots-tag"), /noindex/);
  assert.equal(res.headers.get("referrer-policy"), "no-referrer");
  assert.match(res.headers.get("content-security-policy"), /default-src 'none'/);
  assert.match(res.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(res.headers.get("access-control-allow-origin"), null);
  assert.equal(res.headers.get("set-cookie"), null);
}

test("legal Worker is isolated and disabled by default; no real operator data or deployment route", () => {
  const conf = readFileSync(new URL("../worker/legal/wrangler.toml", import.meta.url), "utf8");
  assert.match(conf, /name = "wosguide-legal"/);
  assert.match(conf, /workers_dev = false/);
  assert.match(conf, /preview_urls = false/);
  assert.match(conf, /LEGAL_NOTICE_ENABLED = "0"/);
  assert.match(conf, /\[observability\]\s+enabled = false/);
  assert.doesNotMatch(conf, /LEGAL_NOTICE_JSON|WOS_KV|STRIPE|routes?\s*=/);
  const src = readFileSync(new URL("../worker/legal/src/index.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /console\.|caches\.|goatcounter|adsbygoogle|fetchImpl|STRIPE|WOS_KV/i);
});

test("complete configured operator record renders human-readable EN, ES and TR HTML", async () => {
  for (const [path, lang, label] of [["/", "es", "Aviso legal"], ["/es", "es", "Aviso legal"], ["/en", "en", "Legal notice"], ["/tr/", "tr", "Yasal bildirim"]]) {
    const res = await worker.fetch(request(path), enabled); protection(res);
    assert.equal(res.status, 200); assert.equal(res.headers.get("content-language"), lang);
    const body = await res.text();
    assert.ok(body.includes('<html lang="' + lang + '">'));
    assert.ok(body.includes("<h1>" + label + "</h1>"));
    assert.match(body, /<dl><dt>/);
    assert.match(body, /Synthetic Example &amp; Co/);
    assert.match(body, /100 Fictional Road\nExample City/);
    assert.match(body, /TEST-TAX-ID/);
    assert.match(body, /href="mailto:operator%2Btest@example\.invalid"/);
    assert.match(body, /<time datetime="2027-01-01">2027-01-01<\/time>/);
    assert.doesNotMatch(body, /SYNTHETIC_IGNORED_FIELD|<script\b|<img\b|<iframe\b|<link\b|adsbygoogle/i);
    assert.ok(body.includes('href="/' + lang + '" lang="' + lang + '"'));
    assert.ok(body.includes('aria-current="page"'));
    const head = await worker.fetch(request(path, "HEAD"), enabled);
    protection(head); assert.equal(head.status,200); assert.equal(await head.text(),"");
  }
});

test("unapproved, absent or malformed config never renders even partial identity", async () => {
  for (const env of [{}, { ...enabled, LEGAL_NOTICE_ENABLED: "0" }, { LEGAL_NOTICE_ENABLED: "1", LEGAL_NOTICE_JSON: "{broken" }, { ...enabled, LEGAL_NOTICE_JSON: JSON.stringify({ ...SAMPLE, address: "" }) }, { ...enabled, LEGAL_NOTICE_JSON: JSON.stringify({ ...SAMPLE, effectiveDate: "2027-02-31" }) }, { ...enabled, LEGAL_NOTICE_JSON: JSON.stringify({ ...SAMPLE, email: "operator@example.invalid?bcc=other@example.invalid" }) }]) {
    const res = await worker.fetch(request("/en"), env); protection(res);
    assert.equal(res.status,503); assert.doesNotMatch(await res.text(), /Synthetic Example|TEST-TAX-ID|example\.invalid|\{broken/);
  }
});

test("user-controlled requests and extra fields cannot reflect or inject configuration", async () => {
  const attack = { ...SAMPLE, name: '<img src=x onerror=alert(1)>', address: '& <script>bad()</script>', extraDoNotRender: "PRIVATE_EXTRA" };
  const env = { ...enabled, LEGAL_NOTICE_JSON: JSON.stringify(attack) };
  const ok = await worker.fetch(request("/en"),env); protection(ok);
  const body = await ok.text();
  assert.match(body, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(body, /&amp; &lt;script&gt;bad\(\)&lt;\/script&gt;/);
  assert.doesNotMatch(body, /<img\b|<script\b|PRIVATE_EXTRA/);
  for (const [path, method, status] of [["/en?identity=REFLECTME", "GET", 400], ["/REFLECTME", "GET", 404], ["/tr", "POST", 405], ["/es", "OPTIONS", 405], ["/en?identity=REFLECTME", "HEAD", 400]]) {
    const res = await worker.fetch(request(path, method), enabled); protection(res);
    assert.equal(res.status,status);
    if(status===405) assert.equal(res.headers.get("allow"),"GET, HEAD");
    assert.doesNotMatch(await res.text(), /REFLECTME|Synthetic Example|TEST-TAX-ID/);
  }
});

let browser, server, base;
before(async () => {
  // Local-only bridge exercises the real Worker fetch entry point with fictional configuration.
  server = createServer(async (req,res) => {
    const r = await worker.fetch(new Request("http://127.0.0.1:" + server.address().port + req.url, { method:req.method }), enabled);
    res.writeHead(r.status,Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  base = "http://127.0.0.1:" + server.address().port;
});
after(async () => { if(browser) await browser.close(); if(server) server.close(); });
for (const viewport of [{ width:390, height:844 }, { width:1440, height:900 }]) {
  test("legal notice accessible without JavaScript at " + viewport.width + "px", async () => {
    browser ||= await chromium.launch();
    const ctx = await browser.newContext({ viewport, javaScriptEnabled:false, serviceWorkers:"block" });
    const unexpected = [];
    await ctx.route(u=>!u.href.startsWith(base),route=>{unexpected.push(route.request().url());return route.abort()});
    const page=await ctx.newPage();
    try {
      await page.goto(base+"/es");
      assert.equal(await page.locator("html").getAttribute("lang"),"es");
      assert.equal(await page.getByRole("heading",{level:1}).textContent(),"Aviso legal");
      assert.ok(await page.locator("address").isVisible());
      assert.ok(await page.getByRole("link",{name:SAMPLE.email}).isVisible());
      const nav=page.getByRole("navigation");
      for(const [name,path,label,lang] of [["English","/en","Legal notice","en"],["Türkçe","/tr","Yasal bildirim","tr"],["Español","/es","Aviso legal","es"]]) {
        const link=nav.getByRole("link",{name});
        const box=await link.boundingBox(); assert.ok(box && box.height>=44);
        await link.click();
        await page.waitForURL(base+path);
        assert.equal(await page.locator("html").getAttribute("lang"),lang);
        assert.equal(await page.getByRole("heading",{level:1}).textContent(),label);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      }
      assert.deepEqual(unexpected,[]);
    } finally {await ctx.close()}
  });
}
