// Long plans are copied in parts short enough for the game's chat; short texts are copied whole, as before.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const names = n => Array.from({ length: n }, (_, i) => ["Player Name ", "lord69920", "Captain", "Bones"][i % 4] + (10 + i));
async function openPage(hash, n, lang = "en", block = false) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] }), errors = [];
  await ctx.route(u => !u.href.startsWith(site.base), r => r.abort());
  const list = names(n).map((n, i) => ({ n, l: 0, p: 400 - i, a: 3, c: 0 }));
  await ctx.addInitScript(([v1, ros, block]) => { if (!localStorage.getItem("wosguia.v1")) { localStorage.setItem("wosguia.v1", v1); localStorage.setItem("wosguia.rosters", ros); } if (block) navigator.clipboard.writeText = () => Promise.reject(new Error("no")); },
    [JSON.stringify({ estado: "", open: "2026-01-01", perfil: "f2p", stars: {}, ej: false, lang }), JSON.stringify({ cur: 0, list: [{ name: "A", mode: "atk", leaders: "", march: 2, mem: [], fs: list, cs: list }] }), block]);
  const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
  await page.goto(site.base + hash); await page.waitForTimeout(250);
  return { page, errors, clip: () => page.evaluate(() => navigator.clipboard.readText()) };
}

for (const [hash, k, title] of [["#foundry", "fg", /FOUNDRY/], ["#canyon", "cc", /CANYON/]]) for (const lang of ["en", "es", "tr"]) test(`${hash} ${lang}: a plan for 29 players comes in short parts with nobody missing`, async () => {
  const { page, errors, clip } = await openPage(hash, 29, lang), m = `#${k}Msg2`;
  await page.click(`#${k}Auto`); await page.click(`#${k}Copy`); await page.waitForSelector(`${m} [data-cp]`);
  const got = [await clip()], n = await page.locator(`${m} [data-cp]`).count() - 1;
  assert.ok(n > 1); assert.match(await page.textContent(m), new RegExp(`${n}`));
  for (let i = 1; i < n; i++) { await page.click(`${m} [data-cp="${i}"]`); await page.waitForSelector(`${m} [data-cp="${i}"].sec`); got.push(await clip()); }
  for (const g of got) assert.ok(g.length <= 300, `${g.length} characters`);
  await page.click(`${m} [data-cp="-1"]`); await page.waitForTimeout(100); const all = await clip();
  assert.match(all, title); assert.equal(got.join("\n").replace(/\s+/g, " "), all.trim().replace(/\s+/g, " "));
  for (const x of names(29)) assert.ok(got.some(g => g.includes(x)), `${x} is whole in one part`);
  assert.ok(got.at(-1).split("\n").length > 1, "the signature is not a message of its own");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(errors, []);
});

test("without emojis the plan keeps who leads and who collects, and the choice is remembered", async () => {
  const { page, clip } = await openPage("#foundry", 29);
  await page.click("#fgAuto"); await page.click("#fgCopy"); await page.click("#fgMsg2 [data-cpe]"); await page.waitForTimeout(100);
  await page.click('#fgMsg2 [data-cp="-1"]'); await page.waitForTimeout(100); const t = await clip();
  assert.doesNotMatch(t, /\p{Extended_Pictographic}/u); assert.equal(t.match(/\[Lead\] /g).length, 4); assert.equal(t.match(/\[Bolts\] /g).length, 4);
  for (const x of names(29)) assert.ok(t.includes(x), x);
  await page.reload(); await page.waitForTimeout(250); await page.click("#fgCopy"); await page.waitForTimeout(100); assert.doesNotMatch(await clip(), /\p{Extended_Pictographic}/u);
  await page.click("#fgMsg2 [data-cpe]"); await page.waitForTimeout(100); assert.match(await clip(), /👑/u);
});

test("a short text is copied whole without part buttons", async () => {
  const { page, clip } = await openPage("#templates", 2);
  await page.evaluate(() => { const o = document.getElementById("tpOut"); o.value = "Rally at 20:00"; document.getElementById("tpCopy").click(); });
  await page.waitForTimeout(150); assert.equal(await clip(), "Rally at 20:00"); assert.equal(await page.locator("#tpMsg [data-cp]").count(), 0);
});

test("when the phone refuses to copy, the part is shown to copy by hand", async () => {
  const { page } = await openPage("#foundry", 29, "en", true);
  await page.click("#fgAuto"); await page.click("#fgCopy"); await page.waitForSelector("#fgMsg2 textarea");
  assert.match(await page.inputValue("#fgMsg2 textarea"), /FOUNDRY PLAN/); await page.click('#fgMsg2 [data-cp="1"]');
  await page.waitForFunction(() => !/FOUNDRY PLAN/.test(document.querySelector("#fgMsg2 textarea").value)); assert.equal(await page.locator("#fgMsg2 [data-cp].sec").count(), 1);
});
