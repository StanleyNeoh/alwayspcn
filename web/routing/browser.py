# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright==1.66.0"]
# ///
import os
import subprocess
import unittest

from playwright.sync_api import sync_playwright, expect


class SingaporePlanner(unittest.TestCase):
    def test_pick_and_edit(self):
        self.pick_and_edit(False)

    def test_phone(self):
        self.pick_and_edit(True)

    def pick_and_edit(self, phone):
        server = subprocess.Popen(
            ["bun", "server.ts"],
            env={**os.environ, "PORT": "0", "ALWAYSPCN_PUBLIC_AREA": "singapore",
                 "ALWAYSPCN_PUBLIC_GRAPH": "country"},
            stdout=subprocess.PIPE, text=True,
        )
        self.addCleanup(server.wait)
        self.addCleanup(server.terminate)
        url = server.stdout.readline().strip()
        server.stdout.close()
        browser = self.enterContext(sync_playwright()).chromium.launch()
        self.addCleanup(browser.close)
        page = browser.new_page()
        if phone:
            page.set_viewport_size({"width": 390, "height": 844})
        page.set_default_timeout(3000)
        page.route("**/*", lambda route: route.continue_()
                   if route.request.url.startswith(url) else route.abort())
        page.route("**/api/workspace", lambda route: route.fulfill(json={
            "enabled": ["mapping", "routing"], "pins": ["routing"], "preferences": {}
        }))
        page.goto(url)
        def click(name):
            page.get_by_role("button", name=name, exact=True).click()

        click("Plan route")
        expect(page.get_by_label("Trial section")).to_have_count(0)
        expect(page.get_by_role("button", name="Calculate route")).to_be_in_viewport(ratio=1)
        if phone:
            page.mouse.click(90, 265)
            page.mouse.click(250, 225)
        else:
            page.mouse.click(680, 300)
            page.mouse.click(800, 340)
        start = page.get_by_role("button", name="1 Start")
        end = page.get_by_role("button", name="2 End")
        before = start.inner_text().split("·")[-1]
        click("Swap")
        expect(end).to_contain_text(before)
        click("Add waypoint")
        page.mouse.click(*((150, 240) if phone else (740, 320)))
        click("Remove waypoint 1")
        def calculate(route):
            data = route.request.post_data_json
            self.assertEqual(data["mode"], "cycling")
            self.assertEqual(data["weights"]["pcn"], 1)
            self.assertEqual(data["weights"]["dismount"], -1)
            x, y = data["origin"]
            stops = [[x, y + 0.001], data["destination"]]
            route.fulfill(json={
                "graph": {"version": "country", "source": {
                    "id": "singapore", "licence": "ODbL", "licenceUrl": "https://example.org/"
                }},
                "routes": [{
                    "geometry": [stops[0], [x + 0.001, y], stops[1]], "stops": stops,
                    "score": 412, "metres": 412, "minutes": 3, "omitted": [],
                    "segments": [
                        {"metres": 152, "attributes": {"dismount": True}},
                        {"metres": 260, "attributes": {"pcn": True}},
                    ]
                }]
            })
        page.route("**/api/graph*", calculate)
        page.get_by_label("Travel mode").select_option("cycling")
        click("Prefer PCN")
        riding = page.get_by_label("Prefer riding")
        expect(riding).to_be_checked()
        page.get_by_label("Calculate on server").check()
        if phone:
            click("Expand")
        click("Calculate route")
        expect(page.get_by_text("111 m from pin")).to_be_visible()
        if phone:
            expect(page.get_by_role("button", name="Expand")).to_be_visible()
        expect(page.get_by_role("link", name="ODbL")).to_be_visible()
        expect(page.get_by_text("Start navigation")).to_have_count(0)
        expect(page.get_by_text("Walk your bike for 152 m")).to_be_visible()
        click("Show walk-bike sections")
        click("Highlight PCN")
        expect(page.get_by_role("button", name="Show walk-bike sections")).to_have_attribute("aria-pressed", "false")
        page.get_by_label("Travel mode").select_option("walking")
        expect(riding).to_be_hidden()
        expect(page.get_by_role("button", name="Calculate route")).to_be_enabled()
        page.route("**/api/graph*", lambda route: route.fulfill(status=422, json={}))
        click("Calculate route")
        expect(page.get_by_role("button", name="Calculate route")).to_be_enabled()
        expect(page.get_by_role("button", name="Cancel calculation")).to_be_hidden()
        click("Clear")
        expect(page.get_by_role("button", name="Calculate route")).to_be_disabled()


if __name__ == "__main__":
    unittest.main()
