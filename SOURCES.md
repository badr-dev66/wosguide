# WOS Guide — source and rights register

Last reviewed: 31 December 2026 against the public repository (base commit
`89822c81aff10827b89fd5dbc2e46df195b181da`). This register records provenance
and identified upstream notices; it is **not** a declaration that all
commercial use is cleared. A source attribution, public download or MIT notice
does not by itself establish rights in Century Games' material. Where a
permission is unresolved, do not claim it is granted.

WOS Guide is an independent fan tool, not endorsed by, sponsored by or
affiliated with Century Games. The original software, explanations and
presentation are distinct from third-party data, game names and materials, and
licensed dependencies. See [LICENSE](LICENSE).

## Data and guide sources

| Repository location / scope | Source record | Rights / verification status |
| --- | --- | --- |
| `data/heroes.json` — roster identifiers, names, generations, rarity, class, base stats `s`, skill records `k` and weapon records `w`, except the additions identified in the next row | Christopher Pezza, [whiteout-survival-data at 7358aa3](https://github.com/chiefpansancolt/whiteout-survival-data/tree/7358aa3), noted 24 Dec 2026 in the file's `_about` | [Upstream MIT license](https://github.com/chiefpansancolt/whiteout-survival-data/blob/7358aa3/LICENSE) retained in LICENSE for the material from that project. Underlying game rights and commercial-use permission are not established by MIT. |
| `data/heroes.json` — Jeronimo, Natalia and Molly only: per-star troop percentages `tp` and widget calculation entries `w.lv` for levels 1–9 | [WOS Heroes](https://wosheroes.com/), identified as a separate single source, checked 25 Dec 2026 | No commercial/equivalent redistribution license verified for these additions. Do not describe them as licensed under Pezza's MIT license. Replace with independently documented, permitted data or obtain applicable permission before commercial use. |
| `data/research.json` — research nodes, their level costs, times, points, bonuses and requirements; `data/upgrades.json` — upgrade tables and material requirements; `index.html` — `const TRP` troop-training and promotion cost/stat table | Pezza, [whiteout-survival-data at 7358aa3](https://github.com/chiefpansancolt/whiteout-survival-data/tree/7358aa3), noted 24 Dec 2026 | Upstream MIT notice retained for sourced portions. The underlying data describes the game; game-IP rights and applicable commercial permission remain distinct. The site discloses that these values have not been independently checked in-game. |
| `index.html` — `PETS` skills, limits and requirements, plus community unlock timelines | Pezza [whiteout-survival-data](https://github.com/chiefpansancolt/whiteout-survival-data), version 0.14.0 as recorded in code; cross-checked with [Whiteout Survival wiki](https://whiteoutsurvival.wiki/) on 30 Dec 2026; community timelines | Retain MIT for Pezza-sourced portions only; separate wiki and community source rights remain unresolved. Unlock dates differ between sources. |
| `index.html` — embedded `waData`, War Academy T11 pathway resource amounts, times and prerequisites | [whiteoutsurvival.app](https://whiteoutsurvival.app/) (shards, steel); [whiteoutsurvival.wiki](https://whiteoutsurvival.wiki/) (time, requirements), checked 21 Dec 2026. Comparison with Pezza data recorded 25 Dec 2026. | A match to an MIT dataset is not a transfer of license for material already sourced elsewhere. Confirm commercial rights or rebuild from a version-pinned permitted dataset with the game-rights caveat. |
| `data/svs/index.json`, `data/svs/0001-0500.json` through `data/svs/4501-5000.json`: dates, state numbers, match opponents and outcomes | [WOS Nerds wos-data at 6f781f6](https://github.com/wosnerdwarriors/wos-data/tree/6f781f6), noted 15 Nov 2026; [publisher site](https://wosnerds.com/) states its data is free to copy and use | No formal license file was found at the pinned revision. Credit the publisher separately; clarify commercial/bulk database reuse scope and applicable game rights before advertising. Not MIT by the WOS Guide notice. |
| `index.html` — gear guide `g_src`, gear strategy, upgrade prerequisites and refinement data; hero/role explanations, shops, event advice and calendars | Gear guide cites WoS Tools, Heaven Guardian, WOSBearHunt, WoS Guru and the Whiteout Survival wiki, checked Dec 2026. Further source comments include whiteoutdata.com, game-kitchen.com, wiki.wosforge.org and altema.jp. | Original advice and calculations should remain clearly distinct from sourced values. Document links and dates for externally sourced facts; paraphrase independently rather than reproduce extended text, images or proprietary tables without permission. Full text originality/provenance has not been independently cleared. |
| `index.html` — `SVS`, `KOID`, `KOIP`, event score tables, `CYC`, and `TG_NEXT`/`TG_CUR` transfer ranges | Code records cross-checks against community event guides and official update notices as of 30 Dec 2026; transfer group source noted in code as a wiki notice. | Distinguish source information from original math or strategy. Link official announcements where verified. Do not reproduce official graphic notices or extensive rule text without applicable permission. |
| `index.html` — `CODES`, `CODES_END`; `codes/index.html` | Gift-code facts and expiry dates from official announcements and community references, including sources recorded 30 Dec 2026. | Keep code/expiry factual and verified, link the [official redemption page](https://wos-giftcode.centurygame.com/), avoid implying sponsorship or copying promotional graphics. Listing a code does not establish a license. |

Pages under `es/`, `tr/` and the English static calculator/guide routes are
generated by `build/pages.mjs`; they inherit the source and rights caveats of
their input data. Update the source generator when changes to a generated
guide are required. Independent calculators and planning workflows add
original functionality; this does not automatically clear every input dataset.

## Artwork, screenshots and schemas

- `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`: inspected
  snowflake and WOS Guide wordmark, no identified official character portrait
  or official game logo. The icon design was included in the repository
  ([commit 2ea7104](https://github.com/badr-dev66/wosguide/commit/2ea71042ab3413a80d16cdfb433b1a62cb2c3fa0)).
  Preserve the creation/provenance record; the inspection is not a trademark
  clearance.
- `home-tall.webp`, `home-wide.webp`, `og.jpg`: snowy settlement and
  furnace illustration, and a social share graphic reusing it. README
  identifies the home illustrations as AI-made, not game art; see
  [commit 9b5b92c](https://github.com/badr-dev66/wosguide/commit/9b5b92cdfeeac432ed91e3a38e49e9089b8719d2).
  Preserve generation/source and usage records. If a game screenshot,
  character, official art or another unlicensed reference was used, replace
  these with independently made abstract winter artwork that avoids game
  asset resemblance, or obtain written permission.
- `index.html` — `fgMap()`, `ccMap()`: custom SVG planning diagrams
  made of rectangles, paths, arrows and labels, not distributed game images
  or official maps. Label them as schematic plans; use the in-game screen
  for exact layout.
- `shots.js` and Foundry/Canyon planners: process visitor-selected
  screenshots with local OCR. No game screenshots are bundled as site
  images in the audited tree. Do not republish visitor screenshots, official
  artwork or third-party captures as promotional assets without applicable
  rights.

## Third-party software, fonts and attribution

- `vendor/ocr/`: local Tesseract.js 7.0.0, Tesseract.js-core 7.0.0 and
  `eng.traineddata.gz` from @tesseract.js-data/eng 1.0.0. The project's
  [version/source notice](vendor/ocr/README.txt) and
  [Apache License 2.0](vendor/ocr/LICENSE.txt) remain in place. Verify that
  all upstream copyright notices and any applicable NOTICE files for the
  concrete bundles and dependencies are included when redistributing.
- Font requests reference Barlow, Barlow Condensed and Rubik via Google Fonts.
  See [Barlow](https://github.com/google/fonts/blob/main/ofl/barlow/OFL.txt),
  [Barlow Condensed](https://github.com/google/fonts/blob/main/ofl/barlowcondensed/OFL.txt)
  and [Rubik](https://github.com/googlefonts/rubik/blob/main/OFL.txt), SIL Open
  Font License. If self-hosting font software, preserve its license and
  copyright notices.
- The full upstream MIT notice for Pezza-sourced material is reproduced in
  [LICENSE](LICENSE); a copyright notice alone is not evidence that a
  contributor can license third-party or game-owned material.

## Commercial-use checkpoint (open)

The [Whiteout Survival Terms of Service](https://legal.centurygames.com/termsofservice_wos_EN.html)
distinguish personal/non-commercial access to the game from authorized uses of
its protected materials. Sections 2 and 4 address access, intellectual
property, copying and redistribution. No general commercial fan-site license
was verified in this source review. Neither these sources nor the existence
of other guide websites establish permission for this project.

The [Google Publisher Policies](https://support.google.com/adsense/answer/10502938)
also restrict copyright-infringing or replicated content without additional
original value. Before AdSense or other monetization of any unresolved material:

1. Verify and record applicable permissions for game-derived material,
   third-party data, names and artwork; obtain express written permission or
   qualified jurisdiction-appropriate review where necessary.
2. Replace any material whose provenance or applicable rights cannot be
   established with independently authored, permitted alternatives.
3. Retain all required upstream notices and correct the source register and
   any affected generated pages. Confirm no copied official media are used.
4. Keep ads and unverified commercial integrations disabled until the separate
   privacy, consent, content-rights and approval checks are completed.

This register does not authorize submission to an advertising network,
new tracking, any payment change or contact with an external rights holder.
