# AdSense preparation — release blocker

**Do not merge or deploy this draft.** Everything merged into main goes live via GitHub Pages. These draft pages are intentionally marked noindex and are not in the sitemap. The owner-authorized and verified AdSense publisher ID is now published as root `ads.txt` through separate PR #71 for site verification. This draft carries that same unchanged record and does not enable ads. No ad scripts, CMP, provider analytics setting changes or advertising purchases are part of this PR.

## Evidence checked in the repository

- `index.html`: local `wosguia.*` storage, offline and backup/export behavior, GoatCounter path/title measurement, Google Fonts; cloud roster and Pass client.
- `shots.js`: screenshot recognition runs in-browser with locally served OCR assets.
- `worker/src/app.js`, `validate.js`, `stripe.js`: Stripe checkout/session claim, sanitized Rally rosters in KV, token hashes; public read-by-link; optional stored Discord webhook URL and user-chosen message transmission. Session records have a configurable default 20-minute TTL; no TTL set for permanent records. The draft adds a Rallies cloud-delete button gated by valid Pass and edit token; explicit confirmation, no local data loss on success, failed/ambiguous requests retain access metadata, ordinary cloud-linked local deletions blocked until the server copy is removed. Worker deletes associated webhook first and then roster to preserve authorization for retry if the first delete fails. KV propagation is eventual; a reader may temporarily see a stale record (potentially up to 60 seconds or cache TTL). Existing copied data or Discord messages are not erased. The live Worker/UI are not changed by this PR until separate deployment.
- `build/pages.mjs`, `codes/index.html`: GoatCounter and Google Fonts.
- `sw.js`: caches pages and same-origin assets. Draft excludes sensitive checkout-session and shared-roster query URLs from caching, and purges matching existing cache entries. Verify separately before deployment.
- GoatCounter dashboard verified 31 Dec 2026: access only for signed-in users, individual pageviews OFF, sessions ON up to eight hours, referrer/campaign parameters, derived browser/system, screen size, country ON, region ON only US/RU/CN, language OFF. Aggregate retention 0 / never delete automatically. No provider settings were changed; consider finite retention (e.g. 365 days) only after owner review. GoatCounter documents transient IP/UA processing in memory up to eight hours for sessions, not device cookies/localStorage. GitHub Pages documents collecting visitor IP for security.
- Beyond the verified GoatCounter configuration, the production contracts, other provider account settings, retention/logs, checkout receipt and payment fulfillment remain unverified. Stripe publishes privacy and data-processing terms describing different roles and retention for obligations; determine the actual arrangements, transfers and roles for this site before publication.
- `LICENSE`: hero/upgrade/research/troop data attributed to whiteout-survival-data under MIT with its copyright and permission text included. `vendor/ocr/README.txt` records Tesseract and language data under Apache 2.0. The asset tree at the reviewed commit contains root icon-192.png, icon-512.png, apple-touch-icon.png, og.jpg and home-{tall,wide}.webp only; README identifies the two home WebP illustrations as AI-generated rather than game art. No external image URL was found in the app markup aside from the site's own OG image. Icon/OG image provenance remains unverified, as does each other community data/guide source. Century Games' WOS terms and general terms restrict reproduction/commercial use of service materials without permission; distinguish original independent calculations/analysis from copied game images, source text or other service materials. The fan disclaimer and project/license notices are not a blanket grant of commercial rights. Review specific assets/content and seek permission where necessary; no blanket claim that independent fan sites are prohibited.
- Only checkout claim records have the configurable TTL in Worker code; actual KV retention, hosting/analytics logs, Stripe records and Discord message retention must be confirmed. Existing production frontend roster deletion may remove local edit metadata without removing the cloud record; the draft authenticated flow addresses this only after separately verified deployment.

## Owner review and release checklist

- [ ] Standalone notice now owner-authorized and linked, without copying details into Git; confirm controller/merchant identity as applicable and the working private support/privacy channel.
- [ ] Confirm legal bases, purposes, actual provider recipients and roles, location/transfers and safeguards, actual retention/deletion periods (including shared rosters, pass records, Discord, analytics, hosting and payment records), rights, complaint authority, and effective date.
- [x] Prepare scoped authenticated cloud deletion UI + Worker ordering and regression tests in this draft; no real roster deletion invoked.
- [ ] Verify approved frontend and separate Worker deployment, retry/error behavior, and KV propagation with synthetic test records only; retain verified private support process for lost pass/edit credentials and deletion/access requests. Confirm actual retention and account controls for provider-held records.
- [x] Record verified GoatCounter configuration and provider-documented transient IP/UA/session handling; the current aggregate setting has no automatic deletion.
- [ ] Confirm legal bases, retention and review whether to set a finite retention period; audit Google Fonts, GitHub Pages hosting logs, cookies/storage, cache/referrer handling, and privacy needs of minors; confirm commercial rights for all third-party game data/assets and community sources. Existing code/website copyright notices do not prove all third-party rights.
- [ ] Verify all translations and actual controller/terms with qualified review. Replace the marked placeholders and draft banners in all three language versions, remove noindex if desired and review sitemap.
- [x] Owner-authorized PR #71 published the verified publisher ID entry in root ads.txt independently; verified exact record, ad-serving scripts remain off. Reuse this main file rather than reintroducing a diff.
- [ ] Complete/verify account/payment status and site review with the owner. Confirm the final Google dashboard status; do not assume approval from ads.txt alone.
- [ ] If enabling ads, implement and test the required certified CMP with Accept/Reject/Manage and withdrawal; update privacy notice with actual ad disclosures and block optional storage/ad requests unless permitted by user choices. Verify behavior in EEA/UK/Switzerland, all languages, reload/revocation and mobile/desktop.
- [ ] Start with one manually placed, clearly labeled responsive slot on substantial public guide pages only; avoid copy/redeem controls, rally/payment/private routes, calculators' controls, low-value/error pages and accidental taps. No auto/overlay/anchor ads or purchase until tested; reserve space to avoid layout shift.
- [ ] Verify production only after explicit approval and all release blockers are closed. No promises of AdSense approval or revenue. Review Google's current policies any time account/ads configuration changes.

References:
- https://support.google.com/adsense/answer/7584263
- https://support.google.com/adsense/answer/10502938
- https://support.google.com/adsense/answer/13554116
- https://support.google.com/adsense/answer/14852903
- https://support.google.com/adsense/answer/12171612
- https://support.google.com/adsense/answer/1346295

Provider/rights references:
- https://www.goatcounter.com/help/privacy
- https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- https://stripe.com/privacy
- https://stripe.com/legal/dpa
- https://developers.cloudflare.com/kv/api/write-key-value-pairs/
- https://support.google.com/adsense/answer/10959060
- https://legal.centurygames.com/termsofservice_wos_EN.html
- https://www.centurygames.com/terms-of-service

## Reconciliation after PR #73 (owner review still required)

- The owner-published standalone legal notice is linked in all languages, including the draft privacy pages. Its personal fields are intentionally not copied into public Git history. Verify the private contact channel with the owner, not by inserting personal information into code.
- Proposed GDPR bases are not yet approved: contract when necessary for a requested Pass/cloud service; applicable accounting legal obligations; legitimate interests for minimal security and audience measurement only after documenting necessity, balancing and applicable ePrivacy assessment; consent for optional ads where required. Cookie-free analytics is not automatically exempt. Review actual provider roles, recipient categories, third-country transfers/safeguards, retention and deletion criteria and applicability of rights under GDPR Art. 13. GoatCounter documents backups up to 30 days; this does not establish a guaranteed deletion timeline for every aggregate.
- The draft adds a narrow privacy safeguard: suppress main-app analytics on initial/current checkout-session or roster-share query routes, report only allowlisted rendered section IDs, avoid caching those sensitive URLs and clean those entries in the WOS cache upon service worker activation. No live token or production transaction was used. Deployment, existing cached clients, provider receipt/log retention and other third-party request data still require verification. The existing external script and font requests must be reviewed, including Referrer-Policy and applicable storage/consent requirements, before publication.
- Commercial hosting: GitHub Pages permits certain donation/crowdfunding uses but restricts primarily commercial transactions/SaaS hosting and cautions against sensitive transactions. WOS Guide is primarily free independent tools with an optional paid Pass; do not assume it is automatically prohibited or approved. Confirm hosting suitability before scaling. Cloudflare Workers Static Assets is a possible commercially suitable alternative, with currently documented free/unlimited static asset requests on its Free tier and distinct Worker quotas; existing account access is unverified. No migration, DNS, settings or spending in this PR.
- Legal/owner review sources: https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/ ; https://www.aepd.es/ ; https://www.aepd.es/guias/guia-cookies-analiticas-externas.pdf ; https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features#pages ; https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits ; https://developers.cloudflare.com/workers/static-assets/migration-guides/github-pages-to-workers/ ; https://developers.cloudflare.com/workers/platform/pricing/ .
