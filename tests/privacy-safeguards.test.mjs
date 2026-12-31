import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
const html=read("index.html");
const setup=html.match(/<script>\n\/\/ Never load analytics[\s\S]*?<\/script>/)[0].slice(8,-9);
const count=html.match(/function gcCount\(\)\{[\s\S]*?\n\}catch\(e\)\{\}\}/)[0];
test("checkout and shared roster entries never load or invoke analytics after URL cleanup",()=>{
 for(const query of ["?pass_session=SYNTHETIC","?roster=SYNTHETIC","?%72oster=SYNTHETIC","?ROSTER=SYNTHETIC"]){
  const appended=[], counts=[], location={search:query,hash:"#rally"};
  const document={head:{appendChild:s=>appended.push(s)},createElement:()=>({dataset:{}}),documentElement:{dataset:{view:"rally"}},title:"Rallies"};
  const goatcounter={count:x=>counts.push(x)};
  const ctx=vm.createContext({document,location,URLSearchParams,window:{goatcounter},goatcounter,VIEWS:["rally","home"]});
  vm.runInContext(setup+"\n"+count,ctx);
  location.search="";vm.runInContext("gcCount()",ctx);
  assert.equal(appended.length,0);assert.equal(counts.length,0);
 }
});
test("ordinary analytics reports only rendered allowlisted section identifier",()=>{
 const appended=[], counts=[], location={search:"?lang=en",hash:"#SYNTHETIC-secret"};
 const document={head:{appendChild:s=>appended.push(s)},createElement:()=>({dataset:{}}),documentElement:{dataset:{view:"home"}},title:"Home"};
 const goatcounter={count:x=>counts.push(x)};
 const ctx=vm.createContext({document,location,URLSearchParams,window:{goatcounter},goatcounter,VIEWS:["rally","home"]});
 vm.runInContext(setup+"\n"+count+"\ngcCount()",ctx);
 assert.equal(appended.length,1);assert.equal(counts.length,1);assert.equal(counts[0].path,"/home");
 document.documentElement.dataset.view="SYNTHETIC";vm.runInContext("gcCount()",ctx);
 location.search="?roster=SYNTHETIC";document.documentElement.dataset.view="rally";vm.runInContext("gcCount()",ctx);assert.equal(counts.length,1);
});
test("service worker removes only sensitive cache keys and bypasses caching sensitive requests",async()=>{
 const handlers={}, deleted=[], sent=[], cached=[];
 const reqs=["https://example.test/","https://example.test/?pass_session=SYNTHETIC","https://example.test/?roster=SYNTHETIC","https://example.test/codes/?lang=en"].map(url=>({url,method:"GET"}));
 const cache={keys:async()=>reqs,delete:async r=>deleted.push(r.url),put:async r=>cached.push(r.url)};
 let claim=false;
 const ctx={URL,location:{origin:"https://example.test"},self:{addEventListener:(k,fn)=>handlers[k]=fn,clients:{claim:async()=>{claim=true}}},caches:{open:async()=>cache,match:async()=>null},fetch:async(r,opts)=>{sent.push({r,opts});return {ok:true,clone(){return this}}}};
 vm.runInNewContext(read("sw.js"),ctx);
 let wait;handlers.activate({waitUntil:p=>{wait=p}});await wait;
 assert.deepEqual(deleted,reqs.slice(1,3).map(r=>r.url));assert.ok(claim);
 for(const request of reqs.slice(1,3)){
  let response;handlers.fetch({request,respondWith:p=>{response=p}});await response;
 }
 assert.equal(cached.length,0);assert.equal(sent[0].opts.cache,"no-store");assert.equal(sent[1].opts.cache,"no-store");
 let response;handlers.fetch({request:reqs[3],respondWith:p=>{response=p}});await response;await Promise.resolve();
 assert.deepEqual(cached,[reqs[3].url]);
});
