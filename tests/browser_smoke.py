"""Open the demo on a phone and a desk screen with every outside request refused."""

import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

SITE = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(page, base, width):
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.route(
        "**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort()
    )
    page.set_default_timeout(15000)
    page.goto(base + "/", wait_until="networkidle")
    page.locator("#chart polygon.band").wait_for()
    assert page.inner_text("#estimate") == "75.9"
    assert "63.1 °C" in page.inner_text("#range") and "88.7 °C" in page.inner_text(
        "#range"
    )
    page.click("[data-example=stopped]")
    assert page.inner_text("#estimate") == "40.2"
    page.fill("#minutes", "120")
    page.dispatch_event("#minutes", "input")
    assert page.inner_text("#minutes-out") == "120"
    assert "After 120 min" in page.inner_text("#range")
    page.fill("#coolant", "")
    page.dispatch_event("#coolant", "input")
    assert "Coolant" in page.inner_text("#error")
    assert page.get_attribute("[data-example=stopped]", "aria-pressed") == "false"
    assert page.evaluate("document.querySelector('.motor img').naturalWidth") > 0
    assert page.evaluate("document.fonts.check('700 40px Archivo')")
    assert page.evaluate("document.documentElement.scrollWidth") <= width
    assert not errors, errors


if __name__ == "__main__":
    handler = partial(Quiet, directory=str(SITE))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as http:
        Thread(target=http.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{http.server_port}"
        with sync_playwright() as p:
            browser = p.chromium.launch(channel=os.getenv("BROWSER_CHANNEL") or None)
            for width, height in [(390, 844), (1280, 900)]:
                tab = browser.new_page(viewport={"width": width, "height": height})
                exercise(tab, base, width)
                print("Passed", width)
                tab.close()
            browser.close()
        http.shutdown()
