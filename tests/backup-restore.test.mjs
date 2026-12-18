// Browser tests for restoring backups and for loading saved data.
// Run: node --test tests/   (needs Playwright with Chromium: npm i -g playwright && npx playwright install chromium)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };

let server, base, browser;

before(async () => {
  server = createServer(async (req, res) => {
    let p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (p.endsWith("/")) p += "index.html";
    try {
      const body = await readFile(join(ROOT, p));
      res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});

after(async () => { await browser?.close(); server?.close(); });

async function openPage() {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort()); // no fonts or analytics
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  return { page, errors };
}

// Backup codes are "WGB1:" + base64 of a JSON object of localStorage keys to string values.
const backupCode = entries => "WGB1:" + Buffer.from(JSON.stringify(
  Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, JSON.stringify(v)]))
)).toString("base64");

const ymdDaysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// Paste a backup code into the real "Restore from code" box, as a user would.
async function restore(page, code) {
  await page.goto(base + "#datos");
  await page.fill("#bkIn", code);
  await Promise.all([page.waitForEvent("load"), page.click("#bkLoad")]);
}

async function show(page, tab) {
  await page.evaluate(t => { location.hash = t; }, tab);
  await page.waitForTimeout(300);
}

test("Rally tab still renders after restoring a roster with an unknown mode", async () => {
  const { page, errors } = await openPage();
  await restore(page, backupCode({ "wosguia.rosters": { cur: 0, list: [
    { name: "Old", mode: "defense", leaders: "", march: 2, mem: [{ n: "Ana", h: ["Jessie"] }] }] } }));
  await show(page, "rally");
  assert.deepEqual(errors, []);
  assert.equal(await page.locator("#mList .mrow").count(), 1);
});

test("Rally tab still renders after restoring a member without a hero list", async () => {
  const { page, errors } = await openPage();
  await restore(page, backupCode({ "wosguia.rosters": { cur: 0, list: [
    { name: "Old", mode: "atk", leaders: "", march: 2, mem: [{ n: "Ana" }] }] } }));
  await show(page, "rally");
  assert.deepEqual(errors, []);
  assert.equal(await page.locator("#mList .mrow").count(), 1);
});

test("Guide tab still renders after restoring settings with an invalid server date", async () => {
  const { page, errors } = await openPage();
  await restore(page, backupCode({ "wosguia.v1": { estado: "", open: "not a date", perfil: "f2p", stars: {}, ej: false, lang: "en" } }));
  await show(page, "guia");
  assert.deepEqual(errors, []);
  assert.equal(await page.locator("#march .slot").count(), 3);
});

test("Guide tab gives a free-to-play goal on a server under 40 days old", async () => {
  const { page, errors } = await openPage();
  await restore(page, backupCode({ "wosguia.v1": { estado: "", open: ymdDaysAgo(10), perfil: "f2p", stars: {}, ej: false, lang: "en" } }));
  await show(page, "guia");
  assert.deepEqual(errors, []);
  const goals = await page.locator("#march .slot .goal").allTextContents();
  assert.equal(goals.length, 3);
  assert.ok(!goals.some(g => /Jeronimo|Natalia/.test(g)), `paid hero suggested to F2P: ${goals.join(" | ")}`);
});

test("a valid backup still restores the saved roster", async () => {
  const { page, errors } = await openPage();
  await restore(page, backupCode({ "wosguia.rosters": { cur: 0, list: [
    { name: "Keep", mode: "gar", leaders: "Kai", march: 3, mem: [{ n: "Omar", h: ["Patrick"] }, { n: "Mei", h: [] }] }] } }));
  await show(page, "rally");
  assert.deepEqual(errors, []);
  assert.equal(await page.locator("#mList .mrow").count(), 2);
  assert.equal(await page.inputValue("#rostName"), "Keep");
  assert.equal(await page.inputValue("#rLeaders"), "Kai");
});
