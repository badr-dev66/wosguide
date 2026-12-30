// Round 3 of easy inputs: Foundry call-up and Rallies.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";

const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });

async function openPage(hash, init, arg) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  if (init) await ctx.addInitScript(init, arg);
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(site.base + hash);
  await page.waitForTimeout(250);
  return { page, errors };
}

// ---------- Task 1: Foundry call-up ----------
test("next foundry fills UTC date and time", async () => {
  const { page } = await openPage("#foundry");
  await page.click("#fdNext");
  const day = await page.inputValue("#fdCallDay"), time = await page.inputValue("#fdCallTime");
  const want = await page.evaluate(() => {
    // sample schedule: Foundry Battle every second Sunday, counted from 10 January 2027, 14:00 UTC
    const d = new Date("2027-01-10T14:00Z"); while (d - 14 * 864e5 > Date.now()) d.setUTCDate(d.getUTCDate() - 14);
    while (d < new Date()) d.setUTCDate(d.getUTCDate() + 14);
    return { day: d.toISOString().slice(0, 10) };
  });
  assert.equal(time, "14:00");
  assert.equal(day, want.day);
});

test("no foundry event: hint, nothing filled", async () => {
  const { page } = await openPage("#foundry", () => localStorage.setItem("wosguia.events", JSON.stringify([{ n: "Bear Trap 1", t: "2026-12-24T13:00", e: 2 }])));
  await page.click("#fdNext");
  assert.equal(await page.inputValue("#fdCallDay"), "");
  assert.ok((await page.locator("#fdCallStatus").textContent()).trim().length > 0, "hint shown");
});

const code = o => "WF1:" + Buffer.from(JSON.stringify(o)).toString("base64");
async function signUps(page, rows) {
  await page.fill("#fjPaste", rows.map(code).join("\n"));
  await page.click("#fjImp");
}

test("team quick picks and fill starters update the preview", async () => {
  const { page } = await openPage("#foundry");
  await signUps(page, [{ n: "Kara", l: 0, p: 50 }, { n: "Nils", l: 1, p: 60 }, { n: "Ozzy", l: 2, p: 40 }]);
  await page.click("#fdNext");
  await page.click('button.qp[data-qsel="#fdCallTeam"] >> nth=1');
  const team = await page.inputValue("#fdCallTeam");
  assert.match(team, /2/);
  await page.click("#fdStart");
  const starters = await page.inputValue("#fdCallStarters");
  assert.ok(starters.includes("Nils") && starters.includes("Ozzy") && !starters.includes("Kara"), "Legion 2 + Either only: " + starters);
  await page.click('button.qp[data-qsel="#fdCallTeam"] >> nth=0');
  await page.click("#fdStart");
  const s1 = await page.inputValue("#fdCallStarters");
  assert.ok(s1.includes("Kara") && s1.includes("Ozzy") && !s1.includes("Nils"), "Legion 1 + Either only: " + s1);
  const pv = await page.inputValue("#fdCallPreview");
  assert.ok(pv.includes("Kara") && pv.includes("14:00"), pv);
});

test("fill skips the sample roster", async () => {
  const { page } = await openPage("#foundry");
  await page.click("#fdStart");
  assert.equal(await page.inputValue("#fdCallStarters"), "");
  assert.ok((await page.locator("#fdCallStatus").textContent()).trim().length > 0, "hint shown");
});

test("next foundry finds a Spanish or Turkish event name", async () => {
  for (const n of ["Dökümhane Savaşı", "Fundición"]) {
    const { page } = await openPage("#foundry", n => localStorage.setItem("wosguia.events", JSON.stringify([{ n, t: "2026-12-27T14:00", e: 14 }])), n);
    await page.click("#fdNext");
    assert.notEqual(await page.inputValue("#fdCallDay"), "", n);
  }
});

test("foundry tap buttons are 44px and outside labels", async () => {
  const { page } = await openPage("#foundry");
  const bad = await page.$$eval("#fdCall button", bs => bs.filter(b => b.offsetParent && (b.closest("label") || b.getBoundingClientRect().height < 44)).map(b => b.textContent));
  assert.deepEqual(bad, []);
  assert.equal(await page.locator("#fdNext, #fdStart").count(), 2);
});

// ---------- Task 2: Rally marches ----------
test("rally marches step within 1–6 and save", async () => {
  const { page } = await openPage("#rally");
  const step = d => page.click(`button.qs[data-qsel="#rMarch"][data-qd="${d}"]`);
  await page.fill("#rMarch", "1"); await page.locator("#rMarch").dispatchEvent("input");
  await step(-1);
  assert.equal(await page.inputValue("#rMarch"), "1");
  for (let i = 0; i < 7; i++) await step(1);
  assert.equal(await page.inputValue("#rMarch"), "6");
  await step(-1); await step(-1);
  assert.equal(await page.inputValue("#rMarch"), "4");
  await page.reload(); await page.waitForTimeout(250);
  assert.equal(await page.inputValue("#rMarch"), "4", "saved");
  assert.ok(await page.evaluate(() => document.getElementById("rMarch").labels.length > 0), "box keeps its label");
});

test("round 3 pages in three languages", async () => {
  const { page, errors } = await openPage("#foundry");
  const seen = [];
  for (const l of ["es", "tr", "en"]) {
    await page.click(`[data-lang="${l}"]`);
    seen.push(await page.locator("#fdNext").textContent());
    await page.evaluate(() => { location.hash = "#rally" }); await page.waitForTimeout(150);
    await page.evaluate(() => { location.hash = "#foundry" }); await page.waitForTimeout(150);
  }
  assert.equal(new Set(seen).size, 3, seen.join(" | "));
  await page.click('[data-lang="es"]');
  assert.equal(await page.locator('button.qp[data-qsel="#fdCallTeam"]').first().getAttribute("data-qv"), "Legión 1");
  assert.deepEqual(errors, []);
});
