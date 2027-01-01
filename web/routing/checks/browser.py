# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright==1.66.0"]
# ///
"""Compare planning modes and follow a real route with simulated location."""

import sys
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

base = sys.argv[1].rstrip("/") + "/"
site = urlsplit(base)
assert site.hostname in {"127.0.0.1", "localhost"} and site.path == "/"
assert not (site.username or site.password or site.query or site.fragment)
with sync_playwright() as p:
    browser = p.chromium.launch(args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1280, "height": 850})
    page.set_default_timeout(30000)
    page.route(
        "**/*",
        lambda route: (
            route.continue_() if route.request.url.startswith(base) else route.abort()
        ),
    )
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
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

    def click(label):
        page.get_by_role("button", name=label, exact=True).click()

    def plan():
        page.goto(base)
        click("Plan route")
        for label, place in [("From", "Gardens by the Bay"), ("To", "East Coast Park")]:
            field = page.get_by_role("combobox", name=label, exact=True)
            field.fill(place)
            field.press("Enter")

    def results():
        choices = page.locator(".comparison")
        choices.wait_for()
        page.get_by_text("Route details", exact=True).click()
        download = page.get_by_role("link", name="Download graph")
        expect(download).to_be_visible()
        return choices.inner_text(), download.get_attribute("href")

    plan()
    reference = results()
    page.goto("about:blank")
    page.route("**/api/graph*", lambda route: route.abort())
    plan()
    assert results() == reference
    expect(page.get_by_text("Offline data.", exact=False)).to_be_visible()
    page.unroute("**/api/graph*")
    click("Route settings")
    page.get_by_text("Calculation", exact=True).click()
    page.get_by_label("Calculate on server").check()
    click("Done")
    assert [(m, s) for m, s, q in network] == [("GET", 200)]
    with page.expect_response("**/api/graph") as answer:
        click("Calculate on server")
    assert results() == reference
    assert [(m, s) for m, s, q in network] == [("GET", 200), ("POST", 200)]
    assert network[0][2] == {"compress": ["gzip"]}
    print("Device, cached and opt-in server results agree.", reference, network)

    geometry = answer.value.json()["routes"][0]["geometry"]
    page.context.grant_permissions(["geolocation"])

    def move(index):
        lng, lat = geometry[index]
        page.context.set_geolocation({"longitude": lng, "latitude": lat, "accuracy": 6})

    move(0)
    click("Start navigation")
    navigation = page.get_by_role("region", name="Live navigation")
    marker = page.get_by_role("img", name="Live location")
    expect(marker).to_be_in_viewport(timeout=30000)
    distance = navigation.locator(".nav-stats b").nth(1)
    start = distance.inner_text()
    requests = []
    page.on("request", lambda req: requests.append(req.url))
    page.context.set_offline(True)
    move(len(geometry) // 2)
    expect(distance).not_to_have_text(start)
    click("Overview")
    click("Recenter")
    move(-1)
    expect(navigation.get_by_role("button", name="Done")).to_be_visible()
    expect(marker).to_have_count(0)
    assert not requests, requests
    assert not errors, errors
    print(
        "The real route updated and reached its destination offline with no new requests."
    )
    browser.close()
