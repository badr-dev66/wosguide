import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "../build/pages.mjs";
import { chromium, startSite } from "./helpers.mjs";

const URL = "https://wos-guide-legal-notice.sincerearch3.chatgpt.site";
const LABEL = { en: "Legal notice", es: "Aviso legal", tr: "Yasal bildirim" };
const read = f => readFileSync(new globalThis.URL("../" + f, import.meta.url), "utf8");
const checkLink = (html, lang) => {
  const links = [...html.matchAll(/<a\b[^>]*data-legal-notice[^>]*>[^<]+<\/a>/g)].map(m=>m[0]);
  const expected = links.filter(a => a.includes('href="' + URL + '#' + lang + '"'));
  assert.equal(expected.length,1,lang);
  assert.match(expected[0], /rel="noopener noreferrer"/);
  assert.match(expected[0], /referrerpolicy="no-referrer"/);
  assert.ok(expected[0].endsWith(">" + LABEL[lang] + "</a>"));
  assert.doesNotMatch(expected[0], /target=|onclick=|onmousedown=/i);
};

test("all generated pages exactly match build output and contain only their translated safe legal link", () => {
  for (const [file, html] of build()) {
    assert.equal(read(file),html,file);
    const lang=file.startsWith("es/")?"es":file.startsWith("tr/")?"tr":"en";
    checkLink(html,lang);
    assert.equal((html.match(/data-legal-notice/g)||[]).length,1,file);
  }
  const main=read("index.html"),codes=read("codes/index.html");
  checkLink(main,"en");
  for(const lang of Object.keys(LABEL)) checkLink(codes,lang);
  assert.equal((codes.match(/data-legal-notice/g)||[]).length,3);
  assert.doesNotMatch(main+codes+build().map(([,html])=>html).join(""), /pagead2\.googlesyndication\.com|adsbygoogle|ca-pub-/i);
});

let server, base, browser;
before(async()=>{({server,base}=await startSite())});
after(async()=>{if(browser) await browser.close();if(server) server.close()});
for (const viewport of [{width:390,height:844},{width:1440,height:900}]) {
  test("legal links readable, language-aware and navigation sends no referrer at "+viewport.width+"px",async()=>{
    browser ||= await chromium.launch();
    const ctx = await browser.newContext({viewport,serviceWorkers:"block"}), legalHits=[];
    // Never access the real legal-notice site. Synthetic route only, including clicks.
    await ctx.route(u=>!u.href.startsWith(base),route=>{
      const req=route.request();
      if(req.url().startsWith(URL)) {
        legalHits.push({url:req.url(),referer:req.headers().referer});
        return route.fulfill({contentType:"text/html",body:"<!doctype html><h1>Synthetic notice</h1>"});
      }
      return route.abort();
    });
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(String(error)));
    await page.addInitScript(()=>localStorage.setItem("wosguia.snow","0"));
    async function check(path,lang) {
      await page.goto(base+path);
      if(path.startsWith("?")) await page.waitForSelector("html.rdy");
      const a=page.locator('a[data-legal-notice][href="'+URL+'#'+lang+'"]');
      assert.equal(await a.count(),1,path);
      assert.equal(await a.textContent(),LABEL[lang]);
      assert.equal(await a.getAttribute("rel"),"noopener noreferrer");
      assert.equal(await a.getAttribute("referrerpolicy"),"no-referrer");
      await a.scrollIntoViewIfNeeded();
      const bounds=await a.boundingBox(); assert.ok(bounds && bounds.height>=44,path);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,path);
      const old=legalHits.length;
      await a.click();
      await page.waitForURL(URL+"/#"+lang);
      assert.equal(legalHits.length,old+1);
      assert.equal(legalHits.at(-1).referer,undefined);
      assert.equal(await page.locator("h1").textContent(),"Synthetic notice");
    }
    try {
      for(const lang of Object.keys(LABEL)){
        await check("?lang="+lang+"#home",lang);
        await check((lang==="en"?"":lang+"/")+"bear-hunt/",lang);
        await check("codes/",lang);
      }
      assert.deepEqual(errors,[]);
    } finally {await ctx.close()}
  });
}
