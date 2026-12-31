# WOS Guide

The website [wosguide.org](https://wosguide.org), a fan-made Whiteout Survival planner in English, Spanish and Turkish.

**Everything merged into `main` goes live on wosguide.org within a few minutes.** Make changes on a branch and open a pull request.

## Where things are

| File | What it is |
| --- | --- |
| `index.html` | The whole main site: styles, texts in three languages and all tools |
| `codes/index.html` | The gift codes page for search engines |
| `r4-handoff.html` | Sends old links to the R4 Handoff (removed) to Home |
| `build/pages.mjs` | Builds the pages for search engines: `svs-calculator/`, `svs-history/`, `hero-calculator/`, `upgrade-costs/`, `bear-hunt/`, `foundry-planner/`, and all of `es/` and `tr/` |
| `gift-codes/index.html` | Alias that points search engines and visitors to `/codes/` |
| `og.jpg` | The picture shown when someone shares a link |
| `home-tall.webp`, `home-wide.webp` | The Home picture for phones and computers (made with AI, not game art) |
| `data/` | Game data for the calculators and the SvS history |
| `SOURCES.md` | Source register, third-party notices and unresolved commercial-use permissions |
| `sw.js` | Makes the site open offline |
| `tests/` | Browser tests |
| `worker/` | Founding Alliance Pass Worker (Stripe, KV, cloud rosters, Discord). Not deployed from this repo change |

## Updating gift codes

Change both lists and both dates, or the tests fail:

- `CODES` and `CODES_CHECKED` in `index.html`
- the list between `<!--CODES-->` and the date between `<!--CHECKED-->` in `codes/index.html`

If a code has a published last day, add it to `CODES_END` in `index.html` (optional): the site then shows the day and hides the code after it. In `codes/index.html`, add the same day as `data-end` on its `<li>`.

## Updating the State Transfer

In `index.html`, `TG_NEXT` holds the dates and groups of the next transfer and `TG_CUR` the one before. When the game publishes its own list, copy it into `TG_NEXT`, change its text to "confirmed" and set `TG_OFFICIAL` to `true`.

In `index.html`, `NEWS` holds the "What's new" links on Home and Today. Add a new one at the top with the day it goes live; each one goes away by itself after 30 days.

## The King of Icefield guide

`#koi` in `index.html` has no menu entry: Today, Spend smart and search link to it. `KOID` holds the days and `KOIP` the points. Its dates come from `CYC.koi` and repeat every 28 days by themselves.

## Updating the search pages

Don't edit the built pages by hand. After changing `data/` or the SvS point list in `index.html`, run this, or the tests fail:

```
node build/pages.mjs
```

## Running the tests

```
npm install --no-save playwright
npx playwright install chromium
node --test tests/*.test.mjs
```

GitHub also runs them on every pull request.
