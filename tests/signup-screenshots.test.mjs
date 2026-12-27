// Foundry and Canyon sign-ups from screenshots of the in-game list: shots.js reads them in the browser, the leader checks, then adds.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startSite, chromium } from "./helpers.mjs";
import "../shots.js";

const S = globalThis.WosShots;
const site = await startSite(), browser = await chromium.launch();
after(async () => { await browser.close(); site.server.close(); });
const word = (text, x0, y0, x1, y1, conf = 90) => ({ text, x0, y0, x1, y1, conf });
async function openPage(hash, { lang = "en", store = {} } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
  const sent = [], errors = [];
  await ctx.route(u => !u.href.startsWith(site.base), r => r.abort());
  await ctx.addInitScript(o => { for (const k in o) localStorage.setItem(k, o[k]); }, { "wosguia.v1": JSON.stringify({ estado: "", open: "2026-07-01", perfil: "f2p", stars: {}, ej: false, lang }), ...store });
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => { if (r.method() !== "GET") sent.push(r.url()); });
  await page.goto(site.base + hash); await page.waitForTimeout(250);
  return { page, errors, sent };
}
async function picture(rows, html) {
  const page = await browser.newPage({ viewport: { width: 414, height: 420 }, deviceScaleFactor: 2 });
  await page.setContent(`<body style="margin:0;font-family:Arial;background:#d5e6f7;color:#21456d"><h1 style="font-size:20px;text-align:center">Foundry Battle</h1>${html || rows.map(([n, p]) => `<div style="margin:12px"><b style="font-size:17px">${n}</b><div style="font-size:15px">Power: ${p}</div></div>`).join("")}`);
  const buffer = await page.screenshot(); await page.close();
  return { name: "list.png", mimeType: "image/png", buffer };
}
const list = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem("wosguia.rosters"))?.list[0][k], key);
const rows = page => page.$$eval(".shl > div", d => d.map(x => { const [on, n, p] = x.querySelectorAll("input"); return [on.checked, n.value, p.value]; }));

test("power numbers and names are told apart from the game's own words", () => {
  assert.equal(S.power("Power: 123,456,789"), 123.456789);
  assert.equal(S.power("123.456.789"), 123.456789);
  assert.equal(S.power("45.3M"), 45.3);
  assert.equal(S.power("Snow Fox 2"), null);
  for (const t of ["Legion 1 Combatants: 8/30", "Lv. 30", "Power: 123,456,789", "Foundry Battle", "R4", "3 hours ago", "Suplentes"]) assert.equal(S.name(t), "", t);
  for (const [t, n] of [["[ICE]Lady Frost", "Lady Frost"], ["R4 Boss Lv. 28", "Boss"], ["Kai 201.5M", "Kai"], ["8. Mr T", "Mr T"], ["xX_Hunter_Xx", "xX_Hunter_Xx"], ["lord123456789", "lord123456789"], ["Иван", "Иван"]]) assert.equal(S.name(t), n);
});

test("power is matched to its own player in one column, in two columns and on the same row", () => {
  const plain = a => a.map(x => [x.n, x.p, x.on]);
  assert.deepEqual(plain(S.parse([word("Ana", 100, 100, 160, 120), word("50.5M", 100, 125, 160, 143), word("Omar", 100, 200, 170, 220), word("40.2M", 100, 225, 160, 243), word("Tips", 100, 400, 140, 420)])),
    [["Ana", 50.5, true], ["Omar", 40.2, true], ["Tips", 0, false]]);
  assert.deepEqual(plain(S.parse([word("Ana", 100, 100, 160, 120), word("Omar", 500, 101, 570, 121), word("50.5M", 100, 125, 160, 143), word("40.2M", 500, 126, 560, 144)])), [["Ana", 50.5, true], ["Omar", 40.2, true]]);
  assert.deepEqual(plain(S.parse([word("Ana", 100, 100, 160, 120), word("50,500,000", 600, 100, 700, 120), word("Omar", 100, 160, 170, 180), word("40,200,000", 600, 160, 700, 180)])), [["Ana", 50.5, true], ["Omar", 40.2, true]]);
  assert.deepEqual(plain(S.parse([word("T9274", 80, 100, 150, 118), word("2001334118", 300, 112, 390, 128), word("Bluestreak", 80, 160, 190, 178), word("156700441", 300, 172, 390, 188)])), [["T9274", 2001.334118, true], ["Bluestreak", 156.700441, true]]);
});

test("stray text in a list with power numbers is dropped, or kept apart from the players", async () => {
  assert.deepEqual(S.parse([word("Ana", 100, 100, 160, 120), word("50.5M", 100, 125, 160, 143), word("75S)", 400, 200, 440, 220), word("Blur", 400, 260, 440, 280, 35), word("Zoe", 100, 300, 160, 320)]).map(x => [x.n, x.on]), [["Ana", true], ["Zoe", false]]);
  const { page } = await openPage("#foundry");
  await page.setInputFiles("#shfF", [await picture([], `<b style="font-size:17px">Hunter</b><div>Power: 255,034,118</div><p style="margin-top:90px;font-size:17px">Winter banner</p>`)]);
  await page.waitForSelector("#shfBox", { timeout: 60000 });
  assert.match(await page.textContent("#shfMsg"), /^1 players? found/);
  assert.equal(await page.locator("#shfBox > .shl > div").count(), 1);
  assert.equal(await page.locator(".shd").getAttribute("open"), null, "other text starts folded");
  await page.click(".shd summary"); await page.check(".shd input[type=checkbox]"); await page.click('[data-shadd="f"]');
  assert.deepEqual((await list(page, "fs")).map(x => x.n), ["Hunter", "Winter banner"]);
});

// Same layout as the game's "Legion 1 Combatants" window: commanders and a total on top, avatars, badges, rows cut off by scrolling.
const gameRow = ([n, p]) => `<div style="height:66px;margin:5px 27px;background:#a9c0ea;border-radius:8px;position:relative"><i style="position:absolute;left:6px;top:6px;width:52px;height:52px;background:repeating-linear-gradient(45deg,#a33,#dc8 8px,#373 14px)"></i><b style="position:absolute;left:62px;top:17px;font-size:14px;color:#3c5a94;white-space:nowrap">${n}</b><span style="position:absolute;left:62px;top:40px;width:11px;height:12px;border-radius:4px;background:#e8f4ff;border:1px solid #37a"></span><span style="position:absolute;left:79px;top:38px;font-size:12px;color:#3a7cae">${p}</span><span style="position:absolute;right:16px;top:3px;font-size:11px;background:#3a3;color:#fff">Voted</span><span style="position:absolute;right:11px;top:26px;font-size:13px;color:#283">Join</span></div>`;
const gameScreen = (rows, shift = 0, legion = 1) => `<style>h1{display:none}</style><div style="background:#111;height:60px"></div><div style="background:#dbe6f6;height:360px;overflow:hidden"><div style="background:#5f86c4;color:#fff;text-align:center;font-weight:bold;font-size:17px;padding:6px">Legion ${legion} Combatants</div><div style="color:#fff;background:#6fa5e4;margin:8px 27px;padding:8px;font-weight:bold;font-size:11px">Legion Commander: &nbsp; &nbsp; &nbsp; BigBoss &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; IceQueen</div><div style="margin:8px 27px;font-weight:bold;font-size:14px;color:#557">Power <span style="float:right;color:#57a">6,447,758,384</span></div><div style="height:240px;overflow:hidden"><div style="margin-top:${-shift}px">${rows.map(gameRow).join("")}</div></div></div>`;

test("the game's own sign-up window gives only the players, with the legion from its title", async () => {
  const { page, errors } = await openPage("#foundry"), all = [["BigBoss", "404,133,301"], ["S Omar", "245,017,717"], ["Lady Frost", "739,532,724"], ["Mehmet07", "339,444,124"], ["lord123456789", "299,147,464"], ["Hunter", "84,699,894"]];
  await page.setInputFiles("#shfF", [await picture([], gameScreen(all)), await picture([], gameScreen(all, 210))]);
  await page.waitForSelector("#shfBox", { timeout: 60000 });
  assert.deepEqual(await rows(page), all.map(([n, p]) => [true, n, String(Math.round(+p.replace(/,/g, "") / 1e6))]));
  assert.equal(await page.inputValue('[data-shleg="f"]'), "0");
  await page.click('[data-shno="f"]'); await page.setInputFiles("#shfF", [await picture([], gameScreen(all, 0, 2))]); await page.waitForSelector("#shfBox", { timeout: 60000 });
  assert.equal(await page.inputValue('[data-shleg="f"]'), "1");
  assert.deepEqual(errors, []);
});

test("a power number split in two is joined, a neighbouring number is not", () => {
  assert.deepEqual(S.joinNum([word("192,444", 100, 100, 170, 118), word("244", 176, 100, 205, 118)]).map(w => w.text), ["192,444,244"]);
  assert.deepEqual(S.joinNum([word("192,444", 100, 100, 170, 118), word("244", 400, 100, 430, 118)]).map(w => w.text), ["192,444", "244"]);
});

test("a small reading slip uses the spelling already in the alliance, but never joins numbered accounts", () => {
  assert.equal(S.known("Mehmef", ["Mehmet", "Ana"]), "Mehmet");
  assert.equal(S.known("barbel", ["Bärbel"]), "Bärbel");
  assert.equal(S.known("Farm Ice 2", ["Farm Ice 1"]), "Farm Ice 2");
  assert.equal(S.known("Kal", ["Kai"]), "Kal");
});

for (const [hash, k, key] of [["#foundry", "f", "fs"], ["#canyon", "c", "cs"]]) test(`${hash}: two overlapping screenshots are read, checked and added without leaving the device`, async () => {
  const { page, errors, sent } = await openPage(hash);
  const a = await picture([["IceKing", "345,678,901"], ["Lady Frost", "298,112,450"], ["Hunter", "255,034,118"]]), b = await picture([["Hunter", "255,034,118"], ["Mehmet07", "176,900,321"]]);
  await page.setInputFiles(`#sh${k}F`, [a, b]);
  await page.waitForSelector(`#sh${k}Box`, { timeout: 60000 });
  assert.deepEqual((await rows(page)).filter(r => r[0]), [[true, "IceKing", "346"], [true, "Lady Frost", "298"], [true, "Hunter", "255"], [true, "Mehmet07", "177"]]);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll");
  assert.equal(await list(page, key), undefined, "nothing is added before the leader says so");
  await page.selectOption(`[data-shleg="${k}"]`, "0");
  await page.fill(`[data-shn="${k}0"]`, "Ice King"); await page.uncheck(`[data-shon="${k}2"]`);
  await page.click(`[data-shrow="${k}"]`); const last = (await rows(page)).length - 1;
  await page.fill(`[data-shn="${k}${last}"]`, "Extra"); await page.fill(`[data-shp="${k}${last}"]`, "90");
  await page.click(`[data-shadd="${k}"]`);
  assert.deepEqual((await list(page, key)).map(x => [x.n, x.p, x.l]), [["Ice King", 346, 0], ["Lady Frost", 298, 0], ["Mehmet07", 177, 0], ["Extra", 90, 0]]);
  assert.ok((await list(page, "mem")).some(m => m.n === "Lady Frost"), "also in the alliance list");
  assert.equal(await page.locator(`#sh${k}Box`).count(), 0);
  assert.match(await page.textContent(k === "f" ? "#fjMsg2" : "#cjMsg2"), /4 added/);
  assert.deepEqual(sent, []); assert.deepEqual(errors, []);
});

test("someone already signed up keeps availability and leader mark, and gets the new power", async () => {
  const { page } = await openPage("#foundry", { store: { "wosguia.rosters": JSON.stringify({ cur: 0, list: [{ name: "A", mode: "atk", leaders: "", march: 2, mem: [{ n: "Hunter", h: ["Jessie"] }], fs: [{ n: "Hunter", l: 1, p: 200, a: 1, c: 1 }] }] }) } });
  await page.setInputFiles("#shfF", [await picture([["Hunter", "255,034,118"]])]);
  await page.waitForSelector("#shfBox", { timeout: 60000 });
  assert.match(await page.textContent("#shfBox"), /Already signed up/);
  await page.click('[data-shadd="f"]');
  assert.deepEqual(await list(page, "fs"), [{ n: "Hunter", l: 1, p: 255, a: 1, c: 1 }]);
  assert.deepEqual(await list(page, "mem"), [{ n: "Hunter", h: ["Jessie"] }]);
});

test("a broken picture, an empty one and a missing reader each give a clear message", async () => {
  const { page, errors } = await openPage("#foundry", { lang: "tr" });
  const msg = async re => { await page.waitForFunction(s => new RegExp(s).test(document.querySelector("#shfMsg").textContent), re.source, { timeout: 60000 }); };
  await page.setInputFiles("#shfF", [{ name: "x.png", mimeType: "image/png", buffer: Buffer.from("no") }]); await msg(/İsim bulunamadı.*1 görüntü açılamadı/);
  await page.setInputFiles("#shfF", [await picture([], " ")]); await msg(/İsim bulunamadı/);
  const p2 = (await openPage("#canyon")).page; await p2.route("**/vendor/ocr/tesseract.min.js", r => r.abort());
  await p2.setInputFiles("#shcF", [await picture([["Hunter", "255,034,118"]])]);
  await p2.waitForFunction(() => /couldn't load/.test(document.querySelector("#shcMsg").textContent));
  assert.equal(await p2.locator("#shcF").isEnabled(), true);
  assert.deepEqual(errors, []);
});

test("the reader is not downloaded until a picture is chosen", async () => {
  const { page } = await openPage("#foundry"), got = await page.evaluate(() => performance.getEntriesByType("resource").map(r => r.name).filter(n => /shots\.js|vendor\/ocr/.test(n)));
  assert.deepEqual(got, []);
});

test("member-list OCR power formats, including missing separators and M/K suffixes, become millions", () => {
  assert.equal(S.power("123,456,789"), 123.456789);
  assert.equal(S.power("123.456.789"), 123.456789);
  assert.equal(S.power("123 456 789"), 123.456789);
  assert.equal(S.power("123456789"), 123.456789);
  assert.equal(S.power("1,130,444,201"), 1130.444201);
  assert.equal(S.power("1130 444 201"), 1130.444201);
  assert.equal(S.power("45.3M"), 45.3);
  assert.equal(S.power("45.3m"), 45.3);
  assert.equal(S.power("45.3 М"), 45.3);
  assert.equal(S.power("687M"), 687);
  assert.equal(S.power("850K"), 0.85);
  assert.equal(S.power("1.2B"), 1200);
  assert.equal(S.power("2B"), 2000);
  assert.equal(S.power("lord746980858"), null);
  assert.equal(S.power("T9274"), null);
  assert.equal(S.power("2,001"), 2001);
  assert.equal(S.power("Snow Fox 2"), null);
});

test("OCR crumbs and leftover power digits are dropped, real names stay", () => {
  for (const t of ["12412003", "156 700 441", "2,001", "45.3m", "850K"]) assert.equal(S.name(t), "", t);
  assert.deepEqual(S.parse([word("fa", 80, 40, 110, 60), word("Po", 80, 80, 110, 100), word("Bluestreak", 80, 120, 200, 140), word("50.5M", 80, 144, 150, 158)]).map(x => x.n), ["Bluestreak"]);
  assert.equal(S.name("T9274 2,001"), "T9274");
  for (const [t, n] of [["lord746980858", "lord746980858"], ["Lord_123456789", "Lord_123456789"], ["Bluestreak", "Bluestreak"], ["T9274", "T9274"], ["[ICE]Lady Frost", "Lady Frost"], ["Иван", "Иван"], ["xX_Hunter_Xx", "xX_Hunter_Xx"], ["LAO", "LAO"], ["Ana", "Ana"], ["Li", "Li"], ["李明", "李明"]]) assert.equal(S.name(t), n);
  assert.equal(S.power("Lord_123456789"), null);
  assert.deepEqual(S.parse([word("Li", 100, 100, 130, 120), word("50.5M", 100, 125, 160, 143)]).map(x => [x.n, x.p, x.on]), [["Li", 50.5, true]]);
  assert.deepEqual(S.parse([word("Lord_123456789", 100, 100, 220, 120), word("50.5M", 100, 125, 160, 143)]).map(x => [x.n, x.p]), [["Lord_123456789", 50.5]]);
  assert.deepEqual(S.joinNum([word("192,444", 100, 100, 170, 118), word("300,111", 100, 140, 170, 158), word("244", 176, 100, 205, 118)]).map(w => w.text), ["192,444,244", "300,111"]);
  assert.deepEqual(S.parse([word("Ana", 100, 100, 160, 120), word("50.5M", 100, 130, 160, 148), word("Omar", 500, 90, 570, 110), word("40.2M", 500, 115, 560, 133)]).map(x => [x.n, x.p]), [["Omar", 40.2], ["Ana", 50.5]]);
  const plain = a => a.map(x => [x.n, x.p, x.on]);
  assert.deepEqual(plain(S.parse([word("Bluestreak", 80, 40, 200, 60), word("156700441", 220, 40, 310, 60), word("lord746980858", 80, 90, 230, 110), word("88 145 220", 220, 90, 320, 110), word("fa", 80, 140, 110, 160), word("Po", 80, 180, 110, 200), word("T9274 2,001", 80, 220, 200, 240), word("LAO", 80, 260, 120, 280)])),
    [["Bluestreak", 156.700441, true], ["lord746980858", 88.14522, true], ["T9274", 0, false], ["LAO", 0, false]]);
  assert.deepEqual(S.joinNum([word("88", 100, 100, 120, 118), word("145", 124, 100, 150, 118), word("220", 154, 100, 180, 118)]).map(w => w.text), ["88,145,220"]);
  assert.deepEqual(S.parse([word("IceKing", 80, 40, 160, 60), word("345.6m", 80, 64, 150, 78), word("Blizzard", 80, 100, 170, 120), word("1.13B", 80, 124, 140, 138), word("Hunter", 80, 160, 150, 180), word("850K", 80, 184, 130, 198)]).map(x => [x.n, x.p]),
    [["IceKing", 345.6], ["Blizzard", 1130], ["Hunter", 0.85]]);
});

const combatantWords = () => {
  const row = (n, p, y, fc) => [word(n, 80, y, 80 + Math.max(60, n.length * 9), y + 20), word(p, 80, y + 24, 132, y + 40), ...(fc ? [word(String(fc), 250, y + 10, 262, y + 28)] : [])];
  return [
    word("Legion", 140, 20, 210, 40), word("1", 214, 20, 226, 40), word("Combatants", 230, 20, 340, 40),
    word("Join", 40, 50, 80, 68), word("27/30", 84, 50, 130, 68), word("Substitute", 180, 50, 270, 68), word("0/10", 274, 50, 310, 68),
    word("Troop", 40, 80, 90, 98), word("Power", 94, 80, 140, 98), word("75,606", 300, 80, 360, 98),
    ...row("lord746980858", "2,001", 120, 4), word("X", 68, 144, 78, 160),
    ...row("Bluestreak", "1,931", 180, 3),
    ...row("Odyssey", "1,551", 240, 3),
    ...row("BaronAron", "882", 300, 2),
    ...row("GABBY", "3,398", 360, 5),
    word("R3", 40, 420, 70, 438), word("Team", 74, 420, 120, 438), word("20/76", 124, 420, 170, 438),
    ...row("LUFFY", "2,580", 460, 5),
    ...row("HëartLëss", "2,316", 520, 5),
    ...row("ChristmasTrouble", "6,806", 580, 5),
    ...row("MrMilkMan325", "6,313", 640, 5),
    ...row("Mingloi", "3,388", 700),
    word("R2", 40, 760, 70, 778), word("Casual", 74, 760, 130, 778), word("0/6", 134, 760, 160, 778),
    word("R1", 40, 790, 70, 808), word("Probation", 74, 790, 160, 808), word("0/3", 164, 790, 190, 808),
    word("Q/", 40, 830, 60, 848), word("Participants", 64, 830, 170, 848), word("only", 174, 830, 210, 848),
  ];
};

test("Legion Combatants Troop Power scores fill each player and ignore the header total, ratios and FC badges", () => {
  for (const [t, p] of [["882", 882], ["1,551", 1551], ["1,931", 1931], ["2,001", 2001], ["2,316", 2316], ["2,580", 2580], ["3,388", 3388], ["3,398", 3398], ["6,313", 6313], ["6,806", 6806], ["2.001", 2001], ["2 001", 2001], ["2001", 2001], ["12,345", 12345], ["12345", 12345], ["⚔ 2,001", 2001], ["X 2,001", 2001], ["/ 1,551", 1551], ["Q 882", 882], ["Q/ 1,931", 1931]]) assert.equal(S.power(t), p, t);
  for (const t of ["75,606", "27/30", "0/10", "20/76", "0/6", "0/3", "4", "5", "FC 4", "FC5", "lord746980858", "MrMilkMan325"]) {
    if (t === "75,606") assert.equal(S.power(t), 75606, t); // parsed as a score, but never assigned to a player below
    else assert.equal(S.power(t), null, t);
  }
  assert.equal(S.power("124,120,030"), 124.12003);
  assert.equal(S.power("12412003"), 12.412003);
  assert.equal(S.power("88 145 220"), 88.14522);
  assert.equal(S.power("45.3M"), 45.3);
  assert.equal(S.power("850K"), 0.85);
  assert.equal(S.power("1.2B"), 1200);
  const got = S.parse(combatantWords());
  assert.deepEqual(got.map(x => [x.n, x.p, x.on]), [
    ["lord746980858", 2001, true], ["Bluestreak", 1931, true], ["Odyssey", 1551, true], ["BaronAron", 882, true], ["GABBY", 3398, true],
    ["LUFFY", 2580, true], ["HëartLëss", 2316, true], ["ChristmasTrouble", 6806, true], ["MrMilkMan325", 6313, true], ["Mingloi", 3388, true],
  ]);
  assert.ok(got.every(x => x.p !== 75606 && x.p !== 4 && x.p !== 5 && x.p !== 27 && x.p !== 30));
  assert.equal(Math.round(got[0].p), 2001, "Combatants scores stay whole numbers in the review field");
  const L = S.layout([combatantWords()]);
  assert.ok(L, "Combatants name-over-power layout");
  assert.deepEqual(S.placed(combatantWords(), L).filter(x => x.n).map(x => [x.n, x.p]), got.map(x => [x.n, x.p]));
  assert.deepEqual(S.parse([word("Bluestreak", 80, 40, 200, 60), word("156700441", 220, 40, 310, 60), word("T9274 2,001", 80, 100, 200, 120)]).map(x => [x.n, x.p]), [["Bluestreak", 156.700441], ["T9274", 0]]);
  assert.deepEqual(S.parse([word("Snow", 80, 100, 130, 120), word("Fox", 134, 100, 170, 120), word("2", 174, 100, 186, 120), word("50.5M", 80, 125, 140, 143)]).map(x => [x.n, x.p]), [["Snow Fox 2", 50.5]]);
  assert.deepEqual(S.parse([word("Alice", 80, 100, 140, 120), word("2,001", 80, 124, 130, 140), word("Brenda", 80, 180, 150, 200), word("2,001", 80, 204, 130, 220)]).map(x => [x.n, x.p]), [["Alice", 2001], ["Brenda", 2001]]);
  for (const total of ["175606", "175,606", "1,175,606"]) {
    const words = combatantWords().map(w => w.text === "75,606" ? { ...w, text: total } : w);
    assert.deepEqual(S.parse(words).map(x => [x.n, x.p]), got.map(x => [x.n, x.p]), total);
    assert.ok(S.layout([words]), total);
  }
});

test("Combatants chrome and Participants only stay out of the player list, including OCR icon crumbs", () => {
  for (const t of ["Participants only", "Q/ Participants only", "V/ Participants only", "✓ Participants only", "[] Participants only", "Solo participantes", "Q/ Solo participantes", "Sadece katılımcılar", "V/ Sadece katılımcılar", "Legion 1 Combatants", "Troop Power", "Substitute", "R3 Team 20/76", "R2 Casual", "R2 Casual 0/6", "R1 Probation", "R1 Probation 0/3"]) {
    assert.equal(S.name(t), "", t); assert.equal(S.tidy(t), "", t);
  }
  assert.equal(S.name("Team Ana"), "Team Ana");
  assert.equal(S.tidy("S Omar"), "S Omar");
  const names = S.parse(combatantWords()).map(x => x.n);
  for (const junk of ["Participants only", "Q/ Participants only", "Legion 1 Combatants", "Troop Power", "R3 Team 20/76", "R2 Casual", "R1 Probation", "Substitute"]) assert.equal(names.includes(junk), false, junk);
  assert.deepEqual(S.parse([...combatantWords().filter(w => w.text !== "Q/"), word("V/", 40, 830, 60, 848)]).map(x => x.n).includes("V/ Participants only"), false);
});

test("Combatants sword-icon digits, avatar crumbs and 1-digit powers stay off the player list", () => {
  assert.equal(S.power("41931"), 41931);
  assert.equal(S.power("1"), null);
  assert.equal(S.power("88"), null);
  const sword = [
    word("Bluestreak", 340, 100, 500, 130), word("41931", 337, 140, 500, 175),
    word("BaronAron", 340, 200, 520, 230), word("1", 337, 240, 386, 290), word("882", 410, 250, 483, 280),
    word("GABBY", 340, 320, 460, 350), word("43,398", 338, 360, 523, 400),
    word("Bones", 340, 440, 460, 470), word("712831", 337, 480, 508, 520),
    word("HëartLëss", 340, 560, 560, 590), word("542316", 340, 600, 520, 640),
  ];
  assert.deepEqual(S.parse(sword).map(x => [x.n, x.p]), [["Bluestreak", 1931], ["BaronAron", 882], ["GABBY", 3398], ["Bones", 2831], ["HëartLëss", 2316]]);
  assert.deepEqual(S.joinNum([word("1", 337, 240, 386, 290), word("882", 410, 250, 483, 280)]).map(w => w.text), ["1", "882"]);
  const crumbs = [
    word("CAKIR X", 340, 100, 520, 130), word("ol", 305, 150, 318, 166), word("2,781", 404, 148, 506, 176),
    word("BadWolf", 340, 220, 500, 250), word("vy", 193, 270, 279, 300), word("4,091", 403, 268, 515, 300),
    word("JINU", 338, 340, 444, 370), word("TY", 129, 390, 317, 430), word("2,316", 404, 388, 508, 416),
    word("OlafBahzerker", 340, 460, 620, 490), word("ow", 250, 510, 320, 545), word("42,472", 337, 505, 518, 545),
  ];
  const got = S.parse(crumbs);
  assert.deepEqual(got.filter(x => x.p).map(x => [x.n, x.p]), [["CAKIR X", 2781], ["BadWolf", 4091], ["JINU", 2316], ["OlafBahzerker", 2472]]);
  assert.equal(got.some(x => /^(ol|vy|TY|ow|yc)$/.test(x.n)), false);
  assert.equal(S.parse([word("Bones", 340, 100, 460, 130), word("1", 340, 140, 370, 170)]).every(x => x.p !== 1), true);
});

test("shots.js is loaded with a cache-busting version query", async () => {
  const html = await (await fetch(site.base)).text();
  assert.match(html, /s\.src\s*=\s*"shots\.js\?v=4"/);
  const { page } = await openPage("#foundry");
  const pending = page.waitForRequest(r => /shots\.js/.test(r.url()), { timeout: 15000 });
  await page.setInputFiles("#shfF", [await picture([["Hunter", "255,034,118"]])]);
  assert.match((await pending).url(), /\/shots\.js\?v=[^/?#]+$/);
});

test("on a phone the search button stays off the Check the names power fields", async () => {
  const { page, errors } = await openPage("#foundry");
  await page.setInputFiles("#shfF", [await picture([["Bluestreak", "156,700,441"], ["lord746980858", "88,145,220"], ["IceKing", "345,612,900"], ["Hunter", "84,699,894"]])]);
  await page.waitForSelector("#shfBox", { timeout: 60000 });
  await page.evaluate(() => scrollTo(0, 1500)); await page.waitForTimeout(150);
  assert.equal(await page.locator("#qFab").isVisible(), false);
  const hit = await page.evaluate(() => {
    const fab = document.getElementById("qFab").getBoundingClientRect();
    return [...document.querySelectorAll("#shfBox input")].some(el => { const r = el.getBoundingClientRect(); return !(r.right < fab.left || r.left > fab.right || r.bottom < fab.top || r.top > fab.bottom); });
  });
  assert.equal(hit, false, "search button covers a review input");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll");
  await page.evaluate(() => { location.hash = "#hoy"; }); await page.waitForTimeout(200);
  await page.evaluate(() => scrollTo(0, 1500)); await page.waitForTimeout(150);
  assert.equal(await page.locator("#qFab").isVisible(), true, "search button returns on another tool");
  await page.evaluate(() => { location.hash = "#foundry"; }); await page.waitForTimeout(200);
  await page.click('[data-shno="f"]');
  await page.evaluate(() => scrollTo(0, 1500)); await page.waitForTimeout(150);
  assert.equal(await page.locator("#qFab").isVisible(), true);
  assert.deepEqual(errors, []);
});
