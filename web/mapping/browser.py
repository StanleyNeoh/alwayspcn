# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright==1.66.0", "pillow>=11"]
# ///
import io
import os
import subprocess
import time
import unittest

from PIL import Image
from playwright.sync_api import expect, sync_playwright


class GuestMap(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server = subprocess.Popen(
            ["bun", "server.ts"],
            env={
                **os.environ,
                "PORT": "0",
                "APCN_IOS_APP_URL": "https://example.org/ios?from=map&lang=en",
                "APCN_ANDROID_APP_URL": "",
            },
            stdout=subprocess.PIPE,
            text=True,
        )
        cls.addClassCleanup(server.wait)
        cls.addClassCleanup(server.terminate)
        cls.url = server.stdout.readline().strip()
        server.stdout.close()
        playwright = cls.enterClassContext(sync_playwright())
        cls.browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.page = self.browser.new_page(
            reduced_motion="reduce",
            has_touch=True,
        )
        self.addCleanup(self.page.close)
        self.page.set_default_timeout(5000)
        self.tiles = []
        self.unexpected = []
        self.page.on(
            "response",
            lambda r: self.unexpected.append(r.url) if r.status >= 400 else None,
        )
        self.page.route("**/*", self.respond)
        choices = {
            "enabled": ["mapping", "pcn-overlay", "routing"],
            "pins": ["pcn-overlay", "routing"],
            "preferences": {},
        }

        def workspace(route):
            if route.request.method == "PUT":
                choices.update(route.request.post_data_json)
            route.fulfill(json=choices)

        self.workspace_response = workspace
        self.page.route(self.url + "api/workspace", workspace)
        self.page.on("pageerror", lambda error: self.unexpected.append(str(error)))

    def respond(self, route):
        url = route.request.url
        if url.startswith(self.url + "api/pcn?"):
            return route.fulfill(json=self.connector())
        if url.partition("?")[0] in {
            self.url + path
            for path in (
                "",
                "api/session",
                "api/plugins",
                "auth-return",
                "guest.css",
                "guest.js",
                "tiles.worker.js",
            )
        }:
            return route.continue_()
        if url == "https://tiles.openfreemap.org/planet":
            return route.fulfill(
                json={"tiles": ["https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf"]},
                headers={"Access-Control-Allow-Origin": "*"},
            )
        if url.startswith("https://tiles.openfreemap.org/test/"):
            self.tiles.append(url)
            return route.fulfill(
                content_type="application/x-protobuf",
                body=b"",
                headers={"Access-Control-Allow-Origin": "*"},
            )
        if url.startswith("https://tile.openstreetmap.org/"):
            self.tiles.append(url)
            data = io.BytesIO()
            Image.new("RGB", (256, 256), "magenta").save(data, "PNG")
            return route.fulfill(
                content_type="image/png",
                body=data.getvalue(),
                headers={"Access-Control-Allow-Origin": "*"},
            )
        self.unexpected.append(url)
        route.abort()

    def connector(self):
        return {
            "type": "FeatureCollection",
            "metadata": {
                "freshness": "fresh",
                "overview": False,
                "missing": [],
                "sources": {
                    "tracks": {
                        "attribution": "NParks Tracks",
                        "sourceUrl": "https://data.gov.sg/",
                        "accessed": "2026-12-16",
                        "checked": "2026-12-16",
                        "licenceUrl": "https://data.gov.sg/open-data-licence",
                        "licence": "Singapore Open Data Licence 1.0",
                        "freshness": "fresh",
                        "counts": {"": 1},
                    }
                },
                "version": "v1",
                "schema": "pcn.v1",
            },
            "features": [
                {
                    "id": 15043,
                    "type": "Feature",
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [[103.867, 1.32154], [103.868, 1.32154]],
                    },
                    "properties": {
                        "source": "",
                        "name": "Kallang Park Connector",
                        "walking": "Y",
                        "cycling": None,
                    },
                }
            ],
        }

    def expect_map_color(self, matches):
        # A completed tile request can precede the next WebGL frame.
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            frame = Image.open(io.BytesIO(self.page.screenshot()))
            center = frame.getpixel((frame.width // 2, frame.height // 2))[:3]
            if matches(center):
                return
        self.fail(f"Map did not paint the expected color. Last pixel was {center}")

    def button(self, label):
        return self.page.get_by_role("button", name=label, exact=True)

    def menu(self):
        self.button("Menu").click()
        return self.page.get_by_role("dialog", name="Menu")

    def plugins(self):
        self.menu().get_by_role("button", name="Plugins", exact=True).click()

    def enabled(self, name):
        return self.page.get_by_role("switch", name=name + " enabled", exact=True)

    def placement(self, name):
        return self.page.get_by_role("combobox", name=name + " button", exact=True)

    def style(self, name):
        self.menu().get_by_label("Map style").select_option(name)
        self.button("Close panel").click()

    def sign_in_fixture(self, name="member"):
        self.session = {
            "account": {"id": name, "admin": False} if name else None,
            "google": True,
        }
        self.page.route(
            self.url + "api/session", lambda r: r.fulfill(json=self.session)
        )

    def test_cancel_sign_in(self):
        self.page.goto(self.url)
        self.style("dark")
        menu = self.menu()
        self.button("Account").click()
        expect(self.page.get_by_role("dialog", name="Account")).to_contain_text(
            "Google"
        )
        self.button("Cancel").click()
        expect(menu.get_by_label("Map style")).to_have_value("dark")
        expect(self.button("Account")).to_be_focused()
        self.assertEqual([], self.unexpected)

    def test_mobile_apps_are_independent_and_linkable(self):
        self.page.goto(self.url)
        expect(self.page.get_by_role("dialog")).to_have_count(0)
        menu = self.menu()
        menu.get_by_text("Mobile apps", exact=True).click()
        download = menu.get_by_role("link", name="Download for iOS")
        expect(download).to_have_attribute(
            "href", "https://example.org/ios?from=map&lang=en"
        )
        expect(download).to_have_attribute("rel", "noopener noreferrer")
        expect(menu.get_by_role("link", name="Download for Android")).to_have_count(0)
        expect(menu.get_by_text("AlwaysPCN for Android")).to_be_visible()
        expect(menu.get_by_text("Not yet available")).to_be_visible()
        self.button("Close panel").click()
        self.page.set_viewport_size({"width": 320, "height": 568})
        self.page.goto("about:blank")
        self.page.goto(self.url + "#apps")
        expect(download).to_be_in_viewport()
        expect(menu.get_by_text("Not yet available")).to_be_in_viewport()
        self.button("Close panel").click()
        expect(self.button("Plan route")).to_be_visible()
        self.page.goto(self.url)
        self.page.goto(self.url + "#apps")
        expect(download).to_be_in_viewport()
        self.assertEqual([], self.unexpected)

    def test_sign_in_preserves_active_map(self):
        self.sign_in_fixture(None)

        def login(route):
            payload = route.request.post_data_json
            self.assertEqual(payload["callbackURL"], self.url + "auth-return")
            self.session["account"] = {"id": "new-account", "admin": False}
            route.fulfill(json={"url": self.url + "auth-return"})

        self.page.route(self.url + "api/auth/sign-in/social", login)
        self.page.goto(self.url)
        menu = self.menu()
        style = menu.get_by_label("Map style")
        style.select_option("dark")
        self.button("Account").click()
        self.button("Sign in with Google").click()
        account = self.page.get_by_role("dialog", name="Account")
        expect(account).not_to_be_visible()
        expect(style).to_have_value("dark")
        self.button("Account").click()
        expect(account).to_contain_text("new-account")
        self.assertEqual([], self.unexpected)

    def test_wrong_sign_in_origin_preserves_guest_access(self):
        self.sign_in_fixture(None)
        self.session["authOrigin"] = "https://other.example.org"
        self.page.goto(self.url)
        self.menu()
        self.button("Account").click()
        account = self.page.get_by_role("dialog", name="Account")
        expect(account).to_contain_text("APCN_URL")
        expect(self.button("Sign in with Google")).to_be_hidden()
        self.button("Cancel").click()
        self.session["authOrigin"] = self.url.rstrip("/")
        self.button("Account").click()
        expect(self.button("Sign in with Google")).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_logout_shared_device(self):
        self.sign_in_fixture("first-person")

        def logout(route):
            self.session["account"] = None
            route.fulfill(json={"success": True})

        self.page.route(self.url + "api/auth/sign-out", logout)
        self.page.goto(self.url)
        self.menu().get_by_label("Map style").select_option("dark")
        self.button("Account").click()
        expect(self.page.get_by_role("dialog", name="Account")).to_contain_text(
            "first-person"
        )
        with self.page.expect_navigation():
            self.button("Log out").click()
        expect(self.menu().get_by_label("Map style")).to_have_value("light")
        self.button("Account").click()
        expect(self.page.get_by_role("dialog", name="Account")).to_contain_text(
            "Sign in with Google"
        )
        expect(self.page.locator("body")).not_to_contain_text("first-person")
        self.assertEqual([], self.unexpected)

    def test_account_workspace(self):
        self.sign_in_fixture()
        page = self.page
        page.goto(self.url)
        self.plugins()
        self.placement("Map layers").select_option(label="Menu only")
        self.placement("Map layers").select_option(label="On map")
        self.button("Close panel").click()
        self.style("dark")
        self.button("Map layers").click()
        page.get_by_text("Appearance", exact=True).click()
        page.get_by_label("Opacity").fill("55")
        with page.expect_response(
            lambda r: (
                r.url.endswith("api/workspace")
                and r.request.method == "PUT"
                and '"visible":false' in r.request.post_data
            )
        ):
            page.get_by_label("Show paths").uncheck()
        page.set_viewport_size({"width": 390, "height": 800})
        page.reload()
        expect(self.menu().get_by_label("Map style")).to_have_value("dark")
        self.button("Close panel").click()
        expect(
            page.get_by_role("navigation", name="Map buttons")
            .get_by_role("button")
            .first
        ).to_have_accessible_name("Plan route")
        self.button("Map layers").click()
        expect(page.get_by_label("Show paths")).not_to_be_checked()
        page.get_by_text("Appearance", exact=True).click()
        expect(page.get_by_label("Opacity")).to_have_value("55")
        self.assertEqual([], self.unexpected)

    def test_tool_buttons_share_settings_with_their_own_panels(self):
        self.sign_in_fixture()
        page = self.page
        page.set_viewport_size({"width": 320, "height": 568})
        page.goto(self.url)
        self.plugins()
        menu = page.get_by_role("dialog", name="Plugins")
        expect(menu).not_to_contain_text("Shortcut order")
        expect(self.enabled("Rainfall")).not_to_be_checked()
        self.enabled("Rainfall").click()
        self.placement("Rainfall").select_option(label="Replace Map layers")
        expect(self.placement("Map layers")).to_have_value("menu")
        expect(self.placement("Plan route")).to_have_value("map")
        expect(self.placement("Rainfall")).to_have_value("map")
        self.assertTrue(menu.evaluate("el => el.scrollWidth <= el.clientWidth"))
        self.button("Close panel").click()
        expect(self.button("Map layers")).to_have_count(0)
        expect(self.button("Rainfall")).to_be_in_viewport()
        self.button("Rainfall").click()
        self.placement("Rainfall").select_option(label="Menu only")
        expect(page.get_by_label("Show Rainfall")).not_to_be_checked()
        self.button("Close panel").click()
        self.plugins()
        expect(self.placement("Rainfall")).to_have_value("menu")
        self.button("Open Map layers").click()
        page.get_by_text("Appearance", exact=True).click()
        self.placement("Map layers").select_option(label="On map")
        self.button("Close panel").click()
        self.button("Plan route").click()
        self.button("Route settings").click()
        with page.expect_response("**/api/workspace"):
            self.placement("Plan route").select_option(label="Menu only")
        self.button("Done").click()
        expect(page.get_by_role("combobox", name="From")).to_be_visible()
        self.button("Close panel").click()
        page.reload()
        self.plugins()
        expect(self.placement("Plan route")).to_have_value("menu")
        expect(self.placement("Map layers")).to_have_value("map")
        self.button("Close panel").click()
        self.menu().get_by_role("button", name="Open Plan route").click()
        expect(page.get_by_role("combobox", name="From")).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_plugins_can_live_on_the_map_and_always_remain_accessible(self):
        self.sign_in_fixture()
        self.page.goto(self.url)
        self.plugins()
        expect(self.enabled("Plugins")).to_have_count(0)
        expect(self.page.get_by_text("Always on", exact=True)).to_be_visible()
        self.placement("Plugins").select_option(label="Replace Plan route")
        self.button("Close panel").click()
        self.button("Plugins").click()
        expect(self.placement("Plan route")).to_have_value("menu")
        self.placement("Plugins").select_option(label="Menu only")
        self.button("Close panel").click()
        expect(self.button("Plugins")).to_have_count(0)
        expect(self.button("Menu")).to_be_focused()
        self.plugins()
        expect(self.placement("Plugins")).to_have_value("menu")
        self.page.on("dialog", lambda dialog: dialog.accept())
        self.enabled("Map layers").click()
        self.enabled("Plan route").click()
        self.button("Close panel").click()
        expect(self.page.locator(".shortcuts button")).to_have_count(0)
        self.plugins()
        expect(self.enabled("Plan route")).not_to_be_checked()
        self.enabled("Plan route").click()
        self.placement("Plan route").select_option(label="On map")
        self.button("Close panel").click()
        expect(self.button("Plan route")).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_credits(self):
        for width in (320, 600, 820):
            self.page.set_viewport_size({"width": width, "height": 568})
            self.page.goto(self.url)
            for name in ("data.gov.sg", "OpenStreetMap contributors"):
                expect(self.page.get_by_role("link", name=name)).to_be_in_viewport()
            self.button("Data sources").click()
            dialog = self.page.get_by_role("dialog")
            expect(
                dialog.get_by_text("Accessed 2026-12-16", exact=False)
            ).to_be_visible()
            expect(dialog.get_by_role("link", name="NParks Tracks")).to_have_attribute(
                "href", "https://data.gov.sg/"
            )
            expect(
                dialog.get_by_role("link", name="Singapore Open Data Licence")
            ).to_have_attribute("href", "https://data.gov.sg/open-data-licence")
            self.button("Close panel").click()

    def test_current_map_links(self):
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        self.button("Search places").click()
        self.page.get_by_text("More search options").click()
        link = self.page.get_by_role("link", name="Map link")
        self.assertTrue(
            link.get_attribute("href").startswith(
                self.url + "#map=1.321540,103.867642,15"
            )
        )
        self.button("West Coast Park").click()
        expect(self.page.get_by_role("link", name="Place link")).to_have_attribute(
            "href", self.url + "#place=West%20Coast%20Park"
        )
        expect(self.button("Directions")).to_be_visible()
        expect(self.button("Save place")).to_have_count(0)

    def test_inspect_overlay(self):
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        self.expect_map_color(lambda rgb: rgb[1] > rgb[0] + 65)
        self.page.mouse.click(640, 360)
        dialog = self.page.get_by_role("dialog")
        expect(
            dialog.get_by_role("heading", name="Kallang Park Connector")
        ).to_be_visible()
        expect(dialog).to_contain_text("Walking allowed")
        expect(dialog).to_contain_text("Cycling unknown")
        link = dialog.get_by_role("link", name="Segment link").get_attribute("href")
        self.assertIn("pcn=v1.15043", link)
        self.assertEqual([], self.unexpected)

    def test_source_status_and_presets(self):
        data = self.connector()
        data["metadata"]["sources"]["tracks"]["counts"] = {
            "": 1,
            "park": 1,
            "osm-pcn": 1,
            "loop": 1,
            "EXISTING": 1,
            "PLANNED": 1,
            "CONFLICT": 1,
            "roads": 1,
        }
        data["metadata"]["overview"] = True
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.goto(self.url)
        legend = self.page.locator(".map-legend")
        expect(legend.locator("li")).to_have_count(3)
        expect(legend.locator("li").first).to_contain_text("OSM connectors")
        expect(legend).to_contain_text("Connector loops")
        expect(legend).to_contain_text("URA existing cycling")
        expect(legend).not_to_contain_text("Park tracks")
        self.button("Manage layers").click()
        expect(legend).to_be_hidden()
        expect(
            self.page.get_by_role("heading", name="Map layers", exact=True)
        ).to_be_visible()
        selector = self.page.get_by_role("combobox", name="Show", exact=True)
        expect(selector).to_have_value("Everyday")
        self.page.get_by_text("Connectors & paths", exact=True).click()
        expect(self.page.get_by_label("Park tracks", exact=True)).to_be_checked()
        osm = self.page.get_by_label("OSM connectors", exact=True)
        expect(osm).to_be_checked()
        expect(osm).to_have_accessible_description(
            "OpenStreetMap identifies these paths as park connectors by name, tag or route membership."
        )
        osm.uncheck()
        expect(selector).to_have_value("")
        selector.select_option(label="Everyday")
        expect(osm).to_be_checked()
        self.page.get_by_text("Loops & corridors", exact=True).click()
        expect(self.page.get_by_label("Connector loops", exact=True)).to_be_checked()
        self.page.get_by_text("Plans & access", exact=True).click()
        expect(
            self.page.get_by_label("URA existing cycling", exact=True)
        ).to_be_checked()
        expect(
            self.page.get_by_label("URA planned cycling", exact=True)
        ).not_to_be_checked()
        selector.select_option(label="Plans")
        self.button("Close panel").click()
        expect(legend.locator("li.dashed")).to_have_count(2)
        expect(legend).to_contain_text("URA planned cycling")
        expect(legend).not_to_contain_text("OSM connectors")
        self.button("Map layers").click()
        expect(
            self.page.get_by_text(
                "Future, indicative or conflicting lines.", exact=False
            )
        ).to_be_visible()
        selector.select_option(label="Roads")
        expect(
            self.page.get_by_text("Zoom in for the detailed layers.", exact=False)
        ).to_be_visible()
        self.page.get_by_text("Street context", exact=True).click()
        expect(self.page.get_by_label("Major roads", exact=True)).to_be_checked()
        self.page.get_by_label("Major roads", exact=True).uncheck()
        expect(selector).to_have_value("")
        self.assertEqual([], self.unexpected)

    def test_phone_legend_and_hidden_paths(self):
        self.page.set_viewport_size({"width": 320, "height": 568})
        data = self.connector()
        data["metadata"]["sources"]["tracks"]["counts"] = {
            "": 1,
            "osm-pcn": 1,
            "lta": 1,
            "park": 1,
            "loop": 1,
            "RIR": 1,
            "RAIL CORRIDOR": 1,
        }
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.goto(self.url)
        legend = self.page.locator(".map-legend")
        expect(legend.locator("ul")).to_be_hidden()
        legend.get_by_text("Map legend").click()
        expect(legend.locator("li")).to_have_count(6)
        expect(legend.get_by_text("Rail Corridor")).to_be_visible()
        expect(self.button("Manage layers")).to_be_in_viewport()
        self.button("Manage layers").click()
        self.page.get_by_label("Show paths").uncheck()
        self.button("Close panel").click()
        expect(legend).to_be_hidden()
        self.assertEqual([], self.unexpected)

    def test_rainfall(self):
        self.assertEqual(self.page.request.get(self.url + "api/rainfall").status, 403)
        page = self.page
        page.route(
            self.url + "api/session",
            lambda r: r.fulfill(
                json={"account": {"id": "member", "admin": False}, "google": True}
            ),
        )
        page.on("dialog", lambda d: d.accept())
        requests = []

        def rainfall(route):
            requests.append(route)
            route.fulfill(
                json={
                    "code": 0,
                    "accessed": 1797382800000,
                    "data": {
                        "stations": [
                            {
                                "id": str(i),
                                "name": name,
                                "location": {
                                    "longitude": 103.833 + i * 0.05,
                                    "latitude": 1.336,
                                },
                            }
                            for i, name in enumerate(["Hill", "Lake"])
                        ],
                        "readingType": "TB1 Rainfall 5 Minute Total F",
                        "readingUnit": "mm",
                        "readings": [
                            {
                                "timestamp": "2026-12-16T11:35:00+08:00",
                                "data": [{"stationId": "0", "value": 0}],
                            }
                        ],
                    },
                }
            )

        page.route("**/api/rainfall*", rainfall)
        page.goto(self.url)

        def button(name):
            return page.get_by_role("button", name=name, exact=True)

        self.plugins()
        self.enabled("Rainfall").click()
        button("Open Rainfall").click(timeout=2000)
        self.assertFalse(requests)
        show = page.get_by_label("Show Rainfall")
        show.check()
        expect(button("Hill · 0 mm")).to_be_visible()
        expect(button("Lake · No reading")).to_be_visible()
        expect(page.get_by_role("dialog")).to_contain_text("11:35")
        show.uncheck()
        expect(button("Hill · 0 mm")).to_have_count(0)
        page.route("**/api/rainfall*", lambda r: r.abort())
        show.click()
        expect(page.get_by_role("dialog")).to_contain_text("Unavailable")
        expect(show).not_to_be_checked()
        page.unroute("**/api/rainfall*")
        page.route("**/api/rainfall*", rainfall)
        show.check()
        expect(button("Hill · 0 mm")).to_be_visible()
        expect(page.get_by_role("link", name="NEA/MSS Rainfall")).to_be_visible()
        button("Close panel").click()
        self.plugins()
        self.enabled("Rainfall").click()
        expect(button("Hill · 0 mm")).to_have_count(0)
        expect(page.get_by_role("link", name="NEA/MSS Rainfall")).to_have_count(0)
        expect(button("Open Rainfall")).to_have_count(0)
        self.button("Close panel").click()
        expect(button("Plan route")).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_stale_workspace(self):
        page = self.page
        page.add_init_script(
            "window.WebSocket = class {constructor(){window.feed=this}}"
        )
        page.route(
            self.url + "api/session",
            lambda r: r.fulfill(
                json={"account": {"id": "member", "admin": False}, "google": True}
            ),
        )
        saved = {
            "enabled": ["old", "pcn-overlay", "routing"],
            "pins": ["old", "routing", "pcn-overlay"],
            "preferences": {
                "pcn-overlay": {"visible": False},
                "mapping": {"style": "dark"},
            },
        }
        writes = []

        def workspace(route):
            if route.request.method == "PUT":
                writes.append(route.request.post_data_json)
            route.fulfill(json=saved)

        page.route(self.url + "api/workspace", workspace)
        page.goto(self.url)
        page.evaluate(
            """feed.onmessage({data:'{"pcn-overlay":{"available":false}}'})"""
        )
        layer = page.get_by_role("button", name="Map layers", exact=True)
        expect(layer).to_have_count(0)
        expect(page.get_by_role("button", name="Plan route")).to_be_visible(
            timeout=2000
        )
        style = self.menu().get_by_label("Map style")
        expect(style).to_have_value("dark")
        self.assertFalse(writes)
        with page.expect_response("**/api/workspace"):
            style.select_option("classic")
        self.assertEqual(writes[-1]["preferences"]["pcn-overlay"], {"visible": False})
        page.evaluate("feed.onmessage({data:'{}'})")
        expect(style).to_have_value("classic")
        self.button("Close panel").click()
        layer.click()
        expect(page.get_by_label("Show paths")).not_to_be_checked()

    def test_plugin_registry(self):
        # Even a forged admin control cannot mutate settings without a session.
        request = self.page.request
        response = request.post(
            self.url + "api/plugins", data={"id": "pcn-overlay", "available": False}
        )
        self.assertEqual(response.status, 401)
        self.assertEqual(request.get(self.url + "api/plugins").json(), {})
        self.page.route(
            self.url + "api/session",
            lambda r: r.fulfill(
                json={"account": {"id": "test", "admin": True}, "google": True}
            ),
        )
        self.page.goto(self.url + "#plugins")
        settings = self.page.get_by_role("article").filter(
            has=self.button("Open Plan route")
        )
        settings.get_by_text("Plugin settings").click()
        expect(settings.get_by_label("Guest default")).to_be_disabled()
        expect(settings.get_by_label("Available globally")).to_be_enabled()
        self.page.once("dialog", lambda d: d.dismiss())
        self.enabled("Map layers").click()
        layer = self.page.get_by_role("button", name="Map layers", exact=True)
        expect(layer).to_be_visible()
        self.page.once("dialog", lambda d: d.accept())
        self.enabled("Map layers").click()
        expect(layer).to_have_count(0)
        self.enabled("Map layers").click()
        expect(layer).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_plugin_revocation(self):
        self.page.add_init_script(
            "window.WebSocket = class {constructor(){window.feed=this}}"
        )
        self.page.goto(self.url)
        self.page.evaluate("feed.onmessage({data:'{}'})")
        style = self.menu().get_by_label("Map style")
        style.select_option("dark")
        layer = self.button("Map layers")
        layer.click(timeout=3000)
        self.page.evaluate(
            """feed.onmessage({data:'{"pcn-overlay":{"available":false}}'})"""
        )
        expect(layer).to_have_count(0)
        expect(self.page.get_by_role("dialog")).to_have_count(0)
        self.plugins()
        expect(self.page.get_by_role("dialog")).to_contain_text("suspended")
        self.page.evaluate("feed.onmessage({data:'{}'})")
        expect(layer).to_be_visible()
        self.page.get_by_role("button", name="Close panel").click()
        expect(self.menu().get_by_label("Map style")).to_have_value("dark")
        self.button("Close panel").click()
        plan = self.page.get_by_role("button", name="Plan route")
        plan.click()
        expect(self.page.get_by_label("Travel mode")).to_be_visible()
        self.page.evaluate(
            """feed.onmessage({data:'{"routing":{"available":false}}'})"""
        )
        expect(plan).to_have_count(0)
        expect(self.page.get_by_role("dialog")).to_have_count(0)
        expect(layer).to_be_visible()
        self.page.evaluate("feed.onmessage({data:'{}'})")
        expect(plan).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_publication_transition(self):
        data = self.connector()
        data["metadata"]["freshness"] = "stale"
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        self.expect_map_color(lambda rgb: rgb[1] > rgb[0] + 65)
        expect(self.button("Map layers · Stale")).to_be_visible()
        self.page.mouse.click(640, 360)
        dialog = self.page.get_by_role("dialog")
        expect(dialog).to_contain_text("Kallang")
        data["metadata"]["freshness"] = "expired"
        self.page.get_by_role("button", name="Zoom in").click()
        expect(dialog).to_contain_text("Expired")
        expect(dialog).not_to_contain_text("Kallang")
        self.expect_map_color(lambda rgb: rgb[0] > 200)
        self.assertEqual([], self.unexpected)

    def test_share_segment_at_coverage_edge(self):
        data = self.connector()
        data["features"][0]["geometry"]["coordinates"] = [
            [104.149, 1.52],
            [104.15, 1.52],
        ]
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.goto(self.url + "#map=1.52,104.1495,15")
        self.expect_map_color(lambda rgb: rgb[1] > rgb[0] + 65)
        self.page.mouse.click(640, 360)
        link = self.page.get_by_role("link", name="Segment link").get_attribute(
            "href", timeout=1500
        )
        self.page.goto("about:blank")
        self.page.goto(link)
        expect(self.page.get_by_role("dialog")).to_contain_text(
            "Kallang Park Connector"
        )
        self.expect_map_color(lambda rgb: rgb[2] > rgb[1] + 90)

    def test_segment_link(self):
        self.page.goto(self.url + "#map=1.32154,103.867642,15&pcn=v1.15043")
        dialog = self.page.get_by_role("dialog")
        expect(dialog).to_contain_text("Kallang Park Connector", timeout=2000)
        href = dialog.get_by_role("link", name="Segment link").get_attribute("href")
        self.assertIn("pcn=v1.15043", href)
        self.page.goto(href.replace("v1.", "v2."))
        self.page.reload()
        expect(self.page.get_by_role("button", name="Map layers")).to_be_visible()
        self.page.wait_for_load_state("networkidle")
        expect(dialog).not_to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_layer_settings(self):
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        self.expect_map_color(lambda rgb: rgb[1] > rgb[0] + 65)
        trigger = self.page.get_by_role("button", name="Map layers")
        trigger.click(timeout=2000)
        self.page.get_by_label("Show paths").uncheck()
        self.expect_map_color(lambda rgb: rgb[0] > 200)
        self.page.get_by_text("Appearance", exact=True).click()
        self.page.get_by_label("Layer order").select_option("above")
        self.page.get_by_label("Opacity").fill("50")
        self.page.get_by_label("Show paths").check()
        self.page.keyboard.press("Escape")
        self.expect_map_color(lambda rgb: 100 < rgb[0] < 155)
        self.style("dark")
        self.expect_map_color(lambda rgb: 10 < rgb[0] < 28)
        trigger.click()
        expect(self.page.get_by_label("Layer order")).to_have_value("above")
        expect(self.page.get_by_label("Opacity")).to_have_value("50")
        self.assertEqual([], self.unexpected)

    def test_search_after_tile_failure(self):
        self.page.set_viewport_size({"width": 320, "height": 568})
        self.page.route("https://tiles.openfreemap.org/**", lambda r: r.abort())
        self.page.goto(self.url)
        expect(self.page.get_by_role("alert")).to_contain_text("Map tiles unavailable")
        trigger = self.page.get_by_role("button", name="Search places")
        self.assertGreaterEqual(
            self.page.get_by_role("alert").bounding_box()["y"],
            trigger.bounding_box()["y"] + trigger.bounding_box()["height"],
        )
        trigger.click()
        expect(self.page.get_by_role("searchbox")).to_be_focused()

    def test_replace_place_keeps_camera(self):
        self.page.goto(self.url + "#place=West%20Coast%20Park")
        expect(self.page.get_by_role("dialog")).to_contain_text("West Coast Park")
        self.page.get_by_role("button", name="Map layers").click()
        self.button("Close panel").click()
        self.page.get_by_role("button", name="Search places").click()
        self.page.get_by_text("More search options").click()
        href = self.page.get_by_role("link", name="Map link").get_attribute("href")
        self.assertTrue(href.endswith(",15.00"), href)

    def test_resize_sheet(self):
        self.page.set_viewport_size({"width": 320, "height": 568})
        self.page.goto(self.url)
        self.page.set_default_timeout(1500)
        self.page.get_by_role("button", name="Search places").click()
        sheet = self.page.get_by_role("dialog")
        height = sheet.bounding_box()["height"]
        sheet.get_by_role("button", name="Collapse").click()
        self.assertLess(sheet.bounding_box()["height"], height)
        expect(sheet.get_by_role("button", name="Restore")).to_be_focused()
        expect(self.button("Locate me")).to_be_visible()
        sheet.get_by_role("button", name="Expand").click()
        self.assertGreater(sheet.bounding_box()["height"], height)
        sheet.get_by_role("button", name="Restore").click()
        self.assertEqual(sheet.bounding_box()["height"], height)
        sheet.get_by_role("button", name="West Coast Park").click()
        expect(sheet).to_contain_text("West Coast Park")

    def test_phone_back(self):
        self.page.set_viewport_size({"width": 320, "height": 568})
        self.page.goto(self.url)
        self.page.set_default_timeout(2500)
        self.style("dark")
        self.page.get_by_role("button", name="Zoom in").tap()
        self.page.wait_for_load_state("networkidle")
        trigger = self.page.get_by_role("button", name="Search places")
        trigger.tap()
        self.page.get_by_role("button", name="West Coast Park").tap()
        expect(self.page.get_by_role("dialog")).to_have_count(1)
        self.page.get_by_role("link", name="OpenStreetMap contributors").tap(trial=True)
        self.page.wait_for_load_state("networkidle")
        self.tiles.clear()
        self.page.go_back()
        expect(trigger).to_be_focused(timeout=1500)
        expect(self.page.get_by_role("dialog")).to_have_count(0)
        expect(self.menu().get_by_label("Map style")).to_have_value("dark")
        self.page.wait_for_load_state("networkidle")
        self.assertFalse(any("/11/" in url for url in self.tiles))

    def test_distinguish_photon_results_on_phone(self):
        self.page.set_viewport_size({"width": 320, "height": 568})
        name = "Gardens by the Bay"

        def hit(kind, latitude, **address):
            return {
                "geometry": {"coordinates": [103.86, latitude]},
                "properties": {
                    "countrycode": "SG",
                    "name": name,
                    "postcode": "018593",
                    "osm_value": kind,
                    **address,
                },
            }

        park = hit("park", 1.28, street="Marina Gardens Drive")
        features = [
            park,
            park,
            hit("bus_stop", 1.281, district="Marina South"),
            hit("station", 1.282),
            hit("station", 1.283),
        ]
        self.page.route(
            "https://photon.komoot.io/api/**",
            lambda r: r.fulfill(json={"features": features}),
        )
        self.page.goto(self.url)
        self.page.get_by_role("button", name="Search places").click()
        self.page.get_by_text("More search options").click()
        self.page.get_by_label("Filter by source").select_option(label="Photon")
        self.page.get_by_role("searchbox").fill(name)
        self.page.get_by_role("button", name="Search Photon").click()
        hits = self.page.get_by_role("button", name=name)
        expect(hits).to_have_count(4, timeout=2000)
        expect(hits).to_contain_text(
            [
                "Park · Marina Gardens Drive · 018593",
                "Bus stop · Marina South · 018593",
                "Station · 018593 · 1.282, 103.86",
                "Station · 018593 · 1.283, 103.86",
            ]
        )
        dialog = self.page.get_by_role("dialog")
        self.assertTrue(dialog.evaluate("el => el.scrollWidth <= el.clientWidth"))
        self.page.get_by_role("button", name="1.283, 103.86").click()
        expect(dialog).to_contain_text("1.283, 103.86")
        self.assertEqual([], self.unexpected)

    def test_remote_selection(self):
        self.page.goto(self.url)
        self.page.set_default_timeout(2000)
        self.page.get_by_role("button", name="Search places").click()
        self.page.get_by_text("More search options").click()
        query = self.page.get_by_role("searchbox")
        search = self.page.get_by_role("button", name="Search Photon")
        for text in [
            "1.32,103.81",
            "S(018 956)",
            "Singapore 018956",
            "Blk 123 AMK Ave 6",
            "10 Bayfront Ave #01-21",
        ]:
            query.fill(text)
            expect(search).to_be_disabled()
        query.fill("Example")
        features = []
        self.page.route(
            "https://photon.komoot.io/api/**",
            lambda r: r.fulfill(
                json={"features": features},
                headers={"Access-Control-Allow-Origin": "*"},
            ),
        )
        search.click()
        expect(self.page.get_by_text("No Photon matches", exact=False)).to_be_visible(
            timeout=1500
        )
        for country, street in [("MY", "North"), ("SG", "East"), ("SG", "West")]:
            features.append(
                {
                    "geometry": {"coordinates": [103.81, 1.32]},
                    "properties": {
                        "countrycode": country,
                        "name": "Example",
                        "street": street,
                    },
                }
            )
        search.click()
        expect(self.page.get_by_role("button", name="Example")).to_have_count(2)
        self.page.get_by_role("button", name="Example East").click()
        dialog = self.page.get_by_role("dialog")
        expect(dialog).to_contain_text("1.32, 103.81")
        expect(
            dialog.get_by_role("link", name="OpenStreetMap contributors")
        ).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_provider_isolation(self):
        pending = []
        self.page.route("https://photon.komoot.io/api/**", pending.append)
        self.page.goto(self.url)
        self.page.set_default_timeout(2000)
        self.page.get_by_role("button", name="Search places").click()
        self.page.get_by_text("More search options").click()
        query = self.page.get_by_role("searchbox")
        query.fill("Coast")
        self.assertFalse(pending)
        self.page.get_by_role("button", name="Search Photon").click()
        expect(self.page.get_by_text("Searching Photon…")).to_be_visible()
        local = self.page.get_by_role("button", name="East Coast Park")
        local.click(trial=True)
        pending.pop().abort()
        expect(self.page.get_by_text("Photon unavailable", exact=False)).to_be_visible()
        provider = self.page.get_by_label("Filter by source")
        provider.select_option(label="Photon")
        expect(local).to_be_hidden()
        provider.select_option(label="All sources")
        query.fill("zzzz")
        expect(self.page.get_by_text("No local matches", exact=False)).to_be_visible()
        query.fill("Coast")
        local.click()
        expect(self.page.get_by_role("heading", name="East Coast Park")).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_substitute_directions(self):
        script = subprocess.check_output(
            ["bun", "build", "mapping/substitute.fixture.ts", "--loader", ".css:text"]
        )
        page = self.page
        page.route(
            self.url + "guest.js*",
            lambda r: r.fulfill(content_type="application/javascript", body=script),
        )
        page.goto(self.url)
        page.get_by_role("button", name="Search places").click()
        page.get_by_role("button", name="West Coast Park").click()
        action = page.get_by_role("button", name="Directions")
        expect(page.get_by_label("Selected place")).to_have_count(1)
        expect(action).to_have_count(0)
        page.evaluate("app.update(['alternative'])")
        expect(action).to_be_visible(timeout=1500)
        page.evaluate("app.update([])")
        expect(action).to_have_count(0)
        page.evaluate("app.update(['alternative'])")
        action.press("Enter")
        expect(page.get_by_role("dialog")).to_contain_text("103.7639, 1.2931")
        page.evaluate("app.update([])")
        expect(page.get_by_role("dialog")).to_have_count(0)
        expect(page.get_by_label("Point 1", exact=True)).to_have_count(0)

    def test_find_place_by_keyboard(self):
        self.page.goto(self.url)
        self.page.set_default_timeout(2000)
        trigger = self.page.get_by_role("button", name="Search places")
        trigger.press("Enter")
        query = self.page.get_by_role("searchbox")
        expect(query).to_be_focused()
        query.fill("East Coast")
        self.page.get_by_role("button", name="East Coast Park").press("Enter")
        expect(self.page.get_by_role("heading", name="East Coast Park")).to_be_focused()
        expect(self.page.get_by_role("button", name="Directions")).to_be_visible()
        expect(self.page.get_by_label("Selected place")).to_be_in_viewport()
        self.page.keyboard.press("Escape")
        expect(trigger).to_be_focused()
        expect(self.page.get_by_role("dialog")).to_have_count(0)
        expect(self.page.get_by_label("Selected place")).to_have_count(0)
        self.assertEqual([], self.unexpected)

    def test_guest_sees_singapore(self):
        self.page.goto(self.url)
        credit = self.page.get_by_role("link", name="OpenStreetMap contributors")
        expect(credit).to_be_in_viewport(ratio=1)
        expect(credit).to_have_attribute(
            "href", "https://www.openstreetmap.org/copyright"
        )
        self.page.wait_for_load_state("networkidle")
        self.assertIn("https://tiles.openfreemap.org/test/11/1614/1016.pbf", self.tiles)
        expect(self.page.get_by_role("link", name="OpenFreeMap")).to_be_in_viewport()
        expect(self.menu().get_by_label("Map style")).to_have_value("light")
        self.assertEqual([], self.unexpected)
        expect(self.page.get_by_role("alert")).to_be_empty()

    def test_switch_styles_without_resetting_view(self):
        self.page.goto(self.url)
        self.page.set_default_timeout(3000)
        self.page.get_by_role("button", name="Zoom in").click()
        self.page.wait_for_load_state("networkidle")
        styles = self.menu().get_by_label("Map style")
        with self.page.expect_response("https://tile.openstreetmap.org/13/**"):
            styles.select_option("classic")
        self.page.wait_for_load_state("networkidle")
        self.assertTrue(any("openstreetmap.org/13/" in url for url in self.tiles))
        self.expect_map_color(lambda rgb: rgb == (255, 0, 255))
        expect(self.page.get_by_role("link", name="OpenFreeMap")).to_be_hidden()
        styles.select_option("light")
        expect(self.page.get_by_role("link", name="OpenFreeMap")).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_dark_style_on_phone(self):
        self.page.set_viewport_size({"width": 320, "height": 568})
        self.page.goto(self.url)
        self.page.set_default_timeout(2500)
        self.style("dark")
        self.page.wait_for_load_state("networkidle")
        self.expect_map_color(lambda rgb: max(rgb) < 90)
        expect(self.page.get_by_role("link", name="OpenFreeMap")).to_be_in_viewport()
        self.assertEqual([], self.unexpected)

    def test_phone_controls(self):
        self.page.set_viewport_size({"width": 320, "height": 568})
        self.page.goto(self.url)
        self.page.set_default_timeout(5000)
        self.page.get_by_role("button", name="Zoom in").click()
        self.page.wait_for_load_state("networkidle")
        self.assertTrue(any("/12/" in url for url in self.tiles))
        self.page.get_by_role("button", name="Zoom out").click()
        compass = self.page.get_by_role("button", name="Reset north", exact=False)
        self.page.get_by_role("region", name="Map").focus()
        self.page.keyboard.press("Shift+ArrowRight")
        expect(compass).not_to_have_accessible_name("Reset north (0°)")
        compass.click()
        expect(self.page.locator(".north")).to_be_hidden()
        for link in self.page.get_by_role("link").all():
            expect(link).to_be_in_viewport(ratio=1)

    def test_locate_requires_permission(self):
        self.page.context.grant_permissions([])
        self.page.goto(self.url)
        status = self.page.get_by_role("status")
        expect(status).to_be_empty()
        locate = self.page.get_by_role("button", name="Locate me")
        locate.click(timeout=2500)
        expect(status).to_contain_text("Allow location")
        self.page.context.set_geolocation({"latitude": 1.32, "longitude": 103.84})
        self.page.context.grant_permissions(["geolocation"])
        locate.click()
        expect(self.page.get_by_label("Your location")).to_be_in_viewport()
        expect(status).to_be_empty()

    def test_replacement_workspace(self):
        # Exercise registration with a local plugin and no renderer.
        script = subprocess.check_output(["bun", "build", "shell.ts"])
        self.page.route(
            self.url + "guest.js*",
            lambda r: r.fulfill(
                content_type="application/javascript",
                body=script
                + b"""
            const surface = document.querySelector("main")
            const replacement = {
              id: "notes", name: "Notes", version: "1", permissions: ["location"],
              mount(root, platform) {
                const stop = platform.subscribe(value => {
                  const text=document.createTextNode(platform.locate ? "Unexpected location access" : value)
                  root.append(text)
                  return () => text.remove()
                })
                return () => {stop(); document.title = "Closed"}
              }
            }
            window.notebook = openWorkspace(surface, [replacement], "notes", [
              {id: "broken", version: "1", dataset: "x", contribute() { throw Error("failed") }},
              {id: "notes-data", version: "1", dataset: "notes", permissions: ["location"], contribute(read,services) { return services?.location || services?.getCurrentPosition ? "Unexpected services" : "Notebook" }},
            ], [
              {id:"notes", version:"1", workspace:true, platforms:["web"], permissions:[]},
              ...["broken","notes-data"].map(id=>({id, version:"1", platforms:["web"], extends:["notes"], permissions:["dataset"], datasets:["x","notes"]}))
            ])
            notebook.update(["broken","notes-data"])
            """,
            ),
        )
        self.page.goto(self.url)
        surface = self.page.get_by_role("main")
        expect(surface).to_have_text("Notebook", timeout=1000)
        self.page.evaluate("notebook.update([])")
        expect(surface).to_have_text("")
        self.page.evaluate("notebook.update(['notes-data'])")
        expect(surface).to_have_text("Notebook")
        self.page.evaluate("notebook.close()")
        expect(self.page).to_have_title("Closed")
        expect(surface).to_be_empty(timeout=500)
        self.assertEqual(self.tiles, [])

    def test_tile_failure(self):
        self.page.route("https://tiles.openfreemap.org/**", lambda r: r.abort())
        self.page.goto(self.url)
        expect(self.page.get_by_role("alert")).to_contain_text(
            "Map tiles unavailable", timeout=2000
        )


if __name__ == "__main__":
    unittest.main()
