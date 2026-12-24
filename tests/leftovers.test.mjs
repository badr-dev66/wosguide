// Small leftovers: preset undo and highlight, "I don't lead" state, Fill confirm, running hunt, wording.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startSite, chromium } from "./helpers.mjs";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
async function openPage(hash, init, arg) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  if (init) await ctx.addInitScript(init, arg);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash); await page.waitForTimeout(250);
  return { page, errors };
}
const pressed = (page, sel) => page.locator(sel).getAttribute("aria-pressed");

test("War Academy: preset highlight and undo", async () => {
  const { page } = await openPage("#academy");
  const box = id => page.locator(`#waLv input[data-wa="${id}"]`);
  assert.equal(await pressed(page, '[data-wap="start"]'), "true", "all zero = Just started");
  await box("flame_squad").fill("3"); await box("flame_squad").dispatchEvent("input");
  assert.equal(await pressed(page, '[data-wap="start"]'), "false");
  assert.ok(!(await page.locator("#waUndo").isVisible()));
  await page.click('[data-wap="near"]');
  assert.equal(await pressed(page, '[data-wap="near"]'), "true");
  assert.ok(await page.locator("#waUndo").isVisible());
  await page.click("#waUndo");
  assert.equal(await box("flame_squad").inputValue(), "3", "typed value back");
  assert.equal(await box("flame_legion").inputValue(), "0");
  assert.ok(!(await page.locator("#waUndo").isVisible()));
});

test("SvS: preset highlight and undo", async () => {
  const { page } = await openPage("#svs");
  assert.equal(await pressed(page, '[data-svpre="mid"]'), "true", "defaults = Medium");
  await page.click("#svItems summary");
  const fc = page.locator('#svIn input[data-sk="fc"]');
  await fc.fill("777"); await fc.dispatchEvent("input");
  assert.equal(await pressed(page, '[data-svpre="mid"]'), "false");
  await page.click('[data-svpre="big"]');
  assert.equal(await pressed(page, '[data-svpre="big"]'), "true");
  await page.click("#svUndo");
  assert.equal(await page.locator('#svIn input[data-sk="fc"]').inputValue(), "777");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("wosguia.svsinv")).fc);
  assert.equal(saved, 777, "undo is saved");
  assert.ok(!(await page.locator("#svUndo").isVisible()));
});

test("Bear: I don't lead shows as selected while rally size is 0", async () => {
  const { page } = await openPage("#bear");
  const btn = `button.qp[data-qsel='[data-b="cap"]']`;
  assert.equal(await pressed(page, btn), "true");
  await page.fill('[data-b="cap"]', "50000"); await page.locator('[data-b="cap"]').dispatchEvent("input");
  assert.equal(await pressed(page, btn), "false");
  await page.click(btn);
  assert.equal(await pressed(page, btn), "true");
});

test("Bear: a hunt started a few minutes ago shows as on now", async () => {
  const { page } = await openPage("#bear");
  const t = await page.evaluate(() => { const d = new Date(Date.now() - 10 * 6e4), z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; });
  await page.fill('[data-b="nx"]', t); await page.locator('[data-b="nx"]').dispatchEvent("input");
  assert.match(await page.locator("#bNext").textContent(), /on now/);
  await page.click("#bNow");
  assert.match(await page.locator("#bNext").textContent(), /on now/);
});

test("Foundry: Fill asks before replacing typed starters", async () => {
  const { page } = await openPage("#foundry");
  await page.fill("#fjPaste", "WF1:" + Buffer.from(JSON.stringify({ n: "Kara", l: 0 })).toString("base64"));
  await page.click("#fjImp");
  await page.fill("#fdCallStarters", "Typed Person");
  await page.click("#fdStart");
  assert.equal(await page.inputValue("#fdCallStarters"), "Typed Person", "first tap keeps it");
  assert.match(await page.locator("#fdStart").textContent(), /again/i);
  await page.click("#fdStart");
  assert.equal(await page.inputValue("#fdCallStarters"), "Kara");
  assert.doesNotMatch(await page.locator("#fdStart").textContent(), /again/i, "label back");
});

test("wording leftovers", () => {
  for (const s of ['waNoRate:"— ', "Academia de guerra", "de Acero", "`Necesita la Academia"]) assert.ok(!HTML.includes(s), s);
});

test("Foundry: typing after the warning puts the Fill label back", async () => {
  const { page } = await openPage("#foundry");
  await page.fill("#fjPaste", "WF1:" + Buffer.from(JSON.stringify({ n: "Kara", l: 0 })).toString("base64"));
  await page.click("#fjImp");
  await page.fill("#fdCallStarters", "Typed Person");
  await page.click("#fdStart");
  await page.locator("#fdCallStarters").pressSequentially(" B");
  assert.doesNotMatch(await page.locator("#fdStart").textContent(), /again/i);
});
