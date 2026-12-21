// Browser tests for the search box.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, startSite } from "./helpers.mjs";

let server, base, browser;

before(async () => {
  ({ server, base } = await startSite());
  browser = await chromium.launch();
});

after(async () => { await browser?.close(); server?.close(); });

async function openPage(hash = "") {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  await ctx.route(u => !u.href.startsWith(base), r => r.abort()); // no fonts or analytics
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base + hash);
  return { page, errors };
}

const firstName = page => page.locator("#qList li").first().locator("b").textContent();
const names = page => page.locator("#qList li b").allTextContents();

test('typing "bear" lists Bear Hunt first', async () => {
  const { page, errors } = await openPage();
  await page.fill("#q", "bear");
  assert.equal(await firstName(page), "Bear Hunt");
  assert.equal(await page.getAttribute("#q", "aria-expanded"), "true");
  assert.deepEqual(errors, []);
});

test("clicking a result opens that tab", async () => {
  const { page } = await openPage();
  await page.fill("#q", "codes");
  await page.locator("#qList li").first().click();
  await page.waitForFunction(() => document.querySelector('section[data-v="codigos"]').classList.contains("on"));
  assert.equal(await page.inputValue("#q"), "");
  assert.equal(await page.locator("#qList").isHidden(), true);
});

test("Enter opens the first result", async () => {
  const { page } = await openPage();
  await page.fill("#q", "troops");
  await page.press("#q", "Enter");
  await page.waitForFunction(() => document.querySelector('section[data-v="tropas"]').classList.contains("on"));
});

test("no match says so and escapes the text", async () => {
  const { page } = await openPage();
  await page.fill("#q", "<b>zzz");
  assert.equal(await page.locator("#qList").isHidden(), true);
  assert.match(await page.textContent("#qMsg"), /<b>zzz/);
  assert.equal(await page.locator("#qMsg b").count(), 0);
});

test("odd characters do not throw", async () => {
  const { page, errors } = await openPage();
  for (const c of ["(", "+", "*", "["]) await page.fill("#q", c);
  assert.deepEqual(errors, []);
});

test("spaces only shows nothing", async () => {
  const { page } = await openPage();
  await page.fill("#q", "   ");
  assert.equal(await page.locator("#qList").isHidden(), true);
  assert.equal(await page.textContent("#qMsg"), "");
});

test("Escape closes the list", async () => {
  const { page } = await openPage();
  await page.fill("#q", "bear");
  await page.press("#q", "Escape");
  assert.equal(await page.locator("#qList").isHidden(), true);
  assert.equal(await page.getAttribute("#q", "aria-expanded"), "false");
});

