#!/usr/bin/env python3
"""Live E2E test for PayAppOrbit on GitHub Pages (https://payapporbit.runlocaltools.com/).

Runs the real UI against the deployed site in headless Chromium:
  * HTTP 200 for pages, sitemap, robots, og-image, assets
  * initial sample application Lines 1–9, retainage 5a/5b, tie badge, validation
  * live edits (retainage %, contract-sum mismatch, add/delete SOV line, change orders)
  * PDF download + PyMuPDF re-parse (Letter, 2 pages, values, continuation sheet)
  * rollover to App #2 and new-period billing math; App #2 PDF
  * Excel workbook formulas (openpyxl) and CSV
  * lien waiver mode: CA statutory preview + PDF, TX, MS notarized, NY consensus, 51 states
  * mobile 390×844: no horizontal overflow, tabs
  * network audit: all requests GET to payapporbit.runlocaltools.com only (no upload, no external script)
  * zero page / console errors

Run:
    FONTCONFIG_FILE=/workspace/work/ocr-tool/tests_dev/fonts.conf \
    LD_LIBRARY_PATH=/workspace/.tmp/sysroot/usr/lib/x86_64-linux-gnu \
    python3 tests/test_live.py
"""
import asyncio
import pathlib
import re
import sys
import urllib.request
import warnings
from urllib.parse import urlparse

warnings.filterwarnings("ignore")
import fitz
import openpyxl
from playwright.async_api import async_playwright

BASE = "https://payapporbit.runlocaltools.com/"
SITE = pathlib.Path(__file__).resolve().parent.parent
SHOTS = SITE.parent / "screenshots"
OUT = SITE.parent / "test-output"
SHOTS.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

results = []
BUCKET = {"requests": [], "page_errors": [], "console_errors": [], "failed": []}


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""), flush=True)


def compact(t):
    return re.sub(r"\s+", " ", t or "")


def http_status(url):
    req = urllib.request.Request(url, headers={"User-Agent": "PayAppOrbit-live-test"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read()
    except Exception as e:  # noqa
        return 0, str(e).encode()


def attach(page):
    page.on("pageerror", lambda e: BUCKET["page_errors"].append(str(e)))
    page.on("console", lambda m: BUCKET["console_errors"].append(m.text) if m.type == "error" else None)
    page.on("requestfailed", lambda r: BUCKET["failed"].append(r.url))
    page.on("request", lambda r: BUCKET["requests"].append((r.method, r.url)))


async def text(page, sel):
    return (await page.text_content(sel)) or ""


async def download_via(page, selector, dest_name):
    async with page.expect_download(timeout=45000) as dl:
        await page.click(selector)
    d = await dl.value
    path = OUT / dest_name
    await d.save_as(str(path))
    return d.suggested_filename, path


def pdf_pages(path):
    doc = fitz.open(path)
    pages = [p.get_text("text") for p in doc]
    sizes = [(round(p.rect.width, 1), round(p.rect.height, 1)) for p in doc]
    doc.close()
    return pages, sizes


async def main():
    for rel in ["", "faq.html", "about.html", "privacy.html", "pay-application-template.html",
                "schedule-of-values-template.html", "lien-waiver-form.html", "retainage-calculator.html",
                "california-lien-waiver-form.html", "knowify-alternative.html", "levelset-alternative.html", "sitemap.xml", "robots.txt", "assets/consent.js",
                "assets/app.js", "assets/lienwaivers.js", "assets/style.css", "assets/og-image.png",
                "assets/vendor/pdf-lib.min.js", "assets/vendor/xlsx.full.min.js", "THIRD_PARTY_LICENSES.md"]:
        st, _ = http_status(BASE + rel)
        check(f"HTTP 200: /{rel}", st == 200, str(st))
    st, sm = http_status(BASE + "sitemap.xml")
    check("live sitemap has 11 URLs", st == 200 and sm.count(b"<loc>") == 11, str(sm.count(b"<loc>")))
    check("live sitemap includes knowify-alternative.html", b"knowify-alternative.html" in sm)
    check("live sitemap includes levelset-alternative.html", b"levelset-alternative.html" in sm)

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 1280, "height": 900})
        page = await ctx.new_page()
        attach(page)
        page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await page.goto(BASE, wait_until="load")
        await page.wait_for_selector(".sov-line")
        await page.wait_for_timeout(400)

        check("live title", "PayAppOrbit" in (await page.title()), await page.title())
        canon = await page.get_attribute('link[rel="canonical"]', "href")
        check("live canonical", canon == BASE, str(canon))
        for i, exp in [(1, "$480,000.00"), (2, "$5,150.00"), (3, "$485,150.00"), (4, "$135,600.00"),
                       (5, "$13,560.00"), (6, "$122,040.00"), (7, "$0.00"), (8, "$122,040.00"), (9, "$363,110.00")]:
            got = await text(page, f"#sum{i}")
            check(f"live sum{i} = {exp}", got == exp, got)
        check("live 5a/5b", (await text(page, "#sum5a")) == "$7,960.00" and (await text(page, "#sum5b")) == "$5,600.00")
        check("live tie ok", "ties to Line 3" in await text(page, "#tieBadge"))
        check("live 9 SOV lines", await page.locator(".sov-line").count() == 9)
        check("live ready + pending note", "Ready to send" in await text(page, "#issueBox") and "pending change order" in await text(page, "#issueBox"))

        # edits
        await page.fill("#retWorkPct", "5")
        check("live retainage 5% → 5a $3,980.00", (await text(page, "#sum5a")) == "$3,980.00")
        await page.fill("#retWorkPct", "10")
        await page.fill("#contractSum", "500000")
        check("live contract-sum mismatch flagged", "does not equal Contract Sum to Date" in await text(page, "#issueBox") and "SOV is" in await text(page, "#tieBadge"))
        await page.fill("#contractSum", "480000")
        check("live tie restored", "ties to Line 3" in await text(page, "#tieBadge"))
        await page.click("#addLineBtn")
        check("live add line", await page.locator(".sov-line").count() == 10)
        await page.locator(".sov-line").nth(9).locator('[data-act="del"]').click()
        check("live delete line", await page.locator(".sov-line").count() == 9)
        await page.click("#addCoBtn")
        corow = page.locator(".co-line").nth(3)
        await corow.locator('input[data-f="description"]').fill("Relocate panel")
        await corow.locator('input[data-f="amount"]').fill("1000")
        check("live CO approved → Line 2 $6,150.00 + tie", (await text(page, "#sum2")) == "$6,150.00" and "ties to Line 3" in await text(page, "#tieBadge"))
        await page.locator(".co-line").nth(3).locator('[data-act="del-co"]').click()
        check("live CO delete → back to baseline", (await text(page, "#sum2")) == "$5,150.00" and (await text(page, "#sum8")) == "$122,040.00")

        # App #1 PDF
        fn, path = await download_via(page, "#downloadPdfBtn", "live-app1.pdf")
        pages, sizes = pdf_pages(path)
        p1, p2 = compact(pages[0]), compact(pages[1])
        check("live app1 PDF filename", fn == "PayApplication-J-2417-App1.pdf", fn)
        check("live app1 PDF 2 pages Letter", len(pages) == 2 and all(s == (612.0, 792.0) for s in sizes), f"{len(pages)} {sizes}")
        check("live app1 PDF summary", "APPLICATION FOR PAYMENT" in p1 and "CURRENT PAYMENT DUE" in p1 and "$122,040.00" in p1 and "$363,110.00" in p1)
        check("live app1 PDF CO summary", "CHANGE ORDER SUMMARY" in p1 and "CO-01" in p1 and "$5,200.00" in p1)
        check("live app1 PDF continuation", "CONTINUATION SHEET" in p2 and "GRAND TOTAL" in p2 and "$485,150.00" in p2 and "$135,600.00" in p2 and "ties to Application Line 3" in p2)
        check("live app1 PDF no watermark/brand", "PayAppOrbit" not in compact(" ".join(pages)))
        check("live app1 PDF AIA disclaimer", "not affiliated with or endorsed by The American Institute of Architects" in p1)

        # xlsx + csv
        fnx, px = await download_via(page, "#downloadXlsxBtn", "live-app1.xlsx")
        wb = openpyxl.load_workbook(px, data_only=False)
        ws = wb["Schedule of Values"]
        check("live xlsx filename/sheets", fnx == "PayApplication-J-2417-App1.xlsx" and wb.sheetnames == ["Schedule of Values", "Change Orders", "Pay App Summary", "Lien Waiver"], str(wb.sheetnames))
        check("live xlsx formulas", ws["G7"].value == "=D7+E7+F7" and ws["H7"].value == "=IF(C7>0,G7/C7,0)" and ws["I7"].value == "=C7-G7" and ws["L7"].value == "=F7*$K$3/100")
        check("live xlsx totals", ws["B16"].value == "GRAND TOTAL" and ws["C16"].value == "=SUM(C7:C15)" and wb["Change Orders"]["E7"].value == '=SUMIF(D4:D6,"approved",E4:E6)')
        check("live xlsx summary links", wb["Pay App Summary"]["C9"].value == "='Schedule of Values'!G16" and wb["Pay App Summary"]["C15"].value == "=C13-C14")
        wb.close()
        fnc, pc = await download_via(page, "#downloadCsvBtn", "live-app1.csv")
        rows = pc.read_bytes().decode("utf-8-sig").strip().split("\r\n")
        check("live csv rows", fnc == "ScheduleOfValues-J-2417-App1.csv" and len(rows) == 11 and rows[-1].startswith(",GRAND TOTAL,485150.00"), rows[-1] if rows else "")

        # rollover + App #2
        await page.click("#rolloverBtn")
        await page.wait_for_timeout(300)
        check("live rollover appNo 2", await page.input_value("#appNo") == "2")
        check("live rollover Line 7 $122,040.00, due $0.00", (await text(page, "#sum7")) == "$122,040.00" and (await text(page, "#sum8")) == "$0.00")
        check("live history archived", "Application #1" in compact(await page.text_content("#historyList")))
        await page.locator(".sov-line").nth(2).locator('input[data-f="e"]').fill("10000")
        await page.locator(".sov-line").nth(1).locator('input[data-f="f"]').fill("30000")
        await page.locator(".sov-line").nth(1).locator('input[data-f="e"]').fill("18000")
        check("live App #2 new work → due $9,000.00", (await text(page, "#sum8")) == "$9,000.00" and (await text(page, "#sum4")) == "$145,600.00" and (await text(page, "#sum9")) == "$354,110.00", f"{await text(page, '#sum8')} {await text(page, '#sum4')} {await text(page, '#sum9')}")
        fn2, path2 = await download_via(page, "#downloadPdfBtn", "live-app2.pdf")
        pages2, _ = pdf_pages(path2)
        q1, q2 = compact(pages2[0]), compact(pages2[1])
        check("live app2 PDF", fn2 == "PayApplication-J-2417-App2.pdf" and "Application No. 2" in q1 and "$9,000.00" in q1 and "$122,040.00" in q1 and "GRAND TOTAL" in q2 and "$145,600.00" in q2 and "$14,560.00" in q2)
        await page.screenshot(path=str(SHOTS / "live-app2.png"))

        # lien waiver
        await page.click("#modeWaiver")
        await page.wait_for_timeout(200)
        check("live waiver CA cite", "Cal. Civ. Code § 8132" in compact(await page.text_content("#waiverInfo")))
        check("live waiver auto amount 9000.00", await page.input_value("#wAmount") == "9000.00", await page.input_value("#wAmount"))
        wprev = compact(await page.text_content("#waiverPreview"))
        check("live waiver preview CA", "CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT" in wprev and "NOTICE: THIS DOCUMENT WAIVES" in wprev and "$9,000.00" in wprev)
        fnw, pathw = await download_via(page, "#waiverPdfBtn", "live-waiver-ca.pdf")
        psw, sz = pdf_pages(pathw)
        cw = compact(" ".join(psw))
        check("live CA waiver PDF", fnw == "LienWaiver-CA-conditional-progress-App2.pdf" and all(s == (612.0, 792.0) for s in sz) and "Cal. Civ. Code § 8132" in cw and "$9,000.00" in cw and "NAME OF CLAIMANT" in cw and "not legal advice" in cw.lower())
        await page.select_option("#waiverState", "TX")
        await page.select_option("#waiverType", "unconditional-final")
        check("live TX waiver", "§ 53.284(e)" in compact(await page.text_content("#waiverInfo")) and "prohibited for a person to require you to sign" in compact(await page.text_content("#waiverPreview")))
        await page.select_option("#waiverState", "MS")
        await page.select_option("#waiverType", "conditional-progress")
        check("live MS notarized waiver", "Notarization required" in compact(await page.text_content("#waiverInfo")) and "SWORN TO AND SUBSCRIBED BEFORE ME" in compact(await page.text_content("#waiverPreview")))
        await page.select_option("#waiverState", "NY")
        await page.select_option("#waiverType", "conditional-progress")
        check("live NY consensus waiver", "Standard form (non-statutory)" in compact(await page.text_content("#waiverInfo")))
        opts = await page.eval_on_selector_all("#waiverState option", "els => els.length")
        check("live 51 states", opts == 51, str(opts))
        await page.screenshot(path=str(SHOTS / "live-waiver.png"))
        await ctx.close()

        # mobile
        ctx2 = await browser.new_context(viewport={"width": 390, "height": 844})
        m = await ctx2.new_page()
        attach(m)
        await m.goto(BASE, wait_until="load")
        await m.wait_for_selector(".sov-line")
        ov = await m.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("live mobile 390 no overflow", ov <= 1, str(ov))
        check("live mobile tabs", await m.is_visible("#tabEdit") and await m.is_visible("#tabPreview"))
        await m.click("#tabPreview")
        check("live mobile preview", await m.is_visible("#previewPanel") and "CURRENT PAYMENT DUE" in compact(await m.text_content("#docPreview")))
        await m.screenshot(path=str(SHOTS / "live-mobile.png"))
        await ctx2.close()

        # levelset-alternative page (mobile 390)
        ctx3 = await browser.new_context(viewport={"width": 390, "height": 844})
        lp = await ctx3.new_page()
        attach(lp)
        lp.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await lp.goto(BASE + "levelset-alternative.html", wait_until="load")
        check("live levelset title", "Levelset Alternative" in (await lp.title()), await lp.title())
        check("live levelset 2 pro-cta", await lp.locator(".pro-cta").count() == 2)
        check("live levelset FAQ 6", await lp.locator(".doc-faq details").count() == 6)
        check("live levelset Gumroad links x2", await lp.locator('a[href="https://2chil.gumroad.com/l/payapporbit-pro"]').count() == 2)
        check("live levelset mobile 390 no overflow", await lp.evaluate("() => document.documentElement.scrollWidth - window.innerWidth") <= 1)
        await lp.screenshot(path=str(SHOTS / "live-levelset-mobile.png"))
        await ctx3.close()
        await browser.close()

    def _ga(u):
        return ("googletagmanager.com" in u) or ("google-analytics.com" in u) or ("analytics.google.com" in u)
    bad = []
    for method, url in BUCKET["requests"]:
        u = urlparse(url)
        if u.scheme in ("data", "blob", "about"):
            continue
        if u.hostname != "payapporbit.runlocaltools.com" and not _ga(url):
            bad.append(url)
        elif method != "GET" and not (u.hostname or "").endswith("google-analytics.com"):
            bad.append(method + " " + url)
    check("live network: only GET to payapporbit.runlocaltools.com (GA4 beacons excepted)", not bad, str(bad[:5]))
    check("live zero page errors", not BUCKET["page_errors"], str(BUCKET["page_errors"][:3]))
    check("live zero console errors", not BUCKET["console_errors"], str(BUCKET["console_errors"][:3]))
    check("live zero failed requests (non-GA)", not [f for f in BUCKET["failed"] if not _ga(str(f))], str(BUCKET["failed"][:3]))

    passed = sum(1 for r in results if r[1])
    print(f"\nLIVE SUMMARY: {passed}/{len(results)} checks passed")
    for name, _, detail in results:
        if not _:
            print("FAILED:", name, "—", detail)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
