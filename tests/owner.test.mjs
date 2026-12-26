// The owner's name and rights notice stay on every page, and the data's MIT notice stays in LICENSE.
// Run: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("every page names Badr as the owner", () => {
  for (const f of ["index.html", "codes/index.html", "r4-handoff.html", "svs-calculator/index.html", "upgrade-costs/index.html"]) {
    const s = read(f);
    assert.match(s, /<meta name="author" content="Badr">/, f);
    assert.match(s, /© 2026 Badr, all rights reserved/, f);
  }
  const s = read("index.html");
  assert.match(s, /foot2:"Hecho por Badr\. © 2026 Badr, todos los derechos reservados\./);
  assert.match(s, /foot2:"Badr tarafından yapıldı\. © 2026 Badr, tüm hakları saklıdır\./);
});

test("LICENSE keeps the owner's rights and the data's MIT notice", () => {
  const s = read("LICENSE");
  assert.match(s, /^Copyright \(c\) 2026 Badr/);
  assert.match(s, /All rights reserved/);
  assert.match(s, /Copyright \(c\) 2026 Christopher Pezza/);
  assert.match(s, /Permission is hereby granted, free of charge/);
});
