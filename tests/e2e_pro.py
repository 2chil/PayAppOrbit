#!/usr/bin/env python3
"""PayAppOrbit Pro E2E test (local static server + headless Chromium).

Covers the Gumroad Pro $19 integration:
  * static: GUMROAD_PRODUCT_URL / GUMROAD_PRODUCT_ID constants, Pro section, license modal
  * free state: Pro inactive; project library limited to 1 saved slot; logo + waiver packet gated
  * license modal: invalid key error, valid key (stubbed Gumroad verify) activates Pro,
    localStorage saved, masked key shown
  * Pro: unlimited saved projects (save 2, load, delete); company logo on pay app + waiver PDF
    (image embedded, page text still parses); multi-state lien waiver ZIP packet (CA + TX + notes)
  * deactivate: Pro off, logo no longer drawn, library limit returns
  * zero page errors / console errors
"""
import asyncio
import functools
import http.server
import io
import json
import pathlib
import sys
import threading
import warnings
import zipfile

warnings.filterwarnings("ignore")
import fitz
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent   # site/
SHOTS = ROOT.parent / "screenshots"
OUT = ROOT.parent / "test-output"
SHOTS.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

PRODUCT_URL = "https://2chil.gumroad.com/l/payapporbit-pro"
PRODUCT_ID = "FCEsRJPLKYgPFX0RfkxUrA=="

results = []
BUCKET = {"page_errors": [], "console_errors": [], "verify_requests": []}


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""), flush=True)


def attach(page):
    page.on("pageerror", lambda e: BUCKET["page_errors"].append(str(e)))
    page.on("console", lambda m: BUCKET["console_errors"].append(m.text) if m.type == "error" else None)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def make_logo(path):
    img = Image.new("RGB", (240, 80), (20, 40, 90))
    d = ImageDraw.Draw(img)
    d.rectangle((10, 10, 230, 70), outline=(245, 180, 40), width=4)
    d.text((30, 30), "NORTHLINE ELECTRIC", fill=(255, 255, 255))
    img.save(path)
    return path


async def make_valid_response(route, request, valid_key):
    body = request.post_data or ""
    BUCKET["verify_requests"].append(body)
    from urllib.parse import parse_qs
    q = parse_qs(body)
    key = (q.get("license_key") or [""])[0]
    pid = (q.get("product_id") or [""])[0]
    if key == valid_key and pid == PRODUCT_ID:
        await route.fulfill(status=200, content_type="application/json", body=json.dumps({
            "success": True,
            "purchase": {"email": "buyer@example.com", "product_id": PRODUCT_ID, "refunded": False,
                         "chargebacked": False, "disputed": False, "license_key": key}
        }))
    else:
        await route.fulfill(status=404, content_type="application/json", body=json.dumps({
            "success": False, "message": "That license does not exist for the provided product."
        }))


def pdf_images(path):
    doc = fitz.open(path)
    imgs = doc.get_page_images(0)
    txt = doc[0].get_text("text")
    doc.close()
    return imgs, txt


async def text(page, sel):
    return (await page.text_content(sel)) or ""


async def download_via(page, selector, dest_name):
    async with page.expect_download(timeout=45000) as dl:
        await page.click(selector)
    d = await dl.value
    path = OUT / dest_name
    await d.save_as(str(path))
    return d.suggested_filename, path


async def main():
    srv, port = start_server()
    base = f"http://127.0.0.1:{port}/"
    valid_key = "VALID-KEY-1234-ABCD"
    logo_path = make_logo(OUT / "pro-logo-test.png")

    # ---------- static checks ----------
    idx = (ROOT / "index.html").read_text(encoding="utf-8")
    projs = (ROOT / "assets/pro.js").read_text(encoding="utf-8")
    check("static: index Pro section Gumroad URL", PRODUCT_URL in idx and "Buy PayAppOrbit Pro — $19" in idx)
    check("static: index Activate license button + modal", 'id="proActivateBtn"' in idx and 'id="proModal"' in idx and "Already bought? Activate license" in idx and "Activate license</button>" in idx)
    check("static: pro.js PRODUCT_ID matches Gumroad", f"'{PRODUCT_ID}'" in projs)
    check("static: pro.js PRODUCT_URL matches", f"'{PRODUCT_URL}'" in projs)
    check("static: Gumroad verify endpoint", "https://api.gumroad.com/v2/licenses/verify" in projs)
    check("static: JSON-LD paid offer $19", '"price": "19"' in idx and PRODUCT_URL in idx)
    check("static: no 'not on sale' left in index", "not on sale" not in idx and "Planned" not in idx)
    check("static: index loads pro.js before app.js", idx.index('src="assets/pro.js"') < idx.index('src="assets/app.js"'))

    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        page = await ctx.new_page()
        attach(page)
        page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await ctx.route("https://api.gumroad.com/v2/licenses/verify", lambda route, request: make_valid_response(route, request, valid_key))
        await page.goto(base + "index.html", wait_until="load")
        await page.wait_for_selector(".sov-line")

        # ---------- free state ----------
        check("free: pro inactive", await page.evaluate("window.PayAppPro.isActive()") is False)
        check("free: body has no pro-active", not await page.evaluate("document.body.classList.contains('pro-active')"))
        check("free: proStateText inactive", "not active" in (await text(page, "#proStateText")))
        check("free: library hint mentions 1 slot", "1 project slot" in (await text(page, "#proLibraryHint")))
        check("free: pro section visible", await page.is_visible("#proBuyBtn") and await page.is_visible("#proActivateBtn"))

        # ---------- project library free limit ----------
        await page.fill("#proProjectName", "Free job")
        await page.click("#proSaveProjectBtn")
        await page.wait_for_timeout(150)
        check("free: first project saved (1 item)", await page.locator("#proProjectList .pro-item").count() == 1,
              str(await page.locator("#proProjectList .pro-item").count()))
        stored = await page.evaluate("JSON.parse(localStorage.getItem('payapporbit_projects_v1')||'[]').length")
        check("free: localStorage projects = 1", stored == 1, str(stored))

        # second save blocked -> modal opens
        await page.fill("#proProjectName", "Second job")
        await page.click("#proSaveProjectBtn")
        await page.wait_for_timeout(200)
        check("free: second save opens Pro modal", await page.is_visible("#proModal"))
        check("free: second save blocked (still 1)", await page.evaluate("JSON.parse(localStorage.getItem('payapporbit_projects_v1')||'[]').length") == 1)
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)
        check("free: modal closes", await page.is_hidden("#proModal"))

        # logo upload gated (click opens modal, no file chooser)
        await page.click("#proLogoBtn")
        await page.wait_for_timeout(200)
        check("free: logo button opens Pro modal", await page.is_visible("#proModal"))
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)

        # waiver packet gated
        await page.evaluate("""() => { const s = document.getElementById('proPacketStates'); for (const o of s.options) o.selected = (o.value === 'CA' || o.value === 'TX'); }""")
        await page.click("#proPacketBtn")
        await page.wait_for_timeout(200)
        check("free: waiver packet opens Pro modal", await page.is_visible("#proModal"))
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)

        # ---------- license modal: invalid key ----------
        await page.click("#proActivateBtn")
        await page.wait_for_timeout(200)
        check("modal: opens from Activate button", await page.is_visible("#proModal") and await page.is_visible("#licenseKeyInput"))
        await page.fill("#licenseKeyInput", "WRONG-KEY-0000-0000")
        await page.click("#btnActivate")
        await page.wait_for_timeout(400)
        status = await text(page, "#licenseStatus")
        check("modal: invalid key error message", "wasn’t recognized" in status or "wasn't recognized" in status, status)
        check("modal: still inactive after invalid key", await page.evaluate("window.PayAppPro.isActive()") is False)
        from urllib.parse import quote
        check("modal: request sent product_id + key", len(BUCKET["verify_requests"]) == 1 and ("product_id=" + quote(PRODUCT_ID, safe="")) in BUCKET["verify_requests"][0] and "license_key=WRONG-KEY-0000-0000" in BUCKET["verify_requests"][0] and "increment_uses_count=false" in BUCKET["verify_requests"][0], str(BUCKET["verify_requests"][:1]))

        # ---------- valid key ----------
        await page.fill("#licenseKeyInput", valid_key)
        await page.click("#btnActivate")
        await page.wait_for_timeout(500)
        check("activate: success status", "unlocked" in (await text(page, "#licenseStatus")).lower(), await text(page, "#licenseStatus"))
        check("activate: PayAppPro.isActive()", await page.evaluate("window.PayAppPro.isActive()") is True)
        check("activate: body.pro-active", await page.evaluate("document.body.classList.contains('pro-active')"))
        lic = await page.evaluate("JSON.parse(localStorage.getItem('payapporbit_pro_license')||'null')")
        check("activate: localStorage license saved", bool(lic) and lic.get("key") == valid_key and lic.get("productId") == PRODUCT_ID, str(lic))
        check("activate: proStateText active + masked key", "active" in (await text(page, "#proStateText")).lower() and "…" in (await text(page, "#proStateText")), await text(page, "#proStateText"))
        check("activate: modal active panel", await page.is_visible("#modalActive") and await page.is_hidden("#modalActivate"))
        check("activate: proActivateBtn becomes Manage license", (await text(page, "#proActivateBtn")).strip() == "Manage license", await text(page, "#proActivateBtn"))
        await page.screenshot(path=str(SHOTS / "e2e-pro-active.png"))
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)

        # ---------- Pro: unlimited saved projects ----------
        await page.fill("#proProjectName", "Second job")
        await page.click("#proSaveProjectBtn")
        await page.wait_for_timeout(200)
        check("pro: second project saved (2 items)", await page.locator("#proProjectList .pro-item").count() == 2,
              str(await page.locator("#proProjectList .pro-item").count()))
        check("pro: library hint says unlimited", "unlimited" in (await text(page, "#proLibraryHint")).lower())

        # rename current project then load the first saved project
        await page.fill("#projName", "CHANGED PROJECT NAME")
        await page.locator("#proProjectList [data-lib-load]").nth(1).click()
        await page.wait_for_timeout(200)
        check("pro: load restores project from library", (await page.input_value("#projName")) == "Maple Ridge Elementary — Electrical & Lighting", await page.input_value("#projName"))

        # delete the second entry
        await page.locator("#proProjectList [data-lib-del]").nth(0).click()
        await page.wait_for_timeout(200)
        check("pro: delete removes saved project", await page.locator("#proProjectList .pro-item").count() == 1)

        # ---------- Pro: company logo on PDFs ----------
        await page.set_input_files("#proLogoInput", str(logo_path))
        await page.wait_for_timeout(400)
        check("pro: logo preview visible", await page.is_visible("#proLogoPreview"))
        brand = await page.evaluate("JSON.parse(localStorage.getItem('payapporbit_brand_v1')||'null')")
        check("pro: logo stored in localStorage", bool(brand) and str(brand.get("logo", "")).startswith("data:image/png;base64,"))

        # pay app PDF with logo
        await page.click("#modePay")
        fn, pdf_path = await download_via(page, "#downloadPdfBtn", "pro-payapp-with-logo.pdf")
        imgs, ptxt = pdf_images(pdf_path)
        check("pro: pay app PDF embeds the logo image", len(imgs) >= 1, str(len(imgs)))
        check("pro: pay app PDF text intact", "APPLICATION FOR PAYMENT" in ptxt and "CURRENT PAYMENT DUE" in ptxt)

        # waiver PDF with logo
        await page.click("#modeWaiver")
        await page.wait_for_timeout(150)
        fnw, wpath = await download_via(page, "#waiverPdfBtn", "pro-waiver-with-logo.pdf")
        wimgs, wtxt = pdf_images(wpath)
        check("pro: waiver PDF embeds the logo image", len(wimgs) >= 1, str(len(wimgs)))
        check("pro: waiver PDF text intact", "CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT" in wtxt)

        # ---------- Pro: waiver packet ZIP ----------
        await page.click("#modePay")
        await page.wait_for_timeout(150)
        await page.evaluate("""() => { const t = document.getElementById('proPacketType'); t.value = 'conditional-progress'; const s = document.getElementById('proPacketStates'); for (const o of s.options) o.selected = (o.value === 'CA' || o.value === 'TX' || o.value === 'NY'); }""")
        fnz, zpath = await download_via(page, "#proPacketBtn", "pro-waivers.zip")
        check("pro: waiver packet filename", fnz == "payapporbit-waivers.zip", fnz)
        zf = zipfile.ZipFile(zpath)
        names = zf.namelist()
        check("pro: zip has 3 waiver PDFs + notes", names.count("waiver-packet.txt") == 1 and len([n for n in names if n.endswith(".pdf")]) == 3, str(names))
        check("pro: zip entry CA", "LienWaiver-CA-conditional-progress.pdf" in names)
        check("pro: zip entry TX", "LienWaiver-TX-conditional-progress.pdf" in names)
        check("pro: zip entry NY", "LienWaiver-NY-conditional-progress.pdf" in names)
        ca_doc = fitz.open(stream=zf.read("LienWaiver-CA-conditional-progress.pdf"), filetype="pdf")
        ca_txt = "".join(p.get_text("text") for p in ca_doc)
        ca_doc.close()
        ny_doc = fitz.open(stream=zf.read("LienWaiver-NY-conditional-progress.pdf"), filetype="pdf")
        ny_txt = "".join(p.get_text("text") for p in ny_doc)
        ny_doc.close()
        check("pro: CA packet PDF has CA statutory title", "CONDITIONAL WAIVER AND RELEASE ON PROGRESS PAYMENT" in ca_txt and "Cal. Civ. Code" in ca_txt)
        check("pro: NY packet PDF is non-statutory consensus", "non-statutory" in ny_txt.lower() or "Standard form" in ny_txt)
        note = zf.read("waiver-packet.txt").decode("utf-8")
        check("pro: packet notes list states", all(x in note for x in ["CA", "NY", "TX"]) and "States: " in note and "conditional-progress" in note, note[:160])
        zf.close()

        # ---------- deactivate ----------
        await page.click("#proActivateBtn")
        await page.wait_for_timeout(200)
        check("deactivate: modal shows active panel", await page.is_visible("#btnDeactivate"))
        await page.click("#btnDeactivate")
        await page.wait_for_timeout(200)
        check("deactivate: PayAppPro inactive", await page.evaluate("window.PayAppPro.isActive()") is False)
        check("deactivate: localStorage license removed", await page.evaluate("localStorage.getItem('payapporbit_pro_license')") is None)
        check("deactivate: body.pro-active removed", not await page.evaluate("document.body.classList.contains('pro-active')"))
        await page.click("#btnProClose")
        await page.wait_for_timeout(150)

        # PDF without logo after deactivation (brand still stored, but Pro inactive)
        await page.click("#modePay")
        fn2, pdf2 = await download_via(page, "#downloadPdfBtn", "pro-payapp-after-deactivate.pdf")
        imgs2, _ = pdf_images(pdf2)
        check("deactivate: logo not drawn on PDF without Pro", len(imgs2) == 0, str(len(imgs2)))

        # second save blocked again
        await page.fill("#proProjectName", "Blocked job")
        await page.click("#proSaveProjectBtn")
        await page.wait_for_timeout(200)
        check("deactivate: free library limit returns (modal opens)", await page.is_visible("#proModal"))
        check("deactivate: project count still 1", await page.evaluate("JSON.parse(localStorage.getItem('payapporbit_projects_v1')||'[]').length") == 1)
        await page.click("#btnProClose")

        # ---------- persistence after reload (re-activate first) ----------
        await page.click("#proActivateBtn")
        await page.fill("#licenseKeyInput", valid_key)
        await page.click("#btnActivate")
        await page.wait_for_timeout(400)
        await page.reload(wait_until="load")
        await page.wait_for_selector(".sov-line")
        check("reload: Pro persists from localStorage", await page.evaluate("window.PayAppPro.isActive()") is True)
        check("reload: state text active", "active" in (await text(page, "#proStateText")).lower())
        check("reload: library entry persists", await page.locator("#proProjectList .pro-item").count() == 1)

        check("zero page errors", not BUCKET["page_errors"], str(BUCKET["page_errors"][:3]))
        console_left = [m for m in BUCKET["console_errors"] if "404" not in m]
        check("zero console errors (stubbed 404 allowed)", not console_left, str(console_left[:3]))
        await ctx.close()
        await browser.close()

    srv.shutdown()
    passed = sum(1 for r in results if r[1])
    print(f"\nPRO E2E SUMMARY: {passed}/{len(results)} checks passed")
    fails = [r for r in results if not r[1]]
    for name, _, detail in fails:
        print("FAILED:", name, "—", detail)
    return 0 if not fails else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
