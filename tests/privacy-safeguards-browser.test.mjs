import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startSite } from "./helpers.mjs";

let server, base, browser;
before(async () => {
  ({server,base}=await startSite((path,res)=>{
    if(path!=="/privacy-test-fixture/")return false;
    res.writeHead(200,{"content-type":"text/html"}).end("<!doctype html><title>Synthetic cache fixture</title>");
    return true;
  }));
  browser=await chromium.launch();
});
after(async()=>{ await browser?.close();server?.close(); });

test("browser only loads and calls the analytics stub on ordinary allowlisted routes",async()=>{
  for(const entry of ["", "?pass_session=SYNTHETIC-CHECKOUT", "?roster=SYNTHETIC-ROSTER"]){
    const ctx=await browser.newContext({serviceWorkers:"block"}), scriptHits=[], countHits=[];
    await ctx.route(u=>!u.href.startsWith(base), async route=>{
      const req=route.request(), url=new URL(req.url());
      if(url.origin==="https://gc.zgo.at"&&url.pathname==="/count.js"){
        scriptHits.push(req.url());
        // Emulate the documented manual count integration; no real library or provider request.
        return route.fulfill({contentType:"application/javascript",body:'window.__syntheticCounts=[];window.goatcounter={count(data){window.__syntheticCounts.push(data.path);const endpoint=document.querySelector("script[data-goatcounter]").dataset.goatcounter;fetch(endpoint+"?p="+encodeURIComponent(data.path)).catch(()=>{});}};'});
      }
      if(url.origin==="https://wosguide.goatcounter.com"&&url.pathname==="/count"){
        countHits.push(url.searchParams.get("p"));
        return route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},body:""});
      }
      // Synthetic checkout/shared-roster responses only. No real payment, data or provider access.
      if(url.pathname.startsWith("/api/")){
        return route.fulfill({status:400,headers:{"access-control-allow-origin":"*","content-type":"application/json"},body:"{}"});
      }
      return route.abort();
    });
    try {
      const page=await ctx.newPage();
      await page.addInitScript(()=>localStorage.setItem("wosguia.snow","0"));
      const ordinaryInitial=!entry?page.waitForResponse(r=>r.url().includes("wosguide.goatcounter.com/count")&&new URL(r.url()).searchParams.get("p")==="/home"):null;
      await page.goto(base+entry+"#home");
      await page.waitForSelector("html.rdy");
      if(!entry){
        await ordinaryInitial;
        assert.equal(scriptHits.length,1);
        assert.equal(await page.locator("script[data-goatcounter]").getAttribute("data-goatcounter-settings"),'{"no_onload":true}');
        assert.ok(await page.evaluate(()=>window.__syntheticCounts.includes("/home")));
      } else {
        assert.equal(await page.locator("script[data-goatcounter]").count(),0);
        // Even after the app or test removes the sensitive parameter, navigation must not count.
        await page.evaluate(()=>history.replaceState(null,"",location.pathname+location.hash));
      }
      const countResponse=!entry?page.waitForResponse(r=>r.url().includes("wosguide.goatcounter.com/count")&&new URL(r.url()).searchParams.get("p")==="/costs"):null;
      await page.evaluate(()=>{location.hash="#costs~h_speed"});
      await page.waitForFunction(()=>document.documentElement.dataset.view==="costs");
      if(!entry){
        await countResponse;
        assert.deepEqual(await page.evaluate(()=>window.__syntheticCounts),["/home","/costs"]);
        assert.deepEqual(countHits,["/home","/costs"]);
      } else {
        // Force the public manual count entry point as well as navigation.
        await page.evaluate(()=>gcCount());
        assert.equal(scriptHits.length,0);
        assert.deepEqual(countHits,[]);
        assert.equal(await page.evaluate(()=>window.goatcounter===undefined),true);
      }
    } finally {await ctx.close();}
  }
});

test("activated service worker purges synthetic sensitive cache keys and preserves ordinary offline access",async()=>{
  const ctx=await browser.newContext();
  await ctx.route(u=>!u.href.startsWith(base),r=>r.abort());
  try {
    const page=await ctx.newPage();
    await page.goto(base+"privacy-test-fixture/");
    await page.evaluate(async()=>{
      const c=await caches.open("wosguide-v1");
      await c.put("/codes/?roster=SYNTHETIC",new Response("old roster cache"));
      await c.put("/?pass_session=SYNTHETIC",new Response("old checkout cache"));
      await c.put("/ordinary-synthetic",new Response("ordinary fixture"));
      await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    assert.deepEqual(await page.evaluate(async()=>[
      Boolean(await caches.match("/codes/?roster=SYNTHETIC")),
      Boolean(await caches.match("/?pass_session=SYNTHETIC")),
      await (await caches.match("/ordinary-synthetic")).text()
    ]),[false,false,"ordinary fixture"]);
    assert.equal(await page.evaluate(async()=>(await fetch("/codes/?roster=SYNTHETIC-NEW")).ok),true);
    assert.equal(await page.evaluate(async()=>Boolean(await caches.match("/codes/?roster=SYNTHETIC-NEW"))),false);
    await ctx.setOffline(true);
    assert.match(await page.evaluate(async()=>await (await fetch("/codes/")).text()),/gift codes/i);
    assert.equal(await page.evaluate(async()=>{try{await fetch("/codes/?roster=SYNTHETIC-NEW");return false}catch{return true}}),true);
  } finally {await ctx.close();}
});
