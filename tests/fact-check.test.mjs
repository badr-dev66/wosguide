// Facts checked on 26 Dec 2026: generation days, Gen 20, the Lumak Bokan rename and the January transfer.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const back = n => { const d = new Date(); d.setDate(d.getDate() - n); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(v => String(v).padStart(2, "0")).join("-"); };
async function openPage(hash, { day = 100, lang = "en", stars = {}, extra = {} } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(site.base), r => r.abort());
  await ctx.addInitScript(o => { if (sessionStorage.k) return; sessionStorage.k = 1; for (const k in o) localStorage.setItem(k, o[k]); },
    { "wosguia.v1": JSON.stringify({ estado: "", open: back(day), perfil: "f2p", stars, ej: false, lang }), ...extra });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(site.base + hash); await page.waitForTimeout(300);
  return { page, errors };
}
const lines = page => page.locator("#lineBox .tml > div").allTextContents();

test("generations come on day 50, day 113 and then every 84 days", async () => {
  const { page, errors } = await openPage("#linea");
  const days = {};
  for (const t of await lines(page)) { const m = /^Day (\d+)Gen (\d+)/.exec(t); if (m) days[m[2]] = +m[1]; }
  assert.equal(days[2], 50);
  for (let g = 3; g <= 20; g++) assert.equal(days[g], 113 + 84 * (g - 3), `Gen ${g}`);
  assert.deepEqual(errors, []);
});

test("the timeline has the checked days, in order", async () => {
  const { page } = await openPage("#linea");
  const l = await lines(page), at = s => +/^Day (\d+)/.exec(l.find(x => x.includes(s)) || "")?.[1];
  for (const [s, d] of [["Cave Hyena", 25], ["Fire Crystal Age", 70], ["Titan Roc", 50], ["Snow Leopard", 70], ["Cave Lion", 113], ["up to T4", 176], ["Iron Rhino", 197], ["War Academy", 225],
    ["Charms 12–16", 281], ["Frost Gorilla", 281], ["Fire Crystal 6–8", 323], ["Chameleon", 365], ["T5–T6", 365], ["Fire Crystal 9–10", 491], ["T12", 701]]) assert.equal(at(s), d, s);
  const n = l.map(x => +/^Day (\d+)/.exec(x)[1]);
  assert.deepEqual(n, [...n].sort((a, b) => a - b));
});

test("a Gen 19 state sees the announced Gen 20 heroes in every language", async () => {
  for (const lang of ["en", "es", "tr"]) {
    const { page, errors } = await openPage("#guia", { day: 1460, lang });
    const t = await page.textContent("#count");
    for (const w of ["Gen 19", "Beira", "Howie", "Zephyra", "1541"]) assert.ok(t.includes(w), `${lang}: ${w} in ${t}`);
    assert.deepEqual(errors, []);
  }
});

test("Walis Bokan in old saves, rosters and codes becomes Lumak Bokan", async () => {
  const mem = [{ n: "Ana", h: ["Walis Bokan", "Patrick"] }];
  const { page, errors } = await openPage("#rally", { stars: { "Walis Bokan": 4 }, extra: {
    "wosguia.rosters": JSON.stringify({ cur: 0, list: [{ name: "A", mode: "gar", leaders: "Kai", march: 2, mem }] }),
    "wosguia.me": JSON.stringify({ n: "Ana", h: ["Walis Bokan"] }) } });
  assert.deepEqual(await page.locator("#mcHeroes [aria-pressed=true]").allTextContents(), ["Lumak Bokan"]);
  await page.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
  await page.fill("#mcIn", "WG1:" + Buffer.from(JSON.stringify({ n: "Omar", h: ["Walis Bokan"] })).toString("base64"));
  await page.click("#mcImport");
  const r = await page.evaluate(() => ({ mem: JSON.parse(localStorage.getItem("wosguia.rosters")).list[0].mem }));
  assert.deepEqual(r.mem.map(m => [m.n, m.h]), [["Ana", ["Lumak Bokan", "Patrick"]], ["Omar", ["Lumak Bokan"]]]);
  assert.deepEqual(errors, []);
});

test("January transfer: official dates and groups, newest states included", async () => {
  const { page, errors } = await openPage("#transfer");
  const next = page.locator("#tgBox .tgc", { hasText: "3–9 Jan 2027" });
  for (const [n, want] of [["4519", "4446–4519"], ["4520", "4520–4553"], ["4626", "4554–4626"]]) {
    await page.fill("#tgIn", n); await page.locator("#tgIn").dispatchEvent("change"); await page.waitForTimeout(100);
    const t = await next.textContent();
    assert.ok(t.includes(want) && t.includes("3–9 Jan 2027"), `${n}: ${t}`);
  }
  assert.match(await next.textContent(), /confirmed/);
  assert.deepEqual(errors, []);
});

test("each generation has one Hall of Heroes, one Lucky Wheel and one event hero; Freya is the Hall of Heroes one in Gen 10", async () => {
  const { page } = await openPage("#guia", { day: 710 });
  const html = await page.content(), H = [...html.matchAll(/\["([^"]+)",(\d+),"(?:inf|lan|tir)","(rueda|salon|eventos)"\]/g)];
  for (let g = 2; g <= 19; g++) assert.deepEqual(H.filter(m => +m[2] === g).map(m => m[3]).sort(), ["eventos", "rueda", "salon"], `Gen ${g}`);
  assert.equal(H.find(m => m[1] === "Freya")[3], "salon");
  assert.equal(H.find(m => m[1] === "Gregory")[3], "eventos");
});

test("Sonya, Gisela and Bertha are described by what their Expedition skills do", async () => {
  const main = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(main, /her buffs are lancer-only|procs that raise enemy damage taken\. Garrison|debilita a los lanceros enemigos/);
  assert.match(main, /Sonya:\["pvp","Damage and Attack for all troops/);
  for (const n of ["Sonya", "Gisela", "Bertha"]) { // the squad builder and the hero card use two Turkish lists
    const en = new RegExp(`\\n${n}:\\["[^"]*","([^"]*)"`).exec(main)[1], card = new RegExp(`"${n}": "([^"]*)"`).exec(main)[1];
    assert.ok(main.includes(`"${en}": "${card}"`), `${n}: same Turkish text in both lists`);
  }
  assert.match(main, /Gisela:\["gar def","Infantry Defense, plus a chance of more Defense and less damage taken/);
});
