// War Academy "path to T11" planner: data checks and browser tests.
// Run: node --test tests/*.test.mjs   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
export function waData() {
  const m = /<script type="application\/json" id="waData">([\s\S]*?)<\/script>/.exec(HTML);
  assert.ok(m, "waData block is in index.html");
  return JSON.parse(m[1]);
}

test("table is well formed", () => {
  const W = waData();
  assert.ok(W.src && W.src.length > 5, "has a source");
  assert.match(W.checked, /^\d{4}-\d\d-\d\d$/);
  assert.deepEqual(Object.keys(W.troops).sort(), ["inf", "lan", "tir"]);
  for (const [t, tr] of Object.entries(W.troops)) {
    const ok = ([id, lv], where) => {
      assert.ok(tr.nodes[id], `${t}: ${where} names ${id}`);
      assert.ok(Number.isInteger(lv) && lv >= 1 && lv <= tr.nodes[id].lv.length, `${t}: ${where} level ${lv} of ${id}`);
    };
    assert.ok(tr.goal.length > 0, `${t}: has a goal`);
    tr.goal.forEach(g => ok(g, "goal"));
    for (const [id, n] of Object.entries(tr.nodes)) {
      assert.equal(n.n.length, 3, `${t}.${id}: 3 names`);
      n.n.forEach(s => assert.ok(typeof s === "string" && s));
      n.lv.forEach((r, k) => {
        for (const f of ["fcs", "steel", "days", "fc"]) assert.ok(Number.isFinite(r[f]) && r[f] >= 0, `${t}.${id}[${k}].${f}`);
        r.req.forEach(q => ok(q, `${id}[${k}].req`));
      });
    }
    // no loops: walking requirements from the goal never revisits a (node, level) on one path
    const walk = (id, lv, path) => {
      const key = id + ":" + lv;
      assert.ok(!path.has(key), `${t}: loop at ${key}`);
      const p = new Set(path).add(key);
      const n = tr.nodes[id];
      for (let k = 0; k < lv; k++) n.lv[k].req.forEach(([q, ql]) => { if (q !== id) walk(q, ql, p); });
    };
    tr.goal.forEach(([id, lv]) => walk(id, lv, new Set()));
  }
});
