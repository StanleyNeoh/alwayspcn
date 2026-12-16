# /// script
# dependencies = ["playwright==1.66.0"]
# ///
"""Run only against a local Singapore preview. Uses synthetic public map pins."""

import sys
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

base = sys.argv[1]
assert urlsplit(base).hostname in {"127.0.0.1", "localhost"}
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport=dict(width=1280, height=850))
    page.set_default_timeout(30000)
    network = []
    page.on(
        "response",
        lambda r: (
            network.append(
                (r.request.method, r.status, parse_qs(urlsplit(r.url).query))
            )
            if "/api/graph" in r.url
            else None
        ),
    )

    def plan():
        page.goto(base + "#map=1.31,103.795,11")
        page.get_by_role("button", name="Plan route", exact=True).click()
        page.wait_for_timeout(700)
        page.mouse.click(486, 348)
        page.mouse.click(815, 505)
        page.get_by_label("Travel mode").select_option("cycling")
        page.get_by_label("Prefer riding").check()
        page.get_by_role("button", name="Prefer PCN", exact=True).click()

    def run():
        dialog = page.get_by_role("dialog")
        page.get_by_role("button", name="Calculate route", exact=True).click()
        dialog.get_by_text("Download graph").wait_for()
        result = dialog.inner_text().split("Route 1 · ")[1].split("Highlight PCN")[0]
        print(result, flush=True)
        return result

    plan()
    reference = run()
    page.goto("about:blank")
    page.route("**/api/graph*", lambda route: route.abort())
    plan()
    assert run() == reference
    page.get_by_text("Cached graph ", exact=False).wait_for()
    page.unroute("**/api/graph*")
    page.get_by_label("Calculate on server").check()
    assert run() == reference
    print(network)
    assert [(m, s) for m, s, q in network] == [("GET", 200), ("POST", 200)]
    assert network[0][2] == dict(compress=["gzip"])
    browser.close()
