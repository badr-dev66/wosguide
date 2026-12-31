# AdSense preparation — release blocker

**Do not merge or deploy this draft.** Everything merged into main goes live via GitHub Pages. These draft pages are intentionally marked noindex and are not in the sitemap. No ad scripts, CMP, ads.txt, publisher ID, analytics changes or advertising purchases are part of this PR.

## Evidence checked in the repository

- `index.html`: local `wosguia.*` storage, offline and backup/export behavior, GoatCounter path/title measurement, Google Fonts; cloud roster and Pass client.
- `shots.js`: screenshot recognition runs in-browser with locally served OCR assets.
- `worker/src/app.js`, `validate.js`, `stripe.js`: Stripe checkout/session claim, sanitized Rally rosters in KV, token hashes; public read-by-link; optional stored Discord webhook URL and user-chosen message transmission. Session records have a configurable default 20-minute TTL; no TTL set for permanent records. Frontend local deletion is not server-side deletion; the Worker has an authenticated DELETE endpoint but frontend lacks a cloud-roster delete control.
- `build/pages.mjs`, `codes/index.html`: GoatCounter and Google Fonts.
- `sw.js`: caches pages and same-origin assets. Review whether sensitive checkout/session or shared-roster URLs should be excluded from persistent caches and analytics/referrers before ads.
- The production provider contracts, account settings, actual retention/logs, checkout receipt and payment fulfillment were not verified and must not be inferred from code.

## Owner review and release checklist

- [ ] Verify legal controller/merchant identity, lawful contact/address details where required, working private support and privacy contact channel. Do not publish personal contact details without approval.
- [ ] Confirm legal bases, purposes, actual provider recipients and roles, location/transfers and safeguards, actual retention/deletion periods (including shared rosters, pass records, Discord, analytics, hosting and payment records), rights, complaint authority, and effective date.
- [ ] Provide process for cloud deletion and requests: keep/edit access credentials safe, add accessible cloud-delete UX or verified private support workflow; distinguish local deletion.
- [ ] Audit current analytics (GoatCounter), Google Fonts, host logs, cookies/storage, cache/referrer handling, and privacy needs of minors; confirm approved use of third-party game data/assets. Existing code/website copyright notices do not prove all third-party rights.
- [ ] Verify all translations and actual controller/terms with qualified review. Replace the marked placeholders and draft banners in all three language versions, remove noindex if desired and review sitemap.
- [ ] Check existing AdSense account before creating another; obtain real publisher ID, complete required account/payment setup with the owner, add the site and use Google's verification method. Only then add genuine ads.txt (not a placeholder) and request review.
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
