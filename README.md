# PayAppOrbit — Local Pay Application, Schedule of Values & Lien Waiver Generator

**Live:** https://payapporbit.runlocaltools.com/ (GitHub Pages, `main` branch root)

PayAppOrbit is a free, static web tool that builds US construction pay applications (G702/G703-style) with a Schedule of Values, retainage, change orders and monthly rollover — plus statutory lien waiver forms for 12 states. Everything — calculations, preview, PDF, Excel and CSV — runs in the browser. No upload, no account, no watermark; optional Google Analytics 4 only after you accept cookies.

> G702/G703-style forms — not an official AIA document; not affiliated with or endorsed by The American Institute of Architects. Lien waiver templates and all figures are provided for convenience only and are not legal, tax or accounting advice.

## Features (free)

- **Application for Payment summary (Lines 1–9)** — original contract sum, net change by approved change orders, contract sum to date, total completed and stored to date, retainage 5a (completed work) + 5b (stored materials), total earned less retainage, less previous certificates, **current payment due** and balance to finish including retainage.
- **Schedule of Values continuation sheet (Columns A–I)** — item no., description, scheduled value (C), work completed from previous application (D), work completed this period (E), materials presently stored (F), total completed & stored to date (G = D + E + F), % complete (G ÷ C), balance to finish (H = C − G) and line retainage (I).
- **Change order log** — approved change orders add to Line 2 and automatically add their own SOV line so column C always ties to Line 3; pending orders are listed but excluded.
- **Monthly rollover** — archives the application (history with PDF re-export and reload), moves column E into column D, carries materials stored forward, resets this period to zero, copies Line 6 into the new Line 7, advances the application number and period dates.
- **Validation** — SOV tie to Line 3, over-billed / over-credited lines, negative entries, duplicate item numbers, missing/reversed period, negative current payment due, previous certificates above Line 6, pending change orders.
- **Statutory lien waiver generator** — conditional/unconditional × progress/final for CA (§§ 8132–8138), TX (§ 53.284), FL (§ 713.20), GA (§ 44-14-366), AZ (§ 33-1008), NV (NRS 108.2457), UT (§ 38-1a-802), MI (MCL 570.1115), MS (§ 85-7-433, notarized), WY (§ 29-10-101(b), notarized), MA (M.G.L. c. 254 § 32(4)) and MO (§ 429.016.27); standard consensus forms (clearly marked non-statutory) for the other 38 states and DC and for waiver types a state does not prescribe.
- **Exports** — Letter-size vector PDF packet (summary + continuation sheet) and waiver PDF via pdf-lib; Excel workbook with live formulas (SheetJS); Schedule of Values CSV; JSON backup/restore. No watermark, no tool branding on documents.
- **Local storage** — projects saved automatically in `localStorage` (`payapporbit_project_v1`).
- **Long-tail guides** — `pay-application-template.html`, `schedule-of-values-template.html`, `lien-waiver-form.html`, `retainage-calculator.html`, `california-lien-waiver-form.html`, `knowify-alternative.html`, `levelset-alternative.html`.

## PayAppOrbit Pro — $19 one-time (live)

Gumroad: https://2chil.gumroad.com/l/payapporbit-pro · License API product ID `FCEsRJPLKYgPFX0RfkxUrA==` · `assets/pro.js` (`window.PayAppPro`).

Included: unlimited saved projects in a local project library (free: 1 saved slot), multi-state lien waiver ZIP packet (per-state PDFs + notes), custom company logo on the pay application and waiver PDFs. Storage keys: `payapporbit_pro_license`, `payapporbit_projects_v1`, `payapporbit_brand_v1`. The free tool has no limits on lines, applications or downloads.

## Privacy

No backend. All libraries and fonts are self-hosted (`assets/vendor`). Optional Google Analytics 4 (`G-5GGPF86VB9`) runs under Consent Mode v2: analytics storage is denied by default, a cookie banner and footer Cookie settings link let you choose (`payapporbit_consent`), and after Accept only anonymous page views and button events (`pdf_export`, `pro_gate_click`, `pro_buy_click`, `pro_activate`) are sent — never contract amounts, names or other form data. The only extra request is a same-origin font file (`NanumGothic` or `M PLUS 1p`) when text contains characters the built-in PDF font cannot encode. See `privacy.html`.

## Files

```
index.html                  Main app + landing page
faq.html / about.html / privacy.html / 404.html
pay-application-template.html / schedule-of-values-template.html / lien-waiver-form.html
retainage-calculator.html / california-lien-waiver-form.html
knowify-alternative.html / levelset-alternative.html
robots.txt / sitemap.xml (11 URLs) / .nojekyll
THIRD_PARTY_LICENSES.md
assets/app.js               State, calculations, validation, preview, PDF, Excel, CSV, JSON
assets/lienwaivers.js       Statutory lien waiver templates (12 states) + consensus forms
assets/style.css            Dark theme + white Letter paper preview
assets/consent.js           Cookie consent banner (Consent Mode v2)
assets/pro.js               Pro license activation (Gumroad)
assets/favicon.svg, assets/og-image.png
assets/vendor/pdf-lib.min.js        pdf-lib 1.17.1 (MIT)
assets/vendor/fontkit.umd.min.js    @pdf-lib/fontkit 1.1.1 (MIT)
assets/vendor/xlsx.full.min.js      SheetJS 0.20.3 (Apache-2.0)
assets/vendor/fonts/NanumGothic-Regular.ttf    (SIL OFL 1.1) + OFL text
assets/vendor/fonts/MPLUS1p-Regular.ttf        (SIL OFL 1.1) + OFL text
tests/e2e.py                Local end-to-end test (Playwright + PyMuPDF + openpyxl)
tests/test_live.py          Live end-to-end test against the deployed site
```
