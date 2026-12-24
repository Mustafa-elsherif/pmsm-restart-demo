"""Use the page as a person would, in two languages, with every outside request refused."""

import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

SITE = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def slide(page, name, value):
    page.locator(f"#{name}").evaluate(
        "(n, v) => { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); }",
        str(value),
    )


def programme(page):
    """The three blocks, the pen, the two questions and the link."""
    expect(page.locator(".block")).to_have_count(3)
    expect(page.locator("#chart .start")).to_have_count(7)
    # One block of heavy load for half an hour is the first version's answer.
    page.goto(page.url.split("#")[0] + "#en/h30")
    page.reload(wait_until="networkidle")
    expect(page.locator("#range")).to_have_text("between 63.1 and 88.7 °C")
    expect(page.locator("#estimate")).to_have_text("75.9 °C")
    expect(page.locator("#rotor-value")).to_have_text("76°")
    page.click("#kind-stopped")
    expect(page.locator("#estimate")).to_have_text("40.2 °C")

    slide(page, "minute", 0)
    expect(page.locator("#at")).to_have_text("at minute 0")
    slide(page, "minute", 30)
    slide(page, "limit", 60)
    expect(page.locator("#safe-answer")).to_contain_text("60 °C")
    slide(page, "trust", 6)
    expect(page.locator("#trust-answer")).to_contain_text("still wider than 6 °C")

    page.click("#add")
    expect(page.locator(".block")).to_have_count(2)
    page.fill("#coolant", "")
    expect(page.locator("#error")).to_contain_text("Coolant")
    page.fill("#coolant", "35")
    expect(page.locator("#error")).to_be_hidden()
    expect(page.locator("#kind-own")).to_have_attribute("aria-pressed", "true")
    kept = page.inner_text("#range")
    page.reload(wait_until="networkidle")
    expect(page.locator("#range")).to_have_text(kept)
    page.locator(".block").nth(1).click()
    page.click("#remove")
    expect(page.locator(".block")).to_have_count(1)
    expect(page.locator("#remove")).to_be_disabled()


def pointer(page):
    page.locator("#chart").scroll_into_view_if_needed()
    box = page.locator("#chart").bounding_box()
    page.mouse.click(box["x"] + box["width"] * 0.5, box["y"] + 120)
    assert 5 < int(page.inner_text("#minute-out")) < 25


def logs(page):
    page.click("#sample")
    expect(page.locator("#log-says")).to_contain_text("120 minutes read")
    expect(page.locator("#log-says")).to_contain_text("invented")
    expect(page.locator("#chart .measured")).to_have_count(1)
    expect(page.locator("#length")).to_be_disabled()
    with page.expect_download() as saved:
        page.click("#save")
    lines = Path(saved.value.path()).read_text().splitlines()
    assert lines[0] == "minute,low,estimate,high,measured" and len(lines) == 121
    page.click(".from-log")
    expect(page.locator("#chart .measured")).to_have_count(0)
    page.set_input_files(
        "#log",
        {"name": "short.csv", "mimeType": "text/csv", "buffer": b"ambient,coolant\n1,2"},
    )
    expect(page.locator("#log-says")).to_contain_text("motor_speed, i_d, i_q, u_d, u_q")


def arabic(page):
    page.click("#language")
    expect(page.locator("html")).to_have_attribute("dir", "rtl")
    expect(page.locator("h1")).to_contain_text("كم تبلغ حرارة الدوّار")
    expect(page.locator("#estimate")).to_contain_text("°م")
    empty = "[...document.querySelectorAll('[data-t]')].filter((n) => !n.textContent.trim()).length"
    assert page.evaluate(empty) == 0


def exercise(page, base, width):
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    page.set_default_timeout(15000)
    page.goto(base + "/#en/h40~s25~l45", wait_until="networkidle")
    programme(page)
    pointer(page)
    logs(page)
    fits = "document.documentElement.scrollWidth"
    assert page.evaluate(fits) <= width
    arabic(page)
    assert page.evaluate(fits) <= width
    page.locator("#photo").scroll_into_view_if_needed()
    page.wait_for_function("[...document.images].every((i) => i.complete && i.naturalWidth > 0)")
    assert page.evaluate("document.fonts.check('600 40px Changa')")
    assert not errors, errors


if __name__ == "__main__":
    handler = partial(Quiet, directory=str(SITE))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as http:
        Thread(target=http.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{http.server_port}"
        with sync_playwright() as p:
            browser = p.chromium.launch(channel=os.getenv("BROWSER_CHANNEL") or None)
            for width, height in [(320, 640), (390, 844), (1280, 900)]:
                tab = browser.new_page(viewport={"width": width, "height": height})
                exercise(tab, base, width)
                print("Passed", width)
                tab.close()
            browser.close()
        http.shutdown()
