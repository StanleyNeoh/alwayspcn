# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright==1.66.0", "pillow>=11"]
# ///
"""Opt-in published-data check. Run from web with PCN_DATABASE_URL set."""

import os
import time
import unittest
from urllib.parse import urlsplit

from browser import GuestMap
from playwright.sync_api import expect


class Trial(GuestMap):
    def test_connected(self):
        page = self.page
        page.set_default_timeout(4000)
        requests = []

        def capture(route):
            requests.append(route.request.method)
            if len(requests) == 2:
                return route.abort()
            route.continue_()

        page.route("**/api/graph*", capture)
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").click()
        dialog = page.get_by_role("dialog")
        page.get_by_label("Travel mode").select_option("cycling")
        page.get_by_label("Trial section").select_option(label="Punggol coast")
        page.get_by_text("Use Punggol coast example").click()
        page.get_by_label("Score tolerance").select_option("50")
        self.assertEqual(requests, [])
        for preset, distance in [("Neutral", "1741 m"), ("Prefer PCN", "2051 m")]:
            page.get_by_role("button", name=preset, exact=True).click()
            page.get_by_text("Calculate route").click()
            expect(dialog.get_by_role("button", name="Route 1")).to_contain_text(
                distance
            )
            expect(dialog).to_contain_text("OpenStreetMap contributors")
            expect(dialog).to_contain_text("ODbL 1.0")
            expect(dialog.get_by_text("Start navigation")).to_have_count(0)
            link = dialog.get_by_role("link", name="Download graph")
            expect(link).to_have_attribute(
                "href", "./api/graph?version=" + os.environ["ALWAYSPCN_PUBLIC_GRAPH"]
            )
        expect(dialog).to_contain_text("Cached graph")
        self.assertEqual(requests, ["GET", "GET"])
        page.get_by_label("Calculate on server").check()
        page.get_by_text("Calculate route").click()
        expect(dialog.get_by_role("button", name="Route 1")).to_contain_text("2051 m")
        self.assertEqual(requests, ["GET", "GET", "POST"])

        def outdated(route):
            response = route.fetch()
            data = response.json()
            data["graph"]["version"] = "stale"
            route.fulfill(response=response, json=data)

        page.route("**/api/graph*", outdated)
        page.get_by_text("Calculate route").click()
        expect(dialog).to_contain_text("Trial graph changed")

    def respond(self, route):
        if route.request.url.startswith(self.url + "api/pcn?"):
            return route.continue_()
        super().respond(route)

    def test_northeast(self):
        page = self.page
        page.set_default_timeout(3500)
        page.set_viewport_size({"width": 320, "height": 568})
        page.route("**/api/graph*", lambda r: r.continue_())
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").click()
        page.get_by_label("Trial section").select_option(label="Serangoon fork")
        page.get_by_role("button", name="Use Serangoon fork example").click()
        page.get_by_label("Score tolerance").select_option("50")
        dialog = page.get_by_role("dialog")
        for preset, distance, percentage in [
            ("Neutral", "65 m", "0% PCN"),
            ("Prefer PCN", "92 m", "82% PCN"),
        ]:
            page.get_by_role("button", name=preset, exact=True).click()
            page.get_by_role("button", name="Calculate route").click()
            expect(dialog.get_by_role("button", name="Route 1")).to_contain_text(
                distance
            )
            expect(dialog.get_by_role("button", name="Route 1")).to_contain_text(
                percentage, timeout=1000
            )
            expect(dialog.get_by_role("button", name="Route 2")).to_be_visible()
            for n in (1, 2):
                marker = page.get_by_label(f"Point {n}", exact=True).bounding_box()
                self.assertGreater(
                    marker["y"],
                    page.get_by_role("button", name="Search places").bounding_box()["y"]
                    + 46,
                )
                self.assertLess(
                    marker["y"] + marker["height"], dialog.bounding_box()["y"]
                )

    def test_keyboard(self):
        self.trip(False)

    def test_touch(self):
        self.trip(True)

    def trip(self, phone):
        page = self.page
        page.set_default_timeout(5000)
        page.context.grant_permissions([])
        if phone:
            page.set_viewport_size({"width": 320, "height": 568})
        calls = []

        def graph(route):
            request = route.request
            calls.append(
                (request.method, urlsplit(request.url).query, request.post_data)
            )
            if len(calls) == 1:
                route.continue_()
            else:
                route.abort()

        def activate(name):
            button = page.get_by_role("button", name=name, exact=True)
            if phone:
                button.tap()
            else:
                button.press("Enter")

        page.route("**/api/graph*", graph)
        page.goto(self.url)
        activate("Locate me")
        expect(page.get_by_role("status")).to_contain_text("Allow location")
        activate("Plan route")
        page.get_by_label("Travel mode").select_option("cycling")
        activate("Use Lornie example")
        activate("Prefer PCN")
        credit = page.get_by_role("link", name="OpenStreetMap contributors")
        expect(credit).to_be_in_viewport(ratio=1)
        credit.click(trial=True)
        self.assertEqual(calls, [])
        dialog = page.get_by_role("dialog")
        for attempt, marker in enumerate(("NParks Tracks", "Cached graph"), 1):
            start = time.perf_counter()
            activate("Calculate route")
            expect(dialog).to_contain_text(marker)
            elapsed = (time.perf_counter() - start) * 1000
            expect(dialog).to_contain_text("656 m")
            expect(dialog).to_contain_text("Score 328.0")
            expect(dialog).to_contain_text("Singapore Open Data Licence")
            self.assertEqual(calls, [("GET", "", None)] * attempt)
            print(self._testMethodName, attempt, round(elapsed), flush=True)
        activate("Highlight PCN")
        self.assertEqual(self.unexpected, [])


if __name__ == "__main__":
    if not os.environ.get("PCN_DATABASE_URL"):
        raise SystemExit("Set PCN_DATABASE_URL to the test publication reader")
    suite = unittest.TestSuite(
        Trial(name)
        for name in (
            ("test_connected",)
            if os.getenv("ALWAYSPCN_PUBLIC_GRAPH")
            else ("test_northeast",)
            if os.getenv("TEST_NORTHEAST")
            else ("test_keyboard", "test_touch")
        )
        for _ in range(int(os.environ.get("SAMPLES", "1")))
    )
    raise SystemExit(
        not unittest.TextTestRunner(failfast=True).run(suite).wasSuccessful()
    )
