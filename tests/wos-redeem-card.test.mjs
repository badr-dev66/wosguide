// The WOS Redeem card on the Codes page: a plain link to somebody else's service, with its warnings, in every language.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium, startSite } from "./helpers.mjs";

let browser, site;
before(async () => { site = await startSite(); browser = await chromium.launch() });
after(async () => { await browser?.close(); site?.server.close() });

const WANT = {
  en: ["https://wosredeem.com/", /not ours and not official/, /no sign that the game approves it/, /Never give it your game password/],
  es: ["https://wosredeem.com/es/", /No es nuestro ni oficial/, /señales de que el juego lo apruebe/, /Nunca le des la contraseña/],
  tr: ["https://wosredeem.com/tr/", /resmî değildir/, /onayladığına dair bir işaret bulamadık/, /şifreni asla verme/],
};
for (const lang of Object.keys(WANT)) test(`links to WOS Redeem with its warnings and sends nothing (${lang})`, async () => {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 });
  const outside = [], errors = [];
  await ctx.route(u => !u.href.startsWith(site.base), r => { outside.push(r.request().url()); return r.abort() });
  await ctx.addInitScript(l => { localStorage.setItem("wosguia.snow", "0"); localStorage.setItem("wosguia.v1", JSON.stringify({ estado: "1532", open: "2024-07-30", openSrc: "me", perfil: "f2p", stars: {}, lang: l })) }, lang);
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(site.base + "#codigos");
  await page.waitForTimeout(250);
  const [home, ...texts] = WANT[lang], box = page.locator("#wrBox");
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}-${lang}.png` });
  const words = await box.innerText();
  for (const t of texts) assert.match(words, t);
  const links = await box.locator("a").evaluateAll(as => as.map(a => [a.href, a.target, a.rel]));
  assert.deepEqual(links, [[home + "quick-claim", "_blank", "nofollow noopener noreferrer"], [home, "_blank", "nofollow noopener noreferrer"]]);
  assert.equal(await box.locator("input,textarea,form,iframe").count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll");
  assert.deepEqual(outside.filter(u => /wosredeem|centurygame/.test(u)), []);
  assert.deepEqual(errors, []);
  await ctx.close();
});
