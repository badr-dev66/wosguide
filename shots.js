// "Add from screenshots" for Foundry and Canyon sign-ups: reads names and power from pictures of the in-game member list.
// Loaded only when someone picks a picture. Everything runs in the browser: pictures are never uploaded.
(function (root) {
  const fold = t => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/\s+/g, " ").trim();
  // Words of the game's own screens (English, Spanish, Turkish). A piece of text made only of these is not a player.
  const UI = new Set(("power troop troops total poder de tropas asker gucu guc toplam combatant combatants substitute substitutes combatientes combatiente suplente suplentes savasci savascilar yedek yedekler " +
    "legion legions legión lejyon foundry canyon clash battle batalla savasi member members miembro miembros uye uyeler participant participants list lista liste register registered registration sign up join joined registrar inscribir inscrito kayit kayitli " +
    "online offline ago hour hours minute minutes min mins day days hace horas hora minutos minuto dia dias conectado desconectado once saat dakika gun cevrimici cevrimdisi confirm cancel confirmar cancelar onayla iptal select selected all seleccionar elegir sec tumu " +
    "rank ranking rango chief furnace horno firin level lv lvl nivel nv seviye sv alliance alianza ittifak name nombre isim remove add quitar ekle kaldir manage status state estado eyalet slot slots time utc fc r1 r2 r3 r4 r5 vs voted voto oy leader lider admins admin team equipo takim casual probation commander comandante komutan only the of and to in for back close ok info rules reward rewards search sort by h m s d participantes participante katilimci katilimcilar").split(" ").map(fold));
  const PHRASE = new Set(["participants only", "solo participantes", "solo participante", "sadece katilimcilar", "sadece katilimci", "troop power", "poder de tropas", "asker gucu", "legion 1 combatants", "legion 2 combatants"].map(fold));
  const num = s => +s.replace(/[.,\s]/g, "");
  // OCR often reads М/К as Cyrillic lookalikes, and drops or swaps thousand separators.
  const norm = t => String(t).replace(/[\u00a0\u202f\u2009]/g, " ").replace(/(\d)\s*[Мм]/g, "$1M").replace(/(\d)\s*[Кк]/g, "$1K").replace(/(\d)\s*[Вв]/g, "$1B");
  const grouped = "\\d{1,4}(?:[.,\\s]\\s?\\d{3}){2,3}";
  const suffixed = "\\d{1,4}(?:[.,]\\d{1,2})?\\s?[MKBmkb]";
  const plain = "\\d{6,13}";
  const troopGrouped = "\\d{1,2}(?:[.,\\s]\\s?\\d{3})";
  const troopPlain = "\\d{3,5}";
  // Power in millions from "123,456,789", "123.456.789", "123 456 789", "123456789", "45.3M", "850K" or "1.2B".
  // Unseparated digits count only when they are not glued to a name ("lord746980858").
  function fullPower(t) {
    t = norm(t);
    let m = new RegExp("(?:^|[^\\d.,])(" + grouped + ")(?![\\d.,]*\\d)").exec(" " + t);
    if (m) return num(m[1]) / 1e6;
    m = new RegExp("(?:^|[^\\d.,\\w])(" + suffixed + ")(?![\\w])", "i").exec(" " + t);
    if (m) { const u = m[1].slice(-1).toUpperCase(), n = +m[1].slice(0, -1).trim().replace(",", "."); return n * (u === "B" ? 1000 : u === "K" ? 0.001 : 1); }
    m = new RegExp("(?:^|[^\\d\\p{L}_])(" + plain + ")(?![\\d\\p{L}_])", "u").exec(" " + t);
    return m ? +m[1] / 1e6 : null;
  }
  // Legion Combatants Troop Power is a 3–5 digit score (882, 1,551, 12,345), stored as the raw number so the review field is not rounded to 0.
  // The yellow sword icon is often read as a leading 4/1/5/7 glued to the digits ("41931", "542316").
  function stripSword(t, iconish) {
    t = norm(t).trim();
    if (/^\p{L}(?=[\d.,\s]*[.,]\d{3}|\d{5,})/u.test(t)) t = t.slice(1); // sword icon read as a leading letter
    if (/\p{L}/u.test(t)) return t;
    let raw = t.replace(/^[^\d]+/, "");
    if (!iconish) return raw;
    const settled = s => /^\d{3,4}$/.test(s) || /^[1-9][.,]\d{3}$/.test(s);
    for (let i = 0; i < 3 && !settled(raw); i++) {
      let m = /^[1457]\s+(\d{3})$/.exec(raw); if (m) { raw = m[1]; continue; }
      m = /^[1457]([1-9](?:[.,\s]\d{3}))$/.exec(raw); if (m) { raw = m[1]; continue; }
      m = /^[1457](\d{3,4})$/.exec(raw); if (m) { raw = m[1]; continue; }
      m = /^[1457](\d{1,2}(?:[.,\s]\d{3}))$/.exec(raw); if (m) { raw = m[1]; continue; }
      m = /^[1457]{2}(\d{3,4})$/.exec(raw); if (m && raw.replace(/\D/g, "").length >= 6) { raw = m[1]; continue; }
      break;
    }
    return raw;
  }
  function troopPower(t, iconish) {
    t = stripSword(t, iconish); if (/\d\s*\/\s*\d/.test(t)) return null;
    const m = new RegExp("(?:^|[^\\d.,\\p{L}_/])(" + troopGrouped + "|" + troopPlain + ")(?![\\d.,\\p{L}_/])", "u").exec(" " + t);
    if (!m) return null; const n = num(m[1]); return n >= 100 && n <= 99999 ? n : null;
  }
  function power(t) { const f = fullPower(t); return f !== null ? f : troopPower(t); }
  const noPower = t => norm(t).replace(new RegExp(grouped, "g"), " ").replace(new RegExp("(^|[^\\p{L}\\p{N}_])" + suffixed + "(?![\\w])", "giu"), "$1 ").replace(new RegExp("(^|[^\\d\\p{L}_])" + plain + "(?![\\d\\p{L}_])", "gu"), "$1 ").replace(new RegExp("(^|[^\\d.,\\p{L}_/])(?:" + troopGrouped + "|" + troopPlain + ")(?![\\d.,\\p{L}_/])", "gu"), "$1 ");
  const scrap = x => /^\d{1,4}(?:[.,\s]\d{3})+$/.test(x) || /^\d{3,13}$/.test(x) || power(x) !== null;
  const uiTok = x => { const f = fold(x), g = f.replace(/[^\p{L}\p{N}]/gu, ""); return !g || UI.has(g) || /^\d+\/\d+$/.test(x) || /^\d+\/\d+$/.test(f) || /^(?:lv|fc|nv|sv|r)?\d{1,2}$/.test(g); };
  // Game chrome, including a 1–3 character OCR stand-in for a checkbox or sword icon ("Q/ Participants only").
  function uiText(t) {
    let w = fold(String(t)).replace(/[✓✔☑√«»]+/g, " ").split(/\s+/).filter(Boolean);
    const core = a => { const s = a.map(x => fold(x).replace(/[^\p{L}\p{N}]/gu, "")).filter(Boolean).join(" "); return a.length > 0 && (PHRASE.has(s) || a.every(uiTok)); };
    const crumb = x => { const g = fold(x).replace(/[^\p{L}\p{N}]/gu, ""); return String(x).length <= 3 && !/^\p{L}{3}$/u.test(g) && (g.length <= 2 || /[^\p{L}\p{N}\s]/u.test(x)); };
    while (w.length > 1 && crumb(w[0]) && core(w.slice(1))) w.shift();
    while (w.length > 1 && crumb(w[w.length - 1]) && core(w.slice(0, -1))) w.pop();
    return core(w);
  }
  function name(t) {
    if (uiText(t)) return "";
    t = noPower(t).replace(/[|\\_~=«»<>{}©®“”"•·*^]+/g, m => /^_+$/.test(m) ? m : " ").replace(/[\[(][^\])\s]{2,4}[\])]\s*/g, " ").replace(/#\d+/g, " ").replace(/\s+/g, " ").trim();
    t = t.replace(/^\d{1,3}(?:[.)]\s+|\s+(?=\S{3}))/, "").replace(/^[^\p{L}\p{N}_]+|[^\p{L}\p{N}_!?.)-]+$/gu, "").replace(/^\S\s+(?=\S{3})/u, "").trim();
    // drop screen words at both ends ("Lv. 30", "R4", "Power:")
    let w = t.split(" ").filter(Boolean).filter(x => !scrap(x));
    const ui = x => { const f = fold(x).replace(/[^\p{L}\p{N}]/gu, ""); return !f || UI.has(f) || /^\d+\/\d+$/.test(x) || /^(?:lv|fc|nv|sv|r)?\d{1,2}$/.test(f); };
    if (!w.length || w.every(x => ui(x) || /^\d+$/.test(x)) || uiText(w.join(" "))) return "";
    const lv = w.findIndex((x, i) => i && /^(?:lv|lvl|nv|nivel|sv|seviye)[.:]?\d*$/i.test(x)); if (lv > 0) w = w.slice(0, lv);
    while (w.length > 1 && /^(?:power|poder|guc|r[1-5]|online|offline)$/.test(fold(w[w.length - 1]).replace(/[^\p{L}\p{N}]/gu, ""))) w.pop();
    while (w.length > 1 && /^(?:power|poder|guc|r[1-5])$/.test(fold(w[0]).replace(/[^\p{L}\p{N}]/gu, ""))) w.shift();
    t = w.join(" ").slice(0, 30).trim();
    return uiText(t) || (t.match(/[\p{L}\p{N}]/gu) || []).length < 2 ? "" : t;
  }
  // Two-letter OCR crumbs ("fa", "Po") are not players unless a power number was read with them.
  const crumb = n => (n.match(/\p{L}/gu) || []).length < 3 && !/\d/.test(n);
  // Avatars and buttons are "read" as very tall letters: keep only words about as tall as the usual text.
  function clean(words) {
    const w = words.filter(x => x.text.trim() && x.conf >= 25 && x.y1 > x.y0), hs = w.filter(x => x.text.length > 2 && x.conf >= 60).map(x => x.y1 - x.y0).sort((a, b) => a - b);
    const mid = hs[Math.floor(hs.length / 2)]; return mid ? w.filter(x => x.y1 - x.y0 < mid * 2) : w;
  }
  // "192,444" "244" or "88" "145" "220" or "12412" "003" read as separate words → one power number.
  function joinNum(words) {
    const out = [], digits = s => s.replace(/\D/g, ""), numeric = s => /^[\d.,\s]+$/.test(s) && /\d/.test(s);
    for (const w of words.slice().sort((a, b) => a.x0 - b.x0)) {
      const h = w.y1 - w.y0;
      const prev = numeric(w.text) ? out.filter(o => numeric(o.text) && Math.abs(o.y1 - w.y1) < h * .5 && w.x0 - o.x1 > -h * .3 && w.x0 - o.x1 < h * 1.2).sort((a, b) => b.x1 - a.x1)[0] : null;
      const near = !!prev;
      const da = near ? digits(prev.text) : "", db = near ? digits(w.text) : "", merged = da + db;
      const iconJoin = near && da.length === 1 && ((prev.y1 - prev.y0) > h * 1.25 || w.x0 - prev.x1 > h * .35);
      // Keep joining thousands groups even while the running number is still short ("88" + "145").
      if (near && !iconJoin && merged.length <= 13 && (db.length === 3 || (da.length >= 4 && db.length >= 2 && db.length <= 3) || /[.,]/.test(prev.text + w.text) && merged.length >= 6)) {
        const groupedJoin = /[.,\s]/.test(prev.text) || /[.,]/.test(w.text) || db.length === 3;
        Object.assign(prev, { text: groupedJoin ? prev.text.replace(/[.,\s]$/, "") + "," + w.text.replace(/^[.,\s]/, "") : merged, x1: w.x1, y0: Math.min(prev.y0, w.y0), y1: Math.max(prev.y1, w.y1), conf: Math.min(prev.conf, w.conf) });
      } else out.push({ ...w });
    }
    return out;
  }
  // Two readings of one picture: b fills in what a missed, and wins where it is clearly surer.
  function merge(a, b) {
    const out = [...a], hit = (p, q) => { const w = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), h = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0); return w > 0 && h > 0 && w * h > .3 * Math.min((p.x1 - p.x0) * (p.y1 - p.y0), (q.x1 - q.x0) * (q.y1 - q.y0)); };
    for (const w of b) { const o = out.filter(x => hit(x, w)); if (!o.length) out.push(w); else if (w.conf > Math.max(...o.map(x => x.conf)) + 10 && Math.abs(w.text.length - o.reduce((n, x) => n + x.text.length, 0)) < 2) { out.splice(out.indexOf(o[0]), 1, w); for (const x of o.slice(1)) out.splice(out.indexOf(x), 1); } }
    return out;
  }
  // In a list the name always sits at the same place above its power. From the words of several pictures (same screen size)
  // find that place: {dx, dy, h} = name's left edge and middle compared with the power's, and the height of the digits.
  const mid = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const sortBar = t => /\b(?:troop|power|poder|tropas|asker|gucu|guc|total|toplam)\b/.test(fold(t));
  const onSortBar = (words, w) => words.some(o => Math.abs((o.y0 + o.y1) / 2 - (w.y0 + w.y1) / 2) < Math.max(w.y1 - w.y0, o.y1 - o.y0) * .7 && sortBar(o.text));
  const nameCol = words => { const xs = words.filter(w => /\p{L}{3}/u.test(w.text) && w.x0 < 700 && w.conf >= 50).map(w => Math.round(w.x0 / 10) * 10); if (!xs.length) return 0; const cnt = {}; let best = xs[0], n = 0; for (const x of xs) { cnt[x] = (cnt[x] || 0) + 1; if (cnt[x] > n) { n = cnt[x]; best = x; } } return best; };
  const iconish = (words, w) => { const col = nameCol(words); return col > 0 && w && w.x0 < col + 52; };
  // A Combatants header total can look like full power (175606, 1,175,606). Player rows decide the mode.
  const gluedFull = (words, w) => iconish(words, w) && /^\d{6,7}$/.test(String(w.text).replace(/\D/g, "")) && fullPower(w.text) !== null;
  const fullOn = words => { const full = words.filter(w => fullPower(w.text) !== null && !onSortBar(words, w) && !gluedFull(words, w)).length, troop = words.filter(w => troopPower(w.text, iconish(words, w)) !== null || troopPower(w.text, true) !== null).length; return full > 0 && troop <= full; };
  const powerOn = (words, t, w) => {
    const icon = w ? iconish(words, w) : false;
    if (!fullOn(words)) {
      let tr = troopPower(t, icon); if (tr !== null) return tr;
      const digits = norm(t).replace(/\D/g, "");
      if ((icon || /^[^\d]/.test(norm(t))) && digits.length >= 5 && digits.length <= 7 && /^[1457]/.test(digits)) {
        tr = troopPower(digits.slice(digits.length >= 6 ? 2 : 1), false) || troopPower(digits.slice(1), false);
        if (tr !== null) return tr;
      }
      if (/^\d{6,7}$/.test(digits) && fullPower(t) !== null) return null; // glued sword+score is not millions
    }
    const f = fullPower(t); return f !== null ? f : fullOn(words) ? null : troopPower(t, icon);
  };
  const powers = words => words.map(w => ({ ...w, p: powerOn(words, w.text, w), cy: (w.y0 + w.y1) / 2, h: w.y1 - w.y0 })).filter(w => w.p !== null && w.conf >= 10 && !/\p{L}{2}/u.test(w.text));
  const nameLeft = words => { const xs = words.filter(w => /\p{L}{3}/u.test(w.text) && w.conf >= 50).map(w => w.x0); return xs.length ? Math.min(...xs) : 0; };
  const listWords = words => { const col = nameLeft(words); return col ? words.filter(w => w.x1 >= col - 8 || powerOn(words, w.text, w) !== null) : words; };
  function layout(pages) {
    const c = [], hs = [];
    for (const words of pages) for (const p of powers(words)) { hs.push(p.h);
      for (const w of words) { const h = w.y1 - w.y0, dy = p.cy - (w.y0 + w.y1) / 2, dx = p.x0 - w.x0; if (w.conf >= 60 && w.text.length > 2 && !UI.has(fold(w.text)) && dy > p.h * .8 && dy < p.h * 3.5 && dx > -p.h && dx < p.h * 5 && h < p.h * 2.5) c.push({ dx, dy }); } }
    if (c.length < 3) return null;
    const h = mid(hs), near = q => c.filter(o => Math.abs(o.dx - q.dx) < h * .4 && Math.abs(o.dy - q.dy) < h * .5), best = c.map(near).sort((a, b) => b.length - a.length)[0];
    return best.length >= 3 && best.length >= hs.length * .4 ? { dx: mid(best.map(o => o.dx)), dy: mid(best.map(o => o.dy)), h } : null;
  }
  // The name written at that place. Unlike name(), a single letter or a screen word may be part of it ("S Omar", "Team Ana").
  function tidy(t) {
    if (uiText(t)) return "";
    t = noPower(t).replace(/^\W{0,2}[\[(][^\])\s]{2,4}[\])]\s*/, "").replace(/[|\\~=«»<>{}©®“”"•·*^°§¥€£$%+\-†‡]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\S?[)\]}]\s+/, "").replace(/^[^\p{L}\p{N}_]+|[^\p{L}\p{N}_!?.)]+$/gu, "").slice(0, 30).trim();
    t = t.split(" ").filter(x => x && !scrap(x)).join(" ").trim();
    return uiText(t) || (t.match(/[\p{L}\p{N}]/gu) || []).length < 2 ? "" : t;
  }
  // rows of one picture when the place is known: each power with the words of its name, then names whose power is cut off (p = 0)
  function placed(words, L) {
    const badge = t => /^(?:fc)?\d{1,2}$/i.test(String(t).trim());
    words = listWords(words);
    const out = [], left = new Set(), pwr = (t, w) => powerOn(words, t, w), at = (x, cy) => { const w = words.filter(w => Math.abs((w.y0 + w.y1) / 2 - cy) < L.h * .8 && w.x0 > x - L.h * .5 && pwr(w.text, w) === null).sort((a, b) => a.x0 - b.x0), o = []; for (const k of w) { if (o.length && badge(k.text) && k.x0 - o[o.length - 1].x1 > L.h * .6) break; if (k.x0 - (o.length ? o[o.length - 1].x1 : x) > L.h * 2) break; o.push(k); } return o; };
    const P = powers(words), cols = P.map(p => p.x0), col = mid(cols);
    for (const p of P) { if (cols.length > 2 && cols.filter(x => Math.abs(x - p.x0) < L.h * .7).length < 2 && p.x0 > col) continue; // the total on top
      const x = p.x0 - L.dx, cy = p.cy - L.dy, w = at(x, cy); w.forEach(k => left.add(k)); out.push({ x, cy, p: p.p, n: tidy(w.map(k => k.text).join(" ")), conf: w.length ? w.reduce((a, k) => a + k.conf, 0) / w.length : 0 }); }
    for (const w of words) if (!left.has(w) && w.conf >= 50 && out.some(o => Math.abs(o.x - w.x0) < L.h * .4) && !out.some(o => Math.abs(o.cy - (w.y0 + w.y1) / 2) < L.h * 3)) { const o = at(w.x0, (w.y0 + w.y1) / 2), n = name(o.map(k => k.text).join(" ")); if (n) out.push({ x: w.x0, cy: (w.y0 + w.y1) / 2, p: 0, n, conf: w.conf }); }
    return out.sort((a, b) => a.cy - b.cy);
  }
  // words: [{text, conf, x0, y0, x1, y1}] of one picture → [{n, p, on}] from top to bottom. p = millions, or a Combatants Troop Power score (0: not seen).
  function parse(words) {
    const W0 = joinNum(clean(words)).map(w => ({ ...w, h: w.y1 - w.y0, cy: (w.y0 + w.y1) / 2 })).sort((a, b) => a.cy - b.cy), W = listWords(W0), pwr = (t, w) => powerOn(W, t, w), troopMode = !fullOn(W);
    const rows = [];
    for (const w of W) { const r = rows.find(r => Math.abs(r.cy - w.cy) < Math.min(r.h, w.h) * .55); if (r) { r.w.push(w); r.cy = r.w.reduce((a, x) => a + x.cy, 0) / r.w.length; r.h = Math.max(r.h, w.h); } else rows.push({ cy: w.cy, h: w.h, w: [w] }); }
    // cut each row where there is a wide gap: columns, or a name with its power on the right
    const seg = [], badge = t => /^(?:fc)?\d{1,2}$/i.test(String(t).trim());
    for (const r of rows) { r.w.sort((a, b) => a.x0 - b.x0); let s = null;
      for (const w of r.w) { if (s && w.x0 - s.x1 < r.h * 1.3 && !(badge(w.text) && /\p{L}/u.test(s.text) && w.x0 - s.x1 > r.h * .6)) { s.text += " " + w.text; s.x1 = Math.max(s.x1, w.x1); s.y0 = Math.min(s.y0, w.y0); s.y1 = Math.max(s.y1, w.y1); s.c.push(w.conf); } else seg.push(s = { text: w.text, x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, c: [w.conf] }); } }
    const N = [], P = [];
    for (const s of seg) { s.h = s.y1 - s.y0; s.cy = (s.y0 + s.y1) / 2; const p = pwr(s.text, s), n = name(s.text), c = s.c.reduce((a, b) => a + b, 0) / s.c.length;
      if (n) N.push({ ...s, n, p: p || 0, sure: c >= 50 }); if (p !== null && !n && !(troopPower(s.text, true) !== null && rows.some(r => Math.abs(r.cy - s.cy) < Math.min(r.h, s.h) * .7 && sortBar(r.w.map(w => w.text).join(" "))))) P.push({ ...s, p }); }
    for (const p of P) { let best = null, bd = 1e9;
      for (const n of N) { if (n.p) continue; if (troopMode && (crumb(n.n) || n.x1 < nameCol(W) - 6)) continue; const h = Math.max(n.h, p.h), dy = p.cy - n.cy, over = Math.min(n.x1, p.x1) - Math.max(n.x0, p.x0);
        let d = 1e9;
        if (dy > 0 && dy < h * 3.2 && (over > 0 || Math.abs(p.x0 - n.x0) < h * 3)) d = dy / h; // just below the name
        else if (Math.abs(dy) < h * 1.8 && p.x0 >= n.x1 - h) d = 10 + Math.abs(dy) / h + (p.x0 - n.x1) / h * .01; // same row, to the right, nearest name first
        if (d < bd) { bd = d; best = n; } }
      if (best) best.p = p.p; }
    const any = N.some(n => n.p), out = [];
    // In a list with power numbers, a text without one is rarely a player: keep it only when it was read well and looks like a name.
    const like = t => { const letters = (t.match(/\p{L}/gu) || []).length, digits = (t.match(/\d/g) || []).length, alnum = (t.match(/[\p{L}\p{N}]/gu) || []).length; return letters > 1 && alnum > 2 || letters >= 1 && digits >= 3 && alnum >= 4; };
    for (const n of N.sort((a, b) => a.cy - b.cy || a.x0 - b.x0)) { if (uiText(n.n)) continue; if (!n.p && crumb(n.n)) continue; if (!n.p && !(n.sure && like(n.n))) continue; const ex = out.find(o => fold(o.n) === fold(n.n)); if (ex) { ex.p = ex.p || n.p; ex.on = ex.on || !!n.p; } else out.push({ n: n.n, p: n.p, on: any ? !!n.p : n.sure }); }
    return out;
  }
  // The spelling already used in the alliance list wins over a small reading slip.
  function known(n, list) {
    const f = fold(n), e = list.find(x => fold(x) === f); if (e) return e; if (f.length < 5) return n;
    const near = list.filter(x => dist1(f, fold(x))); return near.length === 1 ? near[0] : n;
  }
  function dist1(a, b) { if (Math.abs(a.length - b.length) > 1 || b.length < 5) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    const ra = a.slice(i, a.length - j), rb = b.slice(i, b.length - j); return ra.length <= 1 && rb.length <= 1 && !/\d/.test(ra + rb); } // names that differ in a number are different players

  const base = (root.document && document.currentScript && document.currentScript.src || "").replace(/shots\.js.*$/, "") + "vendor/ocr/";
  const script = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error("load")); }; document.head.append(s); });
  const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  async function picture(file) {
    const url = URL.createObjectURL(file);
    try { const img = new Image(); img.src = url; await img.decode(); if (!img.naturalWidth) throw new Error("empty"); return img; } finally { URL.revokeObjectURL(url); }
  }
  // Gray copy at the given width. strong = dark text on light with more contrast. Pixel by pixel, because Safari ignores canvas filters.
  function gray(img, width, strong) {
    const k = Math.min(3, width / img.naturalWidth, Math.sqrt(12e6 / (img.naturalWidth * img.naturalHeight))); // 12 MP keeps phones out of trouble
    const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) { let v = d[i] * .213 + d[i + 1] * .715 + d[i + 2] * .072; if (strong) v = (255 - v - 128) * 2 + 128; d[i] = d[i + 1] = d[i + 2] = v; }
    g.putImageData(im, 0, 0); return { c, k };
  }
  // Enlarged copy of the strip where a name is, stretched to full contrast, dark on light.
  function strip(img, x, y, w, h) {
    x = Math.max(0, x); y = Math.max(0, y); const k = 72 / h, c = document.createElement("canvas"); c.width = Math.round(Math.min(w, img.naturalWidth - x) * k) + 40; c.height = 112;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, x, y, (c.width - 40) / k, h, 20, 20, c.width - 40, 72);
    const im = g.getImageData(20, 20, c.width - 40, 72), d = im.data, v = new Uint8Array(d.length / 4), cnt = new Array(256).fill(0);
    for (let i = 0; i < v.length; i++) { v[i] = d[i * 4] * .213 + d[i * 4 + 1] * .715 + d[i * 4 + 2] * .072; cnt[v[i]]++; }
    let bg = 0; for (let i = 0; i < 256; i++) if (cnt[i] > cnt[bg]) bg = i; // most common gray = background
    let lo = 0, hi = 255, n = 0; while (n < v.length * .01) n += cnt[lo++]; n = 0; while (n < v.length * .01) n += cnt[hi--];
    const span = Math.max(30, bg - lo, hi - bg);
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < v.length; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255 - Math.min(255, Math.abs(v[i] - bg) / span * 255);
    g.putImageData(im, 20, 20); return c;
  }
  // files → {rows, bad, legion}. step(i, total, share 0–1) reports progress; bad = pictures that could not be opened; legion = 0/1 when the title names it.
  async function read(files, step) {
    if (!root.Tesseract) await script(base + "tesseract.min.js");
    let i = 0, pass = 0, bad = 0; const pages = [], rows = [], legions = new Set();
    const worker = await Tesseract.createWorker("eng", 1, { workerPath: base + "worker.min.js", workerBlobURL: false, langPath: base.replace(/\/$/, ""), corePath: base + (WebAssembly.validate(SIMD) ? "tesseract-core-simd-lstm.wasm.js" : "tesseract-core-lstm.wasm.js"),
      logger: m => { if (m.status === "recognizing text" && pass < 2) step(i, files.length, (pass + m.progress) / 2); }, errorHandler: () => {} });
    const deco = w => w.conf < 60 && w.text.length < 3; // symbols around a name, read as a stray letter
    const wordsOf = async (c, k) => { const { data } = await worker.recognize(c, {}, { blocks: true, text: false }); c.width = c.height = 0;
      return (data.blocks || []).flatMap(b => b.paragraphs).flatMap(p => p.lines).flatMap(l => l.words).map(w => ({ text: w.text, conf: w.confidence, x0: w.bbox.x0 / k, x1: w.bbox.x1 / k, y0: w.bbox.y0 / k, y1: w.bbox.y1 / k })); };
    try {
      await worker.setParameters({ tessedit_pageseg_mode: "11" }); // scattered text, as on a game screen
      for (; i < files.length; i++) { pass = 0; step(i, files.length, 0); let img; try { img = await picture(files[i]); } catch (e) { bad++; continue; }
        const got = []; for (const [w, strong] of [[2000, true], [1000, false]]) { const { c, k } = gray(img, w, strong); got.push(joinNum(clean(await wordsOf(c, k)))); pass++; }
        let words = merge(got[0], got[1]);
        if (words.some(w => /legion|combatant/i.test(w.text)) || words.filter(w => troopPower(w.text, true) !== null).length >= 2) {
          const col = nameCol(words) || nameLeft(words);
          for (const w of words) { const p = troopPower(w.text, true); if (p && (iconish(words, w) || /^[^\d\p{L}]/u.test(w.text) || /^\p{L}[\d.,]/u.test(w.text) || /^[1457]\d{4,6}$/.test(String(w.text).replace(/\D/g, "")))) { w.text = String(p); if (col) { w.x0 = col + 66; w.x1 = Math.max(w.x1, col + 160); } } }
          for (const n of words.filter(w => name(w.text) && col && Math.abs(w.x0 - col) < 36 && w.y0 > 1100)) {
            if (words.some(w => w.y0 > n.y1 - 6 && w.y0 < n.y1 + 90 && troopPower(w.text, true))) continue;
            const gotp = (await wordsOf(strip(img, n.x0 + 64, n.y0 + 70, 140, 46), 1)).map(t => t.text).join("").replace(/[^\d.,\s]/g, "");
            const p = troopPower(gotp, false); if (p) words.push({ text: String(p), conf: 80, x0: n.x0 + 66, x1: n.x0 + 170, y0: n.y1 + 6, y1: n.y1 + 42 });
          }
        }
        pages.push({ file: files[i], words, size: img.naturalWidth + "x" + img.naturalHeight }); }
      pass = 2; await worker.setParameters({ tessedit_pageseg_mode: "7" }); // one line of text
      const place = {}; for (const p of pages) if (!(p.size in place)) place[p.size] = layout(pages.filter(q => q.size === p.size).map(q => q.words));
      for (const pg of pages) { const L = place[pg.size], img = await picture(pg.file); let r = null;
        // the title says "Legion 1" or "Legion 2"; its lone digit is only read reliably up close
        for (const w of pg.words.filter(w => /^(?:legion|lejyon)/.test(fold(w.text)))) { const h = w.y1 - w.y0, t = (await wordsOf(strip(img, w.x0 - h * .2, w.y0 - h * .3, h * 9, h * 1.6), 1)).map(x => x.text).join(" "), m = /(?:legion|lejyon)\s?([12il|])(?![\dil])/.exec(fold(t)); if (m) { legions.add(m[1] === "2" ? 1 : 0); break; } }
        if (L) { r = placed(pg.words, L); const parsed = parse(pg.words); for (const o of r) if (!o.n && o.p) { const hit = parsed.find(x => x.p === o.p && x.n); if (hit) { o.n = hit.n; o.conf = 90; } }
          for (const o of r) if (o.p) { const w = (await wordsOf(strip(img, o.x - L.h * .1, o.cy - L.h, L.h * 16, L.h * 2.1), 1)).filter(w => w.conf >= 20), line = []; for (const x of w) { if (line.length && x.x0 - line[line.length - 1].x1 > 75) break; line.push(x); }
            while (line.length > 1 && deco(line[line.length - 1])) line.pop(); while (line.length > 1 && deco(line[0])) line.shift();
            const n = tidy(line.map(x => x.text).join(" ")), conf = line.length ? line.reduce((a, x) => a + x.conf, 0) / line.length : 0;
            if (o.n.includes("_") && o.n.replace(/[_\s]/g, "") === n.replace(/[_\s]/g, "")) continue; // underscores are easily lost
            if (o.conf < 80 && n && n.replace(/[^\p{L}\p{N}]/gu, "").length >= o.n.replace(/[^\p{L}\p{N}]/gu, "").length && conf > o.conf - 5) o.n = n; }
          r = r.filter(o => o.n && !uiText(o.n)).map(o => ({ n: o.n, p: o.p, on: !!o.p })); }
        for (const x of r && r.length ? r : parse(pg.words)) { if (uiText(x.n) || !x.p && crumb(x.n)) continue; const troop = x.p >= 100 && Number.isInteger(x.p), ex = rows.find(o => fold(o.n) === fold(x.n)) || (!troop && x.p && rows.find(o => o.p === x.p)); // full power to the last digit = the same player; Combatants scores can repeat
          if (ex) { if (!ex.p) ex.n = x.n; ex.p = ex.p || x.p; ex.on = ex.on || x.on; } else rows.push(x); } }
    } finally { worker.terminate(); }
    // a name cut off at the edge of one picture is usually complete in another
    const whole = rows.filter(o => o.p).map(o => fold(o.n)), keep = rows.filter(o => o.p || !(fold(o.n).length > 3 && whole.some(n => n.includes(fold(o.n)))));
    return { rows: keep, bad, legion: legions.size === 1 ? [...legions][0] : null };
  }
  root.WosShots = { read, parse, merge, joinNum, layout, placed, tidy, known, power, name };
})(typeof window === "undefined" ? globalThis : window);
