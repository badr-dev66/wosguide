// Homepage discovery of the optional Founding Alliance Pass.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

let site, browser;
before(async () => { site = await startSite(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); site?.server.close(); });

const CASES = {
  en: [/Founding Alliance Pass/, /€15 · one-time payment/, /All planners remain free/, /See Alliance Pass/],
  es: [/Pase de Alianza Fundadora/, /15 € · pago único/, /Todos los planificadores siguen siendo gratuitos/, /Ver pase de alianza/],
  tr: [/Kurucu İttifak Kartı/, /15 € · tek seferlik ödeme/, /Tüm planlayıcılar ücretsiz kalır/, /İttifak kartını gör/],
};
for (const [lang, words] of Object.entries(CASES)) test(`home pass: ${lang}, mobile layout and direct navigation without checkout`, async () => {
  const ctx = await browser.newContext({ serviceWorkers:"block", viewport: {width:320,height:780}, reducedMotion:"reduce" });
  const errors = [], outside = [];
  await ctx.route(u => !u.href.startsWith(site.base), r => { outside.push(r.request().url()); return r.abort(); });
  await ctx.addInitScript(() => localStorage.setItem("wosguia.snow","0"));
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  try {
    await page.goto(site.base+"?lang="+lang+"#home");
    const card = page.locator("#homeBox .hpass");
    await card.waitFor();
    for (const word of words) assert.match(await card.innerText(),word);
    const link = card.getByRole("link");
    assert.equal(await link.getAttribute("href"),"#rally~h_pass");
    assert.ok(await link.evaluate(a => a.getBoundingClientRect().height >= 44),"large enough tap target");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),"no sideways overflow");
    assert.ok(await page.locator(".hfire a[href='#guia'], .hfire a[href='#datos']").isVisible(),"free guide remains the hero CTA");
    await link.click();
    await page.waitForURL(/#rally~h_pass$/);
    await page.waitForFunction(() => document.activeElement?.id === "passTitle");
    assert.equal(await page.locator("section[data-v='rally']").evaluate(e=>e.classList.contains("on")),true);
    assert.ok(await page.locator("#passBox").evaluate(e=>{ const r=e.getBoundingClientRect();return r.top>=-1&&r.top<innerHeight; }),"pass is in view");
    assert.ok(await page.locator("#passBuy").isEnabled(),"existing checkout button remains active");
    assert.ok(await page.locator("#rCopy").isEnabled(),"free rally planner remains available");
    assert.ok(!outside.some(u=>/\/api\/checkout|checkout\.stripe\.com/.test(u)),"pass info link never starts checkout");
    assert.deepEqual(errors,[]);
  } finally { await ctx.close(); }
});

test("direct link works on desktop and the FAQ describes optional server storage", async () => {
  const ctx = await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:800},reducedMotion:"reduce"});
  await ctx.route(u=>!u.href.startsWith(site.base),r=>r.abort());
  const page=await ctx.newPage();
  try {
    await page.goto(site.base+"#rally~h_pass");
    await page.waitForFunction(()=>document.activeElement?.id==="passTitle");
    assert.equal(await page.locator("#passTitle").innerText(),"Founding Alliance Pass");
    await page.goto(site.base+"#home");
    await page.getByText("Where is my data saved?",{exact:true}).click();
    assert.match(await page.locator(".hfaq details[open] p").innerText(),/cloud roster.*stored on the server/);
    await page.getByText("Do I need the Alliance Pass?",{exact:true}).click();
    assert.match(await page.locator(".hfaq details[open] p").last().innerText(),/planners remain free/);
    for (const [lang, words] of Object.entries(CASES).filter(([l])=>l!=="en")) {
      await page.goto(site.base+lang+"/");
      const card=page.locator(".card").filter({has:page.locator("#pass-title")});
      for(const word of words)assert.match(await card.innerText(),word);
      await card.getByRole("link").click();
      await page.waitForFunction(()=>document.activeElement?.id==="passTitle");
      assert.equal(await page.evaluate(()=>document.documentElement.lang),lang);
      assert.match(await page.locator("#passTitle").innerText(),words[0]);
    }
  } finally {await ctx.close();}
});
