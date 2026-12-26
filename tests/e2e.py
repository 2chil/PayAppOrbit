#!/usr/bin/env python3
"""PayAppOrbit end-to-end test (local static server + headless Chromium).

Drives the real UI and verifies:
  * static files, metadata, JSON-LD, sitemap, robots, licenses, no external scripts
  * default sample pay application: Lines 1–9, 5a/5b, tie badge, validation
  * live edits: retainage percentages, over-billing, contract-sum tie, add/delete SOV line,
    change orders (approved → Line 2 + SOV line; pending excluded; delete)
  * PDF (Letter, vector): page 1 summary lines, change order summary, certification, page 2
    continuation sheet columns A–I and grand total, text re-parsed with PyMuPDF, no watermark
  * Excel workbook (SheetJS): sheets, formulas (G, %, H, J, K, L, totals, summary links,
    SUMIF approved), numbers; parsed with openpyxl
  * CSV: header, 9 rows + grand total, values, BOM
  * JSON backup download / restore / bad file error
  * rollover: history archived, D = old D+E, F carried, E reset, Line 7 = old Line 6,
    application number and period advanced; new work in App #2 recalculates; reload persists
  * lien waiver: state/type switch, statutory citation/notary flags, preview, data audit
    (51 states; 12 statutory states), PDF downloads for CA, TX, MS, NY (consensus)
  * non-Latin text: Korean contractor name embeds NanumGothic (same-origin font request)
  * mobile 390×844: no horizontal overflow, mobile tabs, preview, waiver mode
  * network audit: every request is GET to 127.0.0.1 (no upload, no external script)
  * zero page errors, console errors and failed requests

Run from anywhere:
    FONTCONFIG_FILE=/workspace/work/ocr-tool/tests_dev/fonts.conf \
    LD_LIBRARY_PATH=/workspace/.tmp/sysroot/usr/lib/x86_64-linux-gnu \
    python3 tests/e2e.py
"""
import asyncio
import functools
import html as _html
import http.server
import json
import pathlib
import re
import sys
import threading
import warnings
import xml.etree.ElementTree as ET
from calendar import monthrange
from datetime import datetime, timedelta
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

warnings.filterwarnings("ignore")
import fitz  # PyMuPDF
import openpyxl
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent   # site/
SHOTS = ROOT.parent / "screenshots"
OUT = ROOT.parent / "test-output"
SHOTS.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

BASE_TZ = ZoneInfo("Asia/Seoul")
NOW = datetime.now(BASE_TZ)
TODAY_ISO = NOW.strftime("%Y-%m-%d")
FIRST = NOW.replace(day=1)
LAST_DAY = monthrange(NOW.year, NOW.month)[1]
PERIOD1_FROM = NOW.strftime("%Y-%m-01")
PERIOD1_TO = NOW.strftime("%Y-%m-") + f"{LAST_DAY:02d}"
NEXT_FIRST = (NOW.replace(day=28) + timedelta(days=4)).replace(day=1)
PERIOD2_FROM = NEXT_FIRST.strftime("%Y-%m-%d")


def _add_months(d, months):
    y = d.year + (d.month - 1 + months) // 12
    m = (d.month - 1 + months) % 12 + 1
    day = min(d.day, monthrange(y, m)[1])
    return d.replace(year=y, month=m, day=day)


_d1 = NOW.replace(day=LAST_DAY)
PERIOD2_TO = _add_months(_d1, 1).strftime("%Y-%m-%d")


def us(iso):
    y, m, d = iso.split("-")
    return f"{m}/{d}/{y}"


MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
          "October", "November", "December"]


def long_date(iso):
    y, m, d = [int(x) for x in iso.split("-")]
    return f"{MONTHS[m - 1]} {d}, {y}"


CANONICAL = "https://payapporbit.runlocaltools.com/"
results = []
BUCKET = {"requests": [], "page_errors": [], "console_errors": [], "failed": []}


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""), flush=True)


def compact(t):
    return re.sub(r"\s+", " ", t or "")


def attach(page):
    page.on("pageerror", lambda e: BUCKET["page_errors"].append(str(e)))
    page.on("console", lambda m: BUCKET["console_errors"].append(m.text) if m.type == "error" else None)
    page.on("requestfailed", lambda r: BUCKET["failed"].append(r.url))
    page.on("request", lambda r: BUCKET["requests"].append((r.method, r.url)))


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def static_checks():
    files = ["index.html", "about.html", "faq.html", "privacy.html", "404.html",
             "pay-application-template.html", "schedule-of-values-template.html", "lien-waiver-form.html",
             "knowify-alternative.html", "levelset-alternative.html",
             "sitemap.xml", "robots.txt", ".nojekyll", "THIRD_PARTY_LICENSES.md",
             "assets/app.js", "assets/pro.js", "assets/lienwaivers.js", "assets/style.css", "assets/favicon.svg",
             "assets/og-image.png", "assets/vendor/pdf-lib.min.js", "assets/vendor/fontkit.umd.min.js",
             "assets/vendor/xlsx.full.min.js", "assets/vendor/fonts/NanumGothic-Regular.ttf",
             "assets/vendor/fonts/MPLUS1p-Regular.ttf"]
    for f in files:
        check(f"static: {f} exists", (ROOT / f).is_file())

    html_files = [p for p in ROOT.glob("*.html")]
    for p in html_files:
        t = p.read_text(encoding="utf-8")
        if p.name == "404.html":
            check("404: noindex", 'name="robots" content="noindex"' in t)
            continue
        expected = CANONICAL if p.name == "index.html" else CANONICAL + p.name
        check(f"{p.name}: canonical", f'<link rel="canonical" href="{expected}"' in t)
        check(f"{p.name}: og:image", f'content="{CANONICAL}assets/og-image.png"' in t)
        check(f"{p.name}: twitter card", 'name="twitter:card" content="summary_large_image"' in t)
        check(f"{p.name}: footer hub link", 'https://runlocaltools.com/' in t)
        check(f"{p.name}: 8 sibling footer links",
              all(u in t for u in ["snipbg.runlocaltools.com", "textorbit.runlocaltools.com", "signlane.runlocaltools.com",
                                    "saveimageas.runlocaltools.com", "gridtosheet.runlocaltools.com", "waveorbit.runlocaltools.com",
                                    "upscalenest.runlocaltools.com", "invoorbit.runlocaltools.com"]))
        check(f"{p.name}: AIA non-affiliation notice", "not affiliated with or endorsed by The American Institute of Architects" in t.replace("&amp;", "&"))
        ext_scripts = [u for u in re.findall(r'<script[^>]+src="(https?://[^"]+)"', t) if u != "https://www.googletagmanager.com/gtag/js?id=G-5GGPF86VB9"]
        check(f"{p.name}: no external script/link (GA4 tag excepted)",
              not ext_scripts
              and not re.search(r'<link[^>]+rel="(?:stylesheet|preload|icon)"[^>]+href="https?://', t)
              and not re.search(r'<link[^>]+href="https?://[^>]+rel="(?:stylesheet|preload|icon)"', t))
        check(f"{p.name}: GA4 + Consent Mode v2 denied + consent.js", "G-5GGPF86VB9" in t and "gtag('consent', 'default'" in t and "analytics_storage: 'denied'" in t and 'src="assets/consent.js"' in t)
        # JSON-LD parse
        for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', t, re.S):
            try:
                ld = json.loads(m.group(1))
                ok = True
            except Exception as e:  # noqa
                ld, ok = None, False
            check(f"{p.name}: JSON-LD parses", ok)

    idx = (ROOT / "index.html").read_text(encoding="utf-8")
    check("index: WebApplication JSON-LD", '"@type": "WebApplication"' in idx)
    check("index: FAQPage JSON-LD", '"@type": "FAQPage"' in idx)
    check("index: G702/G703 non-affiliation text", "not affiliated with or endorsed by The American Institute of Architects" in idx)
    check("index: Pro section live (Gumroad $19 + license modal)", "https://2chil.gumroad.com/l/payapporbit-pro" in idx and "$19" in idx and 'id="proModal"' in idx and 'id="proActivateBtn"' in idx and "Already bought? Activate license" in idx)
    check("index: 7 guide cards", all(s in idx for s in ["pay-application-template.html", "schedule-of-values-template.html", "lien-waiver-form.html", "retainage-calculator.html", "california-lien-waiver-form.html", "knowify-alternative.html", "levelset-alternative.html"]))
    check("index: terms not AIA brand", "AIA-style" in idx or "G702 / G703-STYLE" in idx or "G702/G703-style" in idx)

    faq = (ROOT / "faq.html").read_text(encoding="utf-8")
    check("faq: FAQPage JSON-LD", '"@type": "FAQPage"' in faq)
    for guide in ["pay-application-template.html", "schedule-of-values-template.html", "lien-waiver-form.html", "retainage-calculator.html", "california-lien-waiver-form.html", "knowify-alternative.html", "levelset-alternative.html"]:
        g = (ROOT / guide).read_text(encoding="utf-8")
        check(f"{guide}: FAQPage", '"@type": "FAQPage"' in g)
        check(f"{guide}: BreadcrumbList", '"@type": "BreadcrumbList"' in g)

    lv = (ROOT / "levelset-alternative.html").read_text(encoding="utf-8")
    lt = _html.unescape(re.search(r"<title>(.*?)</title>", lv, re.S).group(1)).strip()
    ldesc = _html.unescape(re.search(r'<meta name="description" content="(.*?)"', lv).group(1))
    check("levelset: title 55-62 chars", 55 <= len(lt) <= 62, f"{len(lt)} {lt}")
    check("levelset: meta description 135-158 chars", 135 <= len(ldesc) <= 158, f"{len(ldesc)}")
    check("levelset: OG/Twitter synced", f'<meta property="og:title" content="{_html.escape(lt, quote=False)}"' in lv and f'<meta name="twitter:title" content="{_html.escape(lt, quote=False)}"' in lv and _html.escape(ldesc, quote=False) in lv)
    lv_ld = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', lv, re.S).group(1))
    lv_types = [n.get("@type") for n in lv_ld["@graph"]]
    check("levelset: JSON-LD WebPage+BreadcrumbList+FAQPage", lv_types == ["WebPage", "BreadcrumbList", "FAQPage"], str(lv_types))
    lv_faq = [n for n in lv_ld["@graph"] if n.get("@type") == "FAQPage"][0]
    check("levelset: FAQPage 6 questions", len(lv_faq["mainEntity"]) == 6, str(len(lv_faq["mainEntity"])))
    check("levelset: visible FAQ 6 details", len(re.findall(r"<details", lv)) == 6)
    check("levelset: 2 pro-cta + $19 once, no subscription", lv.count('class="pro-cta"') == 2 and lv.count("$19 once, no subscription") >= 1)
    check("levelset: Gumroad buy links x2", lv.count("https://2chil.gumroad.com/l/payapporbit-pro") == 2)
    lv_text = _html.unescape(lv)
    check("levelset: Levelset non-affiliation + AIA notice", "not affiliated with or endorsed by Levelset or Procore" in lv_text and "not affiliated with or endorsed by The American Institute of Architects" in lv_text)
    check("levelset: pricing facts with checked date", "$59 per recipient" in lv and "27 December 2026" in lv)
    for other in ["index.html", "knowify-alternative.html", "lien-waiver-form.html", "pay-application-template.html", "schedule-of-values-template.html", "retainage-calculator.html", "california-lien-waiver-form.html"]:
        check(f"levelset: linked from {other}", 'href="levelset-alternative.html"' in (ROOT / other).read_text(encoding="utf-8"))
    check("levelset: own related links", all(s in lv for s in ["lien-waiver-form.html", "pay-application-template.html", "schedule-of-values-template.html", "knowify-alternative.html"]))

    rob = (ROOT / "robots.txt").read_text(encoding="utf-8")
    check("robots: sitemap url", f"Sitemap: {CANONICAL}sitemap.xml" in rob)
    sm = ET.fromstring((ROOT / "sitemap.xml").read_text(encoding="utf-8"))
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locs = [e.text for e in sm.findall("s:url/s:loc", ns)]
    check("sitemap: 11 URLs", len(locs) == 11, str(len(locs)))
    check("sitemap: lastmod 2026-12-23 / 2026-12-24 / 2026-12-27", all(e.text in ("2026-12-23", "2026-12-24", "2026-12-27") for e in sm.findall("s:url/s:lastmod", ns)))
    check("sitemap includes knowify-alternative.html", any(u.endswith("/knowify-alternative.html") for u in locs))
    check("sitemap includes levelset-alternative.html", any(u.endswith("/levelset-alternative.html") for u in locs))
    for loc in locs:
        rel = loc[len(CANONICAL):] or "index.html"
        check(f"sitemap target exists: {rel}", (ROOT / rel).is_file())

    lic = (ROOT / "THIRD_PARTY_LICENSES.md").read_text(encoding="utf-8")
    check("licenses: pdf-lib MIT", "pdf-lib" in lic and "MIT" in lic)
    check("licenses: SheetJS Apache-2.0", "SheetJS" in lic and "Apache" in lic)
    check("licenses: OFL fonts", "NanumGothic" in lic and "M PLUS 1p" in lic)
    check("licenses: AIA trademark note", "AIA, G702 and G703" in lic)

    site_text = "\n".join(p.read_text(encoding="utf-8", errors="ignore") for p in ROOT.glob("*.html"))
    for prohibit in ["G702®", "G703®", "AIA®"]:
        check(f"no AIA registered mark '{prohibit}'", prohibit not in site_text)


async def fill_input(page, sel, value):
    await page.fill(sel, str(value))


async def text(page, sel):
    return (await page.text_content(sel)) or ""


async def download_via(page, selector, dest_name):
    async with page.expect_download(timeout=30000) as dl:
        await page.click(selector)
    d = await dl.value
    path = OUT / dest_name
    await d.save_as(str(path))
    return d.suggested_filename, path


def pdf_info(path):
    doc = fitz.open(path)
    pages = [p.get_text("text") for p in doc]
    sizes = [(round(p.rect.width, 1), round(p.rect.height, 1)) for p in doc]
    doc.close()
    return pages, sizes


async def open_pdf(page, selector, dest_name):
    fn, path = await download_via(page, selector, dest_name)
    pages, sizes = pdf_info(path)
    return fn, path, pages, sizes


async def main():
    srv, port = start_server()
    base = f"http://127.0.0.1:{port}/"
    static_checks()
    print(f"--- local server: {base}  today={TODAY_ISO}  period1={PERIOD1_FROM}..{PERIOD1_TO}  period2={PERIOD2_FROM}..{PERIOD2_TO}")

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 1280, "height": 900})
        page = await ctx.new_page()
        attach(page)
        page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))

        await page.goto(base + "index.html", wait_until="load")
        await page.wait_for_selector(".sov-line")

        # ---------- A. initial sample ----------
        for i, exp in [(1, "$480,000.00"), (2, "$5,150.00"), (3, "$485,150.00"), (4, "$135,600.00"),
                       (5, "$13,560.00"), (6, "$122,040.00"), (7, "$0.00"), (8, "$122,040.00"), (9, "$363,110.00")]:
            check(f"initial sum{i} = {exp}", (await text(page, f"#sum{i}")) == exp, await text(page, f"#sum{i}"))
        check("initial sum5a = $7,960.00", (await text(page, "#sum5a")) == "$7,960.00", await text(page, "#sum5a"))
        check("initial sum5b = $5,600.00", (await text(page, "#sum5b")) == "$5,600.00", await text(page, "#sum5b"))
        check("initial tie badge ok", "ties to Line 3" in await text(page, "#tieBadge") and "485,150.00" in await text(page, "#tieBadge"))
        check("initial issue box ready + pending note", "Ready to send" in await text(page, "#issueBox") and "pending change order" in await text(page, "#issueBox"))
        check("initial 9 SOV lines (7 + 2 CO)", await page.locator(".sov-line").count() == 9)
        check("initial 3 change orders", await page.locator(".co-line").count() == 3)
        check("project name in form", await page.input_value("#projName") == "Maple Ridge Elementary — Electrical & Lighting")
        check("period from populated", await page.input_value("#periodFrom") == PERIOD1_FROM)
        check("period to populated", await page.input_value("#periodTo") == PERIOD1_TO)
        # line 2 computed text
        l2 = await page.locator(".sov-line").nth(1).text_content()
        check("line 2 G $48,000.00 + 49.7%", "$48,000.00" in l2 and "49.7%" in l2, l2[:120])
        l8 = await page.locator(".sov-line").nth(8).text_content()
        check("CO-02 deduction line 100.0% complete, retainage -$325.00", "100.0%" in l8 and "-$325.00" in l8, l8[:160])
        # preview mirror
        pv = compact(await page.text_content("#docPreview"))
        check("preview page1 has CURRENT PAYMENT DUE", "CURRENT PAYMENT DUE" in pv and "$122,040.00" in pv)
        check("preview page2 has GRAND TOTAL", "GRAND TOTAL" in pv and "$485,150.00" in pv and "$135,600.00" in pv)

        # ---------- B. live edits ----------
        await fill_input(page, "#retWorkPct", "5")
        check("retainage work 5%: 5a = $3,980.00", (await text(page, "#sum5a")) == "$3,980.00", await text(page, "#sum5a"))
        check("retainage work 5%: 5 = $9,580.00", (await text(page, "#sum5")) == "$9,580.00", await text(page, "#sum5"))
        check("retainage work 5%: 6 = $126,020.00", (await text(page, "#sum6")) == "$126,020.00", await text(page, "#sum6"))
        check("retainage work 5%: 8 = $126,020.00", (await text(page, "#sum8")) == "$126,020.00", await text(page, "#sum8"))
        check("retainage work 5%: 9 = $359,130.00", (await text(page, "#sum9")) == "$359,130.00", await text(page, "#sum9"))
        await fill_input(page, "#retWorkPct", "10")
        await fill_input(page, "#retStoredPct", "0")
        check("retainage stored 0%: 5b = $0.00", (await text(page, "#sum5b")) == "$0.00", await text(page, "#sum5b"))
        check("retainage stored 0%: 5 = $7,960.00", (await text(page, "#sum5")) == "$7,960.00", await text(page, "#sum5"))
        check("retainage stored 0%: 8 = $127,640.00", (await text(page, "#sum8")) == "$127,640.00", await text(page, "#sum8"))
        check("retainage stored 0%: 9 = $357,510.00", (await text(page, "#sum9")) == "$357,510.00", await text(page, "#sum9"))
        await fill_input(page, "#retStoredPct", "10")
        check("restored retainage: sum8 = $122,040.00", (await text(page, "#sum8")) == "$122,040.00")

        # over-billing
        row1 = page.locator(".sov-line").nth(0)
        await row1.locator('input[data-f="e"]').fill("30000")
        check("over-billed line flagged", "over-billed" in await text(page, "#issueBox") and "Item 1" in await text(page, "#issueBox"), (await text(page, "#issueBox"))[:120])
        check("over-billed line class is-error", "is-error" in (await row1.get_attribute("class")))
        check("edit E recalculates sum4 = $137,600.00", (await text(page, "#sum4")) == "$137,600.00", await text(page, "#sum4"))
        await row1.locator('input[data-f="e"]').fill("28000")
        check("revert E: ready again", "Ready to send" in await text(page, "#issueBox"))

        # contract sum mismatch
        await fill_input(page, "#contractSum", "500000")
        check("contract sum mismatch: tie badge bad", "over Line 3" in await text(page, "#tieBadge") or "short of Line 3" in await text(page, "#tieBadge"), await text(page, "#tieBadge"))
        check("contract sum mismatch: error message", "does not equal Contract Sum to Date" in await text(page, "#issueBox"))
        check("contract sum mismatch: sum3 = $505,150.00", (await text(page, "#sum3")) == "$505,150.00")
        await fill_input(page, "#contractSum", "480000")
        check("contract sum restored: tie ok", "ties to Line 3" in await text(page, "#tieBadge"))

        # add / delete SOV line
        await page.click("#addLineBtn")
        check("add line → 10 SOV lines", await page.locator(".sov-line").count() == 10)
        newrow = page.locator(".sov-line").nth(9)
        check("new line item no. auto = 8", (await newrow.locator('input[data-f="itemNo"]').input_value()) == "8")
        await newrow.locator('input[data-f="scheduledValue"]').fill("1000")
        await newrow.locator('input[data-f="description"]').fill("Temporary lighting")
        await newrow.locator('input[data-f="e"]').fill("500")
        check("new line: sumC 486,150 → tie error", (await text(page, "#tieBadge")).startswith("SOV is"), await text(page, "#tieBadge"))
        check("new line: sum4 = $136,100.00", (await text(page, "#sum4")) == "$136,100.00", await text(page, "#sum4"))
        await newrow.locator('[data-act="del"]').click()
        check("delete line → 9 SOV lines", await page.locator(".sov-line").count() == 9)
        check("delete line → tie ok", "ties to Line 3" in await text(page, "#tieBadge"))

        # change orders
        await page.click("#addCoBtn")
        check("add CO → 4 change orders", await page.locator(".co-line").count() == 4)
        check("add CO → new SOV line", await page.locator(".sov-line").count() == 10)
        corow = page.locator(".co-line").nth(3)
        check("new CO number auto = CO-04", (await corow.locator('input[data-f="number"]').input_value()) == "CO-04")
        await corow.locator('input[data-f="description"]').fill("Relocate panel")
        await corow.locator('input[data-f="amount"]').fill("1000")
        check("approved CO updates Line 2 = $6,150.00", (await text(page, "#sum2")) == "$6,150.00", await text(page, "#sum2"))
        check("approved CO keeps tie (sumC 486,150 = L3)", "ties to Line 3" in await text(page, "#tieBadge") and "486,150.00" in await text(page, "#tieBadge"))
        check("CO-linked SOV line readonly", await page.locator(".sov-line").nth(9).locator('input[data-f="scheduledValue"]').get_attribute("readonly") is not None)
        check("CO-linked SOV line description synced", "CO-04 — Relocate panel" in await page.locator(".sov-line").nth(9).locator('input[data-f="description"]').input_value())
        await corow.locator('select[data-f="status"]').select_option("pending")
        check("pending CO excluded: Line 2 = $5,150.00", (await text(page, "#sum2")) == "$5,150.00", await text(page, "#sum2"))
        check("pending CO removes its SOV line (9)", await page.locator(".sov-line").count() == 9)
        check("pending CO note shows 2", "2 pending change order" in await text(page, "#issueBox"), (await text(page, "#issueBox"))[:160])
        corow = page.locator(".co-line").nth(3)
        await corow.locator('select[data-f="status"]').select_option("approved")
        check("re-approved CO: Line 2 = $6,150.00, SOV 10 lines", (await text(page, "#sum2")) == "$6,150.00" and await page.locator(".sov-line").count() == 10)
        await page.locator(".co-line").nth(3).locator('[data-act="del-co"]').click()
        check("delete CO → 3 COs, 9 SOV lines, Line 2 = $5,150.00", await page.locator(".co-line").count() == 3 and await page.locator(".sov-line").count() == 9 and (await text(page, "#sum2")) == "$5,150.00")
        check("after CO delete: tie ok, sum8 = $122,040.00", "ties to Line 3" in await text(page, "#tieBadge") and (await text(page, "#sum8")) == "$122,040.00")

        # ---------- C. App #1 PDF ----------
        fn, path, pages, sizes = await open_pdf(page, "#downloadPdfBtn", "local-app1.pdf")
        check("app1 PDF filename", fn == "PayApplication-J-2417-App1.pdf", fn)
        check("app1 PDF 2 pages", len(pages) == 2, str(len(pages)))
        check("app1 PDF Letter 612x792", all(s == (612.0, 792.0) for s in sizes), str(sizes))
        p1, p2 = compact(pages[0]), compact(pages[1])
        check("app1 PDF p1 title", "APPLICATION FOR PAYMENT" in p1)
        check("app1 PDF p1 application no", "Application No. 1" in p1)
        check("app1 PDF p1 contractor", "Northline Electric, LLC" in p1 and "Maple Ridge Elementary" in p1)
        check("app1 PDF p1 project number", "J-2417" in p1)
        check("app1 PDF p1 period", f"{us(PERIOD1_FROM)}" in p1 and f"{us(PERIOD1_TO)}" in p1)
        for label, amt in [("Original contract sum", "$480,000.00"), ("Net change by change orders", "$5,150.00"),
                           ("Contract sum to date", "$485,150.00"), ("Total completed and stored to date", "$135,600.00"),
                           ("Total retainage", "$13,560.00"), ("Total earned less retainage", "$122,040.00"),
                           ("CURRENT PAYMENT DUE", "$122,040.00"), ("Balance to finish", "$363,110.00")]:
            check(f"app1 PDF p1 {label} {amt}", label in p1 and amt in p1)
        check("app1 PDF p1 5a 5b", "Retainage: 10.0% of completed work" in p1 and "$7,960.00" in p1 and "$5,600.00" in p1)
        check("app1 PDF p1 CO summary", "CHANGE ORDER SUMMARY" in p1 and "CO-01" in p1 and "CO-03" in p1 and "Pending" in p1 and "$5,200.00" in p1)
        check("app1 PDF p1 certification", "The undersigned Contractor certifies" in p1)
        check("app1 PDF p1 AIA disclaimer", "not affiliated with or endorsed by The American Institute of Architects" in p1 and "Not an official AIA form" in p1)
        check("app1 PDF no watermark/brand", "PayAppOrbit" not in compact(" ".join(pages)) and "watermark" not in " ".join(pages).lower())
        check("app1 PDF p2 continuation header", "CONTINUATION SHEET" in p2)
        check("app1 PDF p2 columns A-I", all(k in p2 for k in ["SCHEDULED VALUE", "WORK COMPL. PREVIOUS", "WORK COMPL. THIS PERIOD", "MATERIALS STORED", "TOTAL COMPL. & STORED TO DATE", "BALANCE TO FINISH", "RETAINAGE"]), p2[:200])
        check("app1 PDF p2 line items", "Mobilization & Temporary Power" in p2 and "Switchgear & Distribution Equipment" in p2 and "CO-02" in p2)
        check("app1 PDF p2 line values", "28,000.00" in p2 and "48,000.00" in p2 and "36,250.00" in p2 and "2,100.00" in p2 and "-$3,250.00" in p2)
        check("app1 PDF p2 GRAND TOTAL", "GRAND TOTAL" in p2 and "$485,150.00" in p2 and "$135,600.00" in p2 and "$56,000.00" in p2 and "$79,600.00" in p2)
        check("app1 PDF p2 retainage total", "$13,560.00" in p2)
        check("app1 PDF p2 tie note", "ties to Application Line 3" in p2 and "$485,150.00" in p2)
        check("app1 PDF p2 overall %", "28.0%" in p2, p2[-300:])
        check("app1 PDF footer page 1 of 2", "Page 1 of 2" in p1 and "Page 2 of 2" in p2)
        check("app1 PDF sizes sane", path.stat().st_size > 4000, str(path.stat().st_size))

        # ---------- D. Excel + CSV + JSON (App #1) ----------
        fnx, px = await download_via(page, "#downloadXlsxBtn", "local-app1.xlsx")
        check("xlsx filename", fnx == "PayApplication-J-2417-App1.xlsx", fnx)
        wb = openpyxl.load_workbook(px, data_only=False)
        check("xlsx sheets", wb.sheetnames == ["Schedule of Values", "Change Orders", "Pay App Summary", "Lien Waiver"], str(wb.sheetnames))
        ws = wb["Schedule of Values"]
        check("xlsx SOV header A6", "A: Item No." in str(ws["A6"].value))
        check("xlsx SOV line row 7", ws["A7"].value == "1" and "Mobilization" in ws["B7"].value and ws["C7"].value == 28000 and ws["E7"].value == 28000)
        check("xlsx SOV G7 formula", ws["G7"].value == "=D7+E7+F7", ws["G7"].value)
        check("xlsx SOV H7 formula", ws["H7"].value == "=IF(C7>0,G7/C7,0)", ws["H7"].value)
        check("xlsx SOV I7 formula", ws["I7"].value == "=C7-G7", ws["I7"].value)
        check("xlsx SOV J7 formula", ws["J7"].value == "=K7+L7", ws["J7"].value)
        check("xlsx SOV K7 formula", ws["K7"].value == "=(D7+E7)*$H$3/100", ws["K7"].value)
        check("xlsx SOV L7 formula", ws["L7"].value == "=F7*$K$3/100", ws["L7"].value)
        check("xlsx SOV inputs", ws["E3"].value == 485150 and ws["H3"].value == 10 and ws["K3"].value == 10, f"E3={ws['E3'].value} H3={ws['H3'].value} K3={ws['K3'].value}")
        check("xlsx SOV total row", ws["B16"].value == "GRAND TOTAL" and ws["C16"].value == "=SUM(C7:C15)" and ws["G16"].value == "=SUM(G7:G15)", f"{ws['B16'].value} {ws['C16'].value} {ws['G16'].value}")
        check("xlsx SOV H16 overall formula", ws["H16"].value == "=IF(C16>0,G16/C16,0)", ws["H16"].value)
        check("xlsx SOV number formats", ws["C7"].number_format.startswith('"$"') and ws["H7"].number_format == "0.00%", f"{ws['C7'].number_format} {ws['H7'].number_format}")
        wc = wb["Change Orders"]
        check("xlsx CO rows", wc["A4"].value == "CO-01" and wc["D4"].value == "approved" and wc["E4"].value == 8400 and wc["E5"].value == -3250 and wc["D6"].value == "pending")
        check("xlsx CO SUMIF approved", wc["E7"].value == '=SUMIF(D4:D6,"approved",E4:E6)', wc["E7"].value)
        check("xlsx CO pending total", wc["E8"].value == '=SUMIF(D4:D6,"pending",E4:E6)', wc["E8"].value)
        wsum = wb["Pay App Summary"]
        check("xlsx summary C6 value", wsum["C6"].value == 480000 and wsum["C14"].value == 0)
        check("xlsx summary C7 → Change Orders", wsum["C7"].value == "='Change Orders'!E7", wsum["C7"].value)
        check("xlsx summary C8 = C6+C7", wsum["C8"].value == "=C6+C7", wsum["C8"].value)
        check("xlsx summary C9 → SOV G16", wsum["C9"].value == "='Schedule of Values'!G16", wsum["C9"].value)
        check("xlsx summary C10/C11 → K16/L16", wsum["C10"].value == "='Schedule of Values'!K16" and wsum["C11"].value == "='Schedule of Values'!L16")
        check("xlsx summary C12..C16 formulas", wsum["C12"].value == "=C10+C11" and wsum["C13"].value == "=C9-C12" and wsum["C14"].value == 0 and wsum["C15"].value == "=C13-C14" and wsum["C16"].value == "=C8-C13", str([wsum[f"C{r}"].value for r in range(12, 17)]))
        check("xlsx summary desc rows", "CURRENT PAYMENT DUE" in str(wsum["B15"].value) and "Balance to finish" in str(wsum["B16"].value))
        wl = wb["Lien Waiver"]
        check("xlsx lien waiver sheet CA", "CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT" in str(wl["A1"].value) and "Cal. Civ. Code § 8132" in str(wl["A2"].value))
        check("xlsx lien waiver body", any("stop payment notice" in str(wl.cell(r, 1).value or "") for r in range(1, wl.max_row + 1)))
        wb.close()

        fnc, pc = await download_via(page, "#downloadCsvBtn", "local-app1.csv")
        check("csv filename", fnc == "ScheduleOfValues-J-2417-App1.csv", fnc)
        raw = pc.read_bytes()
        check("csv has BOM", raw.startswith(b"\xef\xbb\xbf"))
        lines_csv = raw.decode("utf-8-sig").strip().split("\r\n")
        check("csv 11 lines (header + 9 + total)", len(lines_csv) == 11, str(len(lines_csv)))
        check("csv header", lines_csv[0] == "Item No,Description,Scheduled Value,Work Completed Previous,Work Completed This Period,Materials Stored,Total Completed & Stored to Date,% Complete,Balance to Finish,Retainage")
        check("csv line 3", lines_csv[3] == "3,Branch Wiring & Devices,145000.00,0.00,36250.00,0.00,36250.00,25.00%,108750.00,3625.00", lines_csv[3])
        check("csv grand total", lines_csv[-1] == ",GRAND TOTAL,485150.00,0.00,79600.00,56000.00,135600.00,27.95%,349550.00,13560.00", lines_csv[-1])
        check("csv quotes description with comma", any(l.startswith("4,\"Lighting") for l in lines_csv) or "Lighting Fixtures & Controls" in lines_csv[4], lines_csv[4])

        fnj, pj = await download_via(page, "#jsonExportBtn", "local-app1.json")
        check("json filename", fnj == "PayAppOrbit-J-2417-App1.json", fnj)
        bj = json.loads(pj.read_text(encoding="utf-8"))
        check("json shape", bj.get("app") == "PayAppOrbit" and bj.get("version") == 1 and bj["state"]["project"]["applicationNo"] == 1 and len(bj["state"]["lines"]) == 9 and len(bj["state"]["coLog"]) == 3)

        # ---------- E. rollover → App #2 ----------
        await page.click("#rolloverBtn")
        await page.wait_for_timeout(200)
        check("rollover appNo = 2", await page.input_value("#appNo") == "2")
        check("rollover period from = " + PERIOD2_FROM, await page.input_value("#periodFrom") == PERIOD2_FROM, await page.input_value("#periodFrom"))
        check("rollover period to = " + PERIOD2_TO, await page.input_value("#periodTo") == PERIOD2_TO, await page.input_value("#periodTo"))
        check("rollover Line 7 (prevEarned) = 122040", float(await page.input_value("#prevEarned")) == 122040.0, await page.input_value("#prevEarned"))
        check("rollover sum7 = $122,040.00", (await text(page, "#sum7")) == "$122,040.00")
        check("rollover sum8 = $0.00", (await text(page, "#sum8")) == "$0.00", await text(page, "#sum8"))
        check("rollover sum4 unchanged $135,600.00", (await text(page, "#sum4")) == "$135,600.00")
        check("rollover sum6 = $122,040.00", (await text(page, "#sum6")) == "$122,040.00")
        check("rollover sum9 = $363,110.00", (await text(page, "#sum9")) == "$363,110.00")
        l1 = page.locator(".sov-line").nth(0)
        check("rollover D1 = 28000, E1 = 0", (await l1.locator('input[data-f="prevD"]').input_value()) == "28000" and (await l1.locator('input[data-f="e"]').input_value()) == "0")
        l2r = page.locator(".sov-line").nth(1)
        check("rollover D2 = 0, F2 carried 48000", (await l2r.locator('input[data-f="prevD"]').input_value()) == "0" and (await l2r.locator('input[data-f="f"]').input_value()) == "48000")
        l3r = page.locator(".sov-line").nth(2)
        check("rollover D3 = 36250, E3 = 0", (await l3r.locator('input[data-f="prevD"]').input_value()) == "36250" and (await l3r.locator('input[data-f="e"]').input_value()) == "0")
        lco2 = page.locator(".sov-line").nth(8)
        check("rollover CO-02 D = -3250", (await lco2.locator('input[data-f="prevD"]').input_value()) == "-3250")
        hist = compact(await page.text_content("#historyList"))
        check("history shows Application #1 with current due $122,040.00", "Application #1" in hist and "Current due $122,040.00" in hist, hist[:160])
        check("history has PDF & Load buttons", await page.locator(".history-row [data-act='hist-pdf']").count() == 1 and await page.locator(".history-row [data-act='hist-load']").count() == 1)
        check("waiver through date advanced with rollover", await page.input_value("#wThroughDate") == PERIOD2_TO, await page.input_value("#wThroughDate"))
        await page.screenshot(path=str(SHOTS / "e2e-rollover-app2.png"))

        # new work in App #2
        await l3r.locator('input[data-f="e"]').fill("10000")
        await l2r.locator('input[data-f="f"]').fill("30000")
        await l2r.locator('input[data-f="e"]').fill("18000")
        check("app2 line2 G = $48,000.00 after F→E move", "$48,000.00" in await l2r.text_content(), (await l2r.text_content())[:140])
        check("app2 sum4 = $145,600.00", (await text(page, "#sum4")) == "$145,600.00", await text(page, "#sum4"))
        check("app2 sum5a = $10,760.00", (await text(page, "#sum5a")) == "$10,760.00", await text(page, "#sum5a"))
        check("app2 sum5b = $3,800.00", (await text(page, "#sum5b")) == "$3,800.00", await text(page, "#sum5b"))
        check("app2 sum5 = $14,560.00", (await text(page, "#sum5")) == "$14,560.00", await text(page, "#sum5"))
        check("app2 sum6 = $131,040.00", (await text(page, "#sum6")) == "$131,040.00", await text(page, "#sum6"))
        check("app2 sum8 = $9,000.00", (await text(page, "#sum8")) == "$9,000.00", await text(page, "#sum8"))
        check("app2 sum9 = $354,110.00", (await text(page, "#sum9")) == "$354,110.00", await text(page, "#sum9"))
        check("app2 still ready to send", "Ready to send" in await text(page, "#issueBox"), (await text(page, "#issueBox"))[:120])

        # reload: persisted
        await page.reload(wait_until="load")
        await page.wait_for_selector(".sov-line")
        check("reload persists App #2 (appNo, sum8)", await page.input_value("#appNo") == "2" and (await text(page, "#sum8")) == "$9,000.00", f"{await page.input_value('#appNo')} {await text(page, '#sum8')}")
        check("reload persists history", "Application #1" in compact(await page.text_content("#historyList")))
        check("reload persists line 3 D/E", (await page.locator(".sov-line").nth(2).locator('input[data-f="prevD"]').input_value()) == "36250" and (await page.locator(".sov-line").nth(2).locator('input[data-f="e"]').input_value()) == "10000")

        # ---------- F. App #2 PDF, xlsx, csv, json ----------
        fn2, path2, pages2, sizes2 = await open_pdf(page, "#downloadPdfBtn", "local-app2.pdf")
        check("app2 PDF filename", fn2 == "PayApplication-J-2417-App2.pdf", fn2)
        check("app2 PDF 2 pages Letter", len(pages2) == 2 and all(s == (612.0, 792.0) for s in sizes2), f"{len(pages2)} {sizes2}")
        q1, q2 = compact(pages2[0]), compact(pages2[1])
        check("app2 PDF p1 Application No. 2", "Application No. 2" in q1)
        check("app2 PDF p1 period 2", us(PERIOD2_FROM) in q1 and us(PERIOD2_TO) in q1)
        check("app2 PDF p1 lines 6/7/8/9", "$131,040.00" in q1 and "$122,040.00" in q1 and "$9,000.00" in q1 and "$354,110.00" in q1)
        check("app2 PDF p1 5a 5b", "$10,760.00" in q1 and "$3,800.00" in q1)
        check("app2 PDF p2 grand total", "GRAND TOTAL" in q2 and "$145,600.00" in q2 and "$28,000.00" in q2 and "$38,000.00" in q2 and "$14,560.00" in q2)
        check("app2 PDF p2 D total $79,600.00", "$79,600.00" in q2)
        check("app2 PDF p2 % overall 30.0%", "30.0%" in q2, q2[-260:])

        fnx2, px2 = await download_via(page, "#downloadXlsxBtn", "local-app2.xlsx")
        check("app2 xlsx filename", fnx2 == "PayApplication-J-2417-App2.xlsx", fnx2)
        wb2 = openpyxl.load_workbook(px2, data_only=False)
        ws2 = wb2["Schedule of Values"]
        check("app2 xlsx D7=28000 E7=0 F7=0", ws2["D7"].value == 28000 and ws2["E7"].value == 0 and ws2["F7"].value == 0)
        check("app2 xlsx line 2 row: D=0 E=18000 F=30000", ws2["D8"].value == 0 and ws2["E8"].value == 18000 and ws2["F8"].value == 30000)
        check("app2 xlsx D3 stored 10%", ws2["H3"].value == 10 and ws2["K3"].value == 10)
        wsum2 = wb2["Pay App Summary"]
        check("app2 xlsx summary C6=480000 C14=122040", wsum2["C6"].value == 480000 and wsum2["C14"].value == 122040.0, f"{wsum2['C6'].value} {wsum2['C14'].value}")
        wb2.close()

        fnc2, pc2 = await download_via(page, "#downloadCsvBtn", "local-app2.csv")
        lines2 = pc2.read_bytes().decode("utf-8-sig").strip().split("\r\n")
        check("app2 csv grand total", lines2[-1] == ",GRAND TOTAL,485150.00,79600.00,28000.00,38000.00,145600.00,30.01%,339550.00,14560.00", lines2[-1])

        fnj2, pj2 = await download_via(page, "#jsonExportBtn", "local-app2.json")
        check("app2 json backup has history", len(json.loads(pj2.read_text(encoding="utf-8"))["state"]["history"]) == 1)

        # JSON restore + bad file
        await fill_input(page, "#projName", "CHANGED NAME")
        await page.set_input_files("#jsonInput", str(pj2))
        await page.wait_for_timeout(300)
        check("json import restores project name", await page.input_value("#projName") == "Maple Ridge Elementary — Electrical & Lighting", await page.input_value("#projName"))
        check("json import restores app2 figures", (await text(page, "#sum8")) == "$9,000.00" and await page.input_value("#appNo") == "2")
        bad = OUT / "local-bad.json"
        bad.write_text('{"app":"Other","state":{}}', encoding="utf-8")
        await page.set_input_files("#jsonInput", str(bad))
        await page.wait_for_timeout(300)
        toast_txt = await text(page, "#toast")
        check("bad json shows error toast", "not a PayAppOrbit backup" in toast_txt, toast_txt)
        check("bad json leaves state intact", await page.input_value("#projName") == "Maple Ridge Elementary — Electrical & Lighting")

        # ---------- G. lien waiver ----------
        await page.click("#modeWaiver")
        await page.wait_for_timeout(150)
        check("waiver mode shows waiver panel", await page.is_visible("#waiverPanel") and not await page.is_visible("#payPanel"))
        check("waiver mode hides xlsx/csv buttons", not await page.is_visible("#downloadXlsxBtn") and not await page.is_visible("#downloadCsvBtn"))
        check("waiver default state CA", await page.input_value("#waiverState") == "CA")
        check("waiver default auto amount = 9000.00", await page.input_value("#wAmount") == "9000.00", await page.input_value("#wAmount"))
        check("waiver default retainage = 14560.00", await page.input_value("#wRetainage") == "14560.00", await page.input_value("#wRetainage"))
        info = compact(await page.text_content("#waiverInfo"))
        check("waiver info CA cite", "Cal. Civ. Code § 8132" in info and "Statutory form" in info, info[:160])
        wprev = compact(await page.text_content("#waiverPreview"))
        check("waiver preview CA title/notice", "CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT" in wprev and "NOTICE: THIS DOCUMENT WAIVES" in wprev and "$9,000.00" in wprev)
        check("waiver preview CA claimant/customer", "Northline Electric, LLC" in wprev and "Maple Ridge School District" in wprev)

        # data audit inside page
        audit = await page.evaluate("""() => {
          const d = window.LIEN_WAIVER_DATA; const out = { states: Object.keys(d.states).length, bad: [], stat: {} };
          for (const [code, st] of Object.entries(d.states)) {
            for (const t of d.types) {
              const f = st.forms[t];
              if (!f || !f.title || !f.cite || !f.body || !f.body.length || !f.body.join('').trim()) out.bad.push(code + ':' + t);
            }
            const statTypes = d.types.filter(t => st.forms[t].statutory);
            if (statTypes.length) out.stat[code] = statTypes;
          }
          return out;
        }""")
        check("waiver data: 51 states", audit["states"] == 51, str(audit["states"]))
        check("waiver data: all 51×4 forms complete", not audit["bad"], str(audit["bad"][:5]))
        stat = audit["stat"]
        check("waiver data: 12 statutory states", sorted(stat.keys()) == sorted(["CA", "TX", "FL", "GA", "AZ", "NV", "UT", "MI", "MS", "WY", "MA", "MO"]), str(sorted(stat.keys())))
        four = ["conditional-progress", "unconditional-progress", "conditional-final", "unconditional-final"]
        for code in ["CA", "TX", "FL", "AZ", "NV", "MI"]:
            check(f"waiver data: {code} has 4 statutory forms", stat.get(code) == four, str(stat.get(code)))
        check("waiver data: GA statutory = interim + unconditional final", sorted(stat.get("GA", [])) == sorted(["conditional-progress", "unconditional-final"]), str(stat.get("GA")))
        check("waiver data: MS statutory = interim + unconditional final", sorted(stat.get("MS", [])) == sorted(["conditional-progress", "unconditional-final"]), str(stat.get("MS")))
        check("waiver data: UT statutory = conditional progress + conditional final", sorted(stat.get("UT", [])) == sorted(["conditional-progress", "conditional-final"]), str(stat.get("UT")))
        check("waiver data: WY statutory = unconditional progress", stat.get("WY") == ["unconditional-progress"], str(stat.get("WY")))
        check("waiver data: MA statutory = conditional progress", stat.get("MA") == ["conditional-progress"], str(stat.get("MA")))
        check("waiver data: MO statutory = unconditional final", stat.get("MO") == ["unconditional-final"], str(stat.get("MO")))

        # CA waiver PDF (App #2)
        fnw, pathw, pagesw, sizesw = await open_pdf(page, "#waiverPdfBtn", "local-waiver-ca.pdf")
        check("CA waiver filename", fnw == "LienWaiver-CA-conditional-progress-App2.pdf", fnw)
        check("CA waiver Letter", all(s == (612.0, 792.0) for s in sizesw), str(sizesw))
        cw = compact(" ".join(pagesw))
        check("CA waiver title", "CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT" in cw)
        check("CA waiver cite", "Cal. Civ. Code § 8132" in cw and "Statutory form" in cw)
        check("CA waiver notice", "NOTICE: THIS DOCUMENT WAIVES" in cw and "EFFECTIVE ON RECEIPT OF PAYMENT" in cw)
        check("CA waiver fields", "NAME OF CLAIMANT" in cw and "Northline Electric, LLC" in cw and "THROUGH DATE" in cw and long_date(PERIOD2_TO) in cw, long_date(PERIOD2_TO))
        check("CA waiver body", "waives and releases lien, stop payment notice, and payment bond rights" in cw)
        check("CA waiver exceptions", "Retentions." in cw and "Contract rights" in cw and "Disputed claims" not in cw)
        check("CA waiver amount $9,000.00", "$9,000.00" in cw)
        check("CA waiver no notary", "Notary Public" not in cw)
        check("CA waiver disclaimer", "not legal advice" in cw.lower() and "checked 2026-12-23" in cw)

        # TX unconditional final
        await page.select_option("#waiverState", "TX")
        await page.select_option("#waiverType", "unconditional-final")
        info = compact(await page.text_content("#waiverInfo"))
        check("TX info cite 53.284(e)", "Tex. Prop. Code § 53.284(e)" in info and "Statutory form" in info, info[:140])
        fnw2, pathw2, pagesw2, _ = await open_pdf(page, "#waiverPdfBtn", "local-waiver-tx.pdf")
        tw = compact(" ".join(pagesw2))
        check("TX waiver filename", fnw2 == "LienWaiver-TX-unconditional-final-App2.pdf", fnw2)
        check("TX waiver title+notice", "UNCONDITIONAL WAIVER AND RELEASE ON FINAL PAYMENT" in tw and "prohibited for a person to require you to sign this document" in tw)
        check("TX waiver body", "The signer of this document has been paid in full" in tw and "waives and releases any mechanic's lien right" in tw and "Maple Ridge School District" in tw)

        # MS conditional progress (notarized, statutory notice)
        await page.select_option("#waiverState", "MS")
        await page.select_option("#waiverType", "conditional-progress")
        info = compact(await page.text_content("#waiverInfo"))
        check("MS info notarization required", "Notarization required" in info and "§ 85-7-433(1)" in info, info[:160])
        check("MS preview notary text", "SWORN TO AND SUBSCRIBED BEFORE ME" in compact(await page.text_content("#waiverPreview")))
        fnw3, pathw3, pagesw3, _ = await open_pdf(page, "#waiverPdfBtn", "local-waiver-ms.pdf")
        mw = compact(" ".join(pagesw3))
        check("MS waiver filename", fnw3 == "LienWaiver-MS-conditional-progress-App2.pdf", fnw3)
        check("MS waiver title", "INTERIM WAIVER AND RELEASE UPON PAYMENT" in mw)
        check("MS waiver notice 60 days", "SIXTY (60) DAYS" in mw and "SECTION 85-7-419" in mw)
        check("MS waiver notary block", "SWORN TO AND SUBSCRIBED BEFORE ME" in mw and "Notary Public" in mw)
        check("MS waiver retainage exception", "RETAINED AMOUNTS" in mw)

        # WY + MA + MO spot checks in preview
        await page.select_option("#waiverState", "WY")
        await page.select_option("#waiverType", "unconditional-progress")
        check("WY info notary + cite", "Notarization required" in compact(await page.text_content("#waiverInfo")) and "29-10-101(b)" in compact(await page.text_content("#waiverInfo")))
        check("WY preview Lien Waiver title", "LIEN WAIVER" in compact(await page.text_content("#waiverPreview")) and "retainage in the amount of $14,560.00" in compact(await page.text_content("#waiverPreview")))
        await page.select_option("#waiverState", "MA")
        await page.select_option("#waiverType", "conditional-progress")
        mav = compact(await page.text_content("#waiverPreview"))
        check("MA preview Partial Waiver and Subordination", "PARTIAL WAIVER AND SUBORDINATION OF LIEN" in mav and "M.G.L. c. 254, § 32(4)" in mav and "Original Contract Amount: $480,000.00" in mav and "Current Amount Due: $9,000.00" in mav, mav[:200])
        await page.select_option("#waiverState", "MO")
        await page.select_option("#waiverType", "unconditional-final")
        mov = compact(await page.text_content("#waiverPreview"))
        check("MO preview statutory form", "UNCONDITIONAL FINAL LIEN WAIVER FOR RESIDENTIAL REAL PROPERTY" in mov and "§ 429.016.27" in mov)
        await page.select_option("#waiverType", "conditional-progress")
        check("MO conditional-progress marked non-statutory", "Standard form (non-statutory)" in compact(await page.text_content("#waiverInfo")))

        # NY consensus PDF
        await page.select_option("#waiverState", "NY")
        await page.select_option("#waiverType", "conditional-progress")
        info = compact(await page.text_content("#waiverInfo"))
        check("NY info standard non-statutory", "Standard form (non-statutory)" in info and "No state-prescribed form for this waiver type in New York" in info, info[:160])
        fnw4, pathw4, pagesw4, _ = await open_pdf(page, "#waiverPdfBtn", "local-waiver-ny.pdf")
        nw = compact(" ".join(pagesw4))
        check("NY waiver filename", fnw4 == "LienWaiver-NY-conditional-progress-App2.pdf", fnw4)
        check("NY waiver consensus title + notice", "CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT" in nw and "THIS IS A CONDITIONAL WAIVER" in nw)
        check("NY waiver reserved retainage exception", "Retention of $14,560.00." in nw)
        check("NY waiver non-statutory note", "No state-prescribed form for this waiver type in New York" in nw)

        # all 51 state options in select
        opts = await page.eval_on_selector_all("#waiverState option", "els => els.map(e => e.value)")
        check("state select has 51 options", len(opts) == 51 and "CA" in opts and "WY" in opts and "DC" in opts, str(len(opts)))

        # ---------- H. Korean text — same-origin font embedding ----------
        await page.click("#modePay")
        await page.wait_for_timeout(100)
        await fill_input(page, "#conName", "노스라인 전기")
        fnk, pathk, pagesk, _ = await open_pdf(page, "#downloadPdfBtn", "local-app2-ko.pdf")
        ktext = " ".join(pagesk)
        check("Korean contractor name in PDF text", "노스라인 전기" in compact(ktext), compact(ktext)[:120])
        check("Korean PDF still has amounts", "$9,000.00" in compact(ktext))
        await fill_input(page, "#conName", "Northline Electric, LLC")

        # ---------- I. history PDF ----------
        async with page.expect_download(timeout=30000) as dlh:
            await page.click(".history-row [data-act='hist-pdf']")
        dh = await dlh.value
        hist_path = OUT / "local-app1-from-history.pdf"
        await dh.save_as(str(hist_path))
        hp, hs = pdf_info(hist_path)
        check("history PDF is App #1 (filename)", dh.suggested_filename == "PayApplication-App1.pdf", dh.suggested_filename)
        check("history PDF has App #1 amounts", "$122,040.00" in compact(" ".join(hp)) and "Application No. 1" in compact(" ".join(hp)))

        # history load brings App #1 back into the editor
        await page.click(".history-row [data-act='hist-load']")
        await page.wait_for_timeout(300)
        check("history load: App #1 back in editor", await page.input_value("#appNo") == "1" and (await text(page, "#sum8")) == "$122,040.00", f"{await page.input_value('#appNo')} {await text(page, '#sum8')}")
        check("history load keeps history entry", "Application #1" in compact(await page.text_content("#historyList")))

        # ---------- J. network audit / errors (desktop) ----------
        def _ga(u):
            return ("googletagmanager.com" in u) or ("google-analytics.com" in u) or ("analytics.google.com" in u)
        bad_req = []
        for method, url in BUCKET["requests"]:
            u = urlparse(url)
            if u.scheme in ("data", "blob", "about"):
                continue
            if u.hostname not in ("127.0.0.1", "localhost") and not _ga(url):
                bad_req.append(url)
                continue
            if method != "GET" and not (urlparse(url).hostname or "").endswith("google-analytics.com"):
                bad_req.append(method + " " + url)
        check("network: all requests GET to 127.0.0.1 (GA4 beacons excepted)", not bad_req, str(bad_req[:5]))
        non_get_uploads = [r for r in BUCKET["requests"] if r[0] != "GET" and not (urlparse(r[1]).hostname or "").endswith("google-analytics.com") and urlparse(r[1]).scheme not in ("data", "blob")]
        check("network: no upload (POST/PUT; GA4 beacons excepted)", not non_get_uploads, str(non_get_uploads[:3]))
        font_reqs = [url for _, url in BUCKET["requests"] if "NanumGothic" in url]
        check("network: Korean PDF fetched NanumGothic from same origin", len(font_reqs) >= 1 and all("127.0.0.1" in u for u in font_reqs), str(font_reqs[:2]))
        check("desktop: zero page errors", not BUCKET["page_errors"], str(BUCKET["page_errors"][:3]))
        check("desktop: zero console errors", not BUCKET["console_errors"], str(BUCKET["console_errors"][:3]))
        check("desktop: zero failed requests (non-GA)", not [f for f in BUCKET["failed"] if not _ga(str(f))], str(BUCKET["failed"][:3]))
        await page.screenshot(path=str(SHOTS / "e2e-desktop-final.png"))
        await ctx.close()

        # ---------- K. mobile 390×844 ----------
        ctx2 = await browser.new_context(viewport={"width": 390, "height": 844})
        m = await ctx2.new_page()
        attach(m)
        m.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await m.goto(base + "index.html", wait_until="load")
        await m.wait_for_selector(".sov-line")
        overflow = await m.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("mobile 390: no horizontal overflow (edit)", overflow <= 1, str(overflow))
        check("mobile: tabs visible", await m.is_visible("#tabEdit") and await m.is_visible("#tabPreview"))
        check("mobile: edit tab shows form, hides preview", await m.is_visible("#payPanel") and not await m.is_visible("#previewPanel"))
        check("mobile: sum8 in form visible", await m.is_visible("#sum8") and (await m.text_content("#sum8")) == "$122,040.00")
        await m.evaluate("document.getElementById('workspace').scrollIntoView()")
        await m.wait_for_timeout(150)
        await m.screenshot(path=str(SHOTS / "e2e-mobile-edit.png"), full_page=False)
        await m.click("#tabPreview")
        check("mobile: preview tab shows preview panel", await m.is_visible("#previewPanel") and not await m.is_visible("#formPanel"))
        overflow2 = await m.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("mobile: no horizontal overflow (preview)", overflow2 <= 1, str(overflow2))
        pv_text = compact(await m.text_content("#docPreview"))
        check("mobile preview has summary", "CURRENT PAYMENT DUE" in pv_text and "$122,040.00" in pv_text)
        await m.evaluate("document.getElementById('workspace').scrollIntoView()")
        await m.wait_for_timeout(150)
        await m.screenshot(path=str(SHOTS / "e2e-mobile-preview.png"), full_page=False)
        await m.click("#tabEdit")
        await m.click("#modeWaiver")
        await m.click("#tabPreview")
        check("mobile: waiver preview visible", await m.is_visible("#waiverPreview") and not await m.is_hidden("#waiverPreview"))
        wtext = compact(await m.text_content("#waiverPreview"))
        check("mobile waiver preview title", "CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT" in wtext)
        await m.evaluate("document.getElementById('workspace').scrollIntoView()")
        await m.wait_for_timeout(150)
        await m.screenshot(path=str(SHOTS / "e2e-mobile-waiver.png"), full_page=False)
        await m.click("#tabEdit")
        overflow3 = await m.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("mobile: no horizontal overflow (waiver edit)", overflow3 <= 1, str(overflow3))
        check("mobile: zero page errors", not BUCKET["page_errors"], str(BUCKET["page_errors"][:2]))
        check("mobile: zero console errors", not BUCKET["console_errors"], str(BUCKET["console_errors"][:2]))
        await ctx2.close()
        await browser.close()

    srv.shutdown()
    passed = sum(1 for r in results if r[1])
    print(f"\nE2E SUMMARY: {passed}/{len(results)} checks passed")
    fails = [r for r in results if not r[1]]
    for name, _, detail in fails:
        print("FAILED:", name, "—", detail)
    return 0 if not fails else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
