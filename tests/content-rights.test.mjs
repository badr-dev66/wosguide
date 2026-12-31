import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("rights register distinguishes upstream, external sources and game rights", () => {
  const sources = read("SOURCES.md");
  for (const required of [
    "7358aa3", "6f781f6", "Jeronimo, Natalia and Molly", "levels 1–9",
    "wosheroes.com", "whiteoutsurvival.app", "whiteoutsurvival.wiki",
    "home-tall.webp", "home-wide.webp", "og.jpg", "vendor/ocr/",
    "https://legal.centurygames.com/termsofservice_wos_EN.html"
  ]) assert.ok(sources.includes(required), required);
  assert.match(sources, /not\*\* a declaration that all\s+commercial use is cleared/);
  const license = read("LICENSE");
  assert.match(license, /No rights in the game or third-party material/);
  assert.match(license, /does not relicense separate sources/);
  assert.match(license, /MIT License\s+Copyright \(c\) 2026 Christopher Pezza/);
  assert.match(license, /The above copyright notice and this permission notice shall be included in all\s+copies or substantial portions of the Software\./);
});

test("in-section source notes and non-official map wording are localized", () => {
  const html = read("index.html");
  assert.match(html, /separate source; reuse license not verified/);
  assert.match(html, /licencia de reutilización no verificada/);
  assert.match(html, /yeniden kullanım lisansı doğrulanmadı/);
  assert.match(html, /Sources &amp; rights","Fuentes y derechos","Kaynaklar ve haklar/);
  assert.equal((html.match(/blob\/main\/SOURCES\.md/g) || []).length, 2);
  assert.ok(!html.includes("Same layout as the in-game Foundry map"));
  assert.match(html, /Schematic planning diagram, not an official game map/);
  assert.match(html, /Esquema de planificación, no es un mapa oficial del juego/);
  assert.match(html, /Şematik planlama çizimi, resmi oyun haritası değildir/);
});
