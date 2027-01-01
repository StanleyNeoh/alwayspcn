# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright==1.66.0", "pillow>=11"]
# ///
"""End-to-end checks for the compact map, isolated from tile and data providers."""

import hashlib
import io
import json
import math
import os
import subprocess
import time
import unittest
from urllib.parse import parse_qs, urlsplit

from PIL import Image
from playwright.sync_api import expect, sync_playwright


def fixture():
    # Longer connector alternative, shorter street alternative. Keeping this tiny
    # lets the actual device worker run in CI independently of the release date.
    payload = json.dumps(
        {
            "schema": "routing.v1",
            "expires": "2099-01-01T00:00:00Z",
            "source": {
                "id": "singapore",
                "attribution": "OpenStreetMap",
                "sourceUrl": "https://www.openstreetmap.org/",
                "licence": "ODbL 1.0",
                "licenceUrl": "https://example.org/",
                "accessed": "2026-12-01",
            },
            "warning": "Test data",
            "compact": {
                "pathTypes": [
                    "road_local",
                    "cycling_path",
                    "footpath",
                    "road_secondary",
                    "road_major",
                ],
                "xy": [103.8636, 1.2816, 103.9126, 1.3008, 103.88, 1.308],
                "links": [0, 1, 5800, 15, 1, 0, 2, 3500, 31, 2, 2, 1, 3900, 31, 3],
                "names": {"1": "Coast Road", "3": "East Park Connector"},
            },
        }
    )
    return {"version": hashlib.sha256(payload.encode()).hexdigest(), "payload": payload}


class SingaporePlanner(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server = subprocess.Popen(
            ["bun", "server.ts"],
            env={
                **os.environ,
                "PORT": "0",
            },
            stdout=subprocess.PIPE,
            text=True,
        )
        cls.addClassCleanup(server.wait)
        cls.addClassCleanup(server.terminate)
        cls.url = server.stdout.readline().strip()
        server.stdout.close()
        engine = cls.enterClassContext(sync_playwright())
        cls.browser = engine.chromium.launch(args=["--enable-unsafe-swiftshader"])
        cls.addClassCleanup(cls.browser.close)

    def open(self, width):
        page = self.browser.new_page(
            viewport={"width": width, "height": 568 if width == 320 else 844},
            has_touch=width < 600,
            reduced_motion="reduce",
        )
        self.addCleanup(page.close)
        page.set_default_timeout(4500)
        page.route(
            "**/*",
            lambda route: (
                route.continue_()
                if route.request.url.startswith(self.url)
                else route.abort()
            ),
        )
        page.route("**/api/pcn*", lambda route: route.fulfill(status=503))
        self.errors = []
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page = page
        self.click = lambda name: page.get_by_role(
            "button", name=name, exact=True
        ).click()
        self.field = lambda name: page.get_by_role("combobox", name=name, exact=True)
        self.requests = []
        self.graph = fixture()

        def respond(route):
            request = route.request
            self.requests.append(request)
            query = parse_qs(urlsplit(request.url).query)
            if query.get("known") == [self.graph["version"]]:
                route.fulfill(status=204)
            else:
                route.fulfill(json=self.graph)

        page.route("**/api/graph*", respond)
        page.goto(self.url)
        expect(page.get_by_role("button", name="Plan route")).to_be_visible()
        expect(page.get_by_text("Plugins", exact=True)).to_be_hidden()
        self.click("Plan route")
        expect(self.field("From")).to_be_in_viewport(ratio=1)
        expect(self.field("To")).to_be_in_viewport(ratio=1)
        expect(page.get_by_role("slider")).to_have_count(0)
        expect(page.get_by_text("Calculate on server")).to_be_hidden()
        expect(page.get_by_role("button", name="Cycling")).to_have_attribute(
            "aria-pressed", "true"
        )
        return page

    def test_missing_webgl_explains_recovery(self):
        page = self.browser.new_page()
        self.addCleanup(page.close)
        page.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(type,...args) {
            return type.startsWith("webgl")?null:get.call(this,type,...args);
          };""")
        page.goto(self.url)
        expect(page.get_by_text("Map unavailable", exact=True)).to_be_visible()
        expect(page.get_by_role("button", name="Reload map")).to_be_visible()
        page.get_by_role("button", name="Menu").click()
        page.get_by_text("Mobile apps", exact=True).click()
        expect(page.get_by_text("AlwaysPCN for Android")).to_be_visible()

    def test_search_with_hidden_paths_after_restore(self):
        page = self.open(390)
        page.route(
            "**/api/session",
            lambda r: r.fulfill(
                json={
                    "account": {"id": "member", "admin": False},
                    "google": True,
                }
            ),
        )
        page.route(
            "**/api/workspace",
            lambda r: r.fulfill(
                json={
                    "enabled": ["pcn-overlay", "routing"],
                    "pins": ["pcn-overlay", "routing"],
                    "preferences": {"pcn-overlay": {"visible": False}},
                }
            ),
        )
        groups = []
        pending = []

        def connector(route):
            query = parse_qs(urlsplit(route.request.url).query)
            if query.get("catalog") == ["places"]:
                pending.append(route)
                return
            groups.append(query.get("groups"))
            route.fulfill(
                json={
                    "metadata": {
                        "schema": "pcn.v1",
                        "version": "test",
                        "partial": True,
                        "freshness": "fresh",
                        "overview": True,
                        "missing": [],
                        "sources": {
                            "osm": {
                                "attribution": "OpenStreetMap",
                                "sourceUrl": "https://www.openstreetmap.org/",
                                "licence": "ODbL 1.0",
                                "licenceUrl": "https://example.org/",
                                "accessed": "2026-12-01",
                                "checked": "2026-12-01",
                                "freshness": "fresh",
                                "counts": {"streets": 1},
                            }
                        },
                    },
                    "features": [],
                }
            )

        page.route("**/api/pcn*", connector)
        with page.expect_request("**/api/pcn?catalog=places"):
            page.reload()
        self.click("Plan route")
        self.field("From").fill("018 956")
        expect(page.get_by_text("Loading places…")).to_be_visible()
        pending.pop().fulfill(
            json=[
                ["Upper Paya Lebar Road", "Road", 103.89, 1.34],
                [
                    "Example Plaza",
                    "Mall",
                    103.8636,
                    1.2816,
                    "018956",
                    "10 Example Road",
                ],
                ["Example Gardens", "Park", 103.9126, 1.3008, "012345", "", "EG"],
            ]
        )
        option = page.get_by_role("option").first
        expect(option).to_contain_text("10 Example Road · 018956")
        self.field("From").press("ArrowDown")
        self.field("From").press("Enter")
        expect(self.field("From")).to_have_value("Example Plaza")
        self.field("To").fill("EG")
        expect(option).to_contain_text("Example Gardens")
        option.tap()
        expect(page.locator(".comparison")).to_contain_text("7.4 km")
        self.click("Close panel")
        self.click("Search places")
        page.get_by_role("searchbox").fill("S(012345)")
        page.get_by_role("button", name="Example Gardens").tap()
        dialog = page.get_by_role("dialog")
        expect(dialog).to_contain_text("Park · 012345")
        self.click("Directions")
        expect(self.field("To")).to_have_value("Example Gardens")
        self.field("From").fill("paya lebar road")
        expect(page.get_by_role("option").first).to_contain_text(
            "Upper Paya Lebar Road"
        )
        self.assertIn(["[]"], groups)
        self.assertFalse(pending)
        for request in self.requests:
            self.assertEqual(request.method, "GET")
            self.assertFalse(
                set(parse_qs(urlsplit(request.url).query)) - {"known", "compress"}
            )
        self.assertFalse(self.errors)

    def test_replaces_invalid_penalties_and_persists_changes(self):
        page = self.open(320)
        self.click("Close panel")
        page.evaluate("""localStorage.setItem("alwayspcn.penalties.v1",JSON.stringify({
            pcn:1.25,cycling_path:1,footpath:3,road_local:1.55,road_secondary:2.2,road_major:0
        }))""")
        self.click("Plan route")
        self.click("Route settings")
        expect(page.get_by_role("slider")).to_have_count(6)
        expect(page.get_by_role("slider", name="Park connectors")).to_have_value("0.5")
        expect(page.get_by_role("slider", name="Local roads")).to_have_value("2.5")
        slider = page.get_by_role("slider", name="Major roads")
        expect(slider).to_have_value("2.5")
        expect(slider).to_be_in_viewport(ratio=1)
        expect(page.get_by_role("button", name="Done")).to_be_in_viewport(ratio=1)
        slider.press("ArrowRight")
        expect(slider).to_have_attribute("aria-valuetext", "2.55×")
        self.click("Done")
        self.click("Close panel")
        self.click("Plan route")
        self.click("Route settings")
        expect(slider).to_have_value("2.55")
        self.click("Reset")
        expect(slider).to_have_value("2.5")
        self.assertFalse(self.requests)
        self.assertFalse(self.errors)

    def test_keyboard_reranking(self):
        page = self.open(1280)
        start, end = self.field("From"), self.field("To")
        start.fill("Gardens by")
        start.press("ArrowDown")
        start.press("Escape")
        expect(start).to_have_value("")
        start.fill("Gardens by the Bay")
        start.press("Enter")
        expect(end).to_be_focused()
        end.fill("east coast park")
        end.press("Enter")
        result = page.locator(".comparison")
        expect(result).to_contain_text("7.4 km")
        expect(result).to_contain_text("100% PCN")
        expect(page.locator(".sketch-point")).to_have_count(2)
        self.click("Route settings")
        slider = page.get_by_role("slider", name="Park connectors")
        expect(page.get_by_role("slider")).to_have_count(6)
        expect(slider).to_have_value("0.5")
        slider.press("End")
        expect(result).to_contain_text("5.8 km")
        expect(result).to_contain_text("PCN data unavailable")
        expect(slider).to_have_value("5")
        expect(page.get_by_text("Fewer", exact=True)).to_have_count(0)
        expect(page.get_by_text("More", exact=True)).to_have_count(0)
        self.click("Reset")
        expect(result).to_contain_text("7.4 km")
        slider.press("End")
        self.click("Walking")
        expect(page.get_by_role("slider", name="Stay on the bike")).to_have_count(0)
        self.click("Done")
        expect(result).to_contain_text("5.8 km")
        self.click("Swap")
        expect(self.field("From")).to_have_value("East Coast Park")
        expect(self.field("To")).to_have_value("Gardens by the Bay")
        expect(result).to_contain_text("5.8 km")
        self.assertGreaterEqual(len(self.requests), 3)
        for request in self.requests:
            self.assertEqual(request.method, "GET")
            self.assertFalse(
                set(parse_qs(urlsplit(request.url).query)) - {"known", "compress"}
            )
        self.click("Clear")
        expect(self.field("From")).to_have_value("")
        expect(result).to_have_count(0)
        self.assertFalse(self.errors)

    def test_small_phone_search_and_location(self):
        page = self.open(320)
        page.context.grant_permissions(["geolocation"])
        page.context.set_geolocation({"longitude": 103.8636, "latitude": 1.2816})
        page.get_by_role("button", name="Use my location").tap()
        expect(self.field("From")).to_have_value("My location")
        self.field("To").fill("east coast")
        page.get_by_role("option", name="East Coast Park").first.tap()
        expect(self.field("To")).to_have_value("East Coast Park")
        expect(page.locator(".comparison")).to_contain_text("7.4 km")
        self.assertLessEqual(page.evaluate("document.body.scrollWidth"), 320)
        for marker in page.locator(".sketch-point").all():
            box = marker.bounding_box()
            sheet = page.get_by_role("dialog").bounding_box()
            self.assertLess(box["y"] + box["height"], sheet["y"])
        self.click("Collapse")
        expect(self.field("From")).to_be_hidden()
        self.click("Restore")
        expect(self.field("To")).to_have_value("East Coast Park")
        self.click("Close panel")
        self.click("Menu")
        expect(page.get_by_label("Map style")).to_be_visible()
        expect(page.get_by_text("Plugins", exact=True)).to_be_visible()
        self.assertFalse(self.errors)

    def plan_trip(self):
        for label, place in [("From", "Gardens by the Bay"), ("To", "East Coast Park")]:
            field = self.field(label)
            field.fill(place)
            field.press("Enter")
        expect(self.page.locator(".comparison")).to_contain_text("7.4 km")

    def test_live_navigation_on_a_phone(self):
        page = self.open(320)
        page.context.grant_permissions(["geolocation"])

        def move(lng, lat):
            page.context.set_geolocation(
                {"longitude": lng, "latitude": lat, "accuracy": 5}
            )

        move(103.8636, 1.2816)
        self.plan_trip()
        marker = page.get_by_role("img", name="Live location")
        expect(marker).to_have_count(0)
        self.click("Start navigation")
        panel = page.get_by_role("region", name="Live navigation")
        expect(panel).to_contain_text("Turn right")
        expect(panel).to_contain_text("East Park Connector")
        expect(panel).to_contain_text("3.5 km")
        expect(marker).to_be_in_viewport()
        expect(self.field("To")).not_to_be_visible()
        expect(page.get_by_role("button", name="Add stop")).not_to_be_visible()
        expect(page.get_by_role("button", name="Expand")).not_to_be_visible()
        self.assertLess(marker.bounding_box()["y"], panel.bounding_box()["y"])
        expect(page.get_by_role("button", name="End navigation")).to_be_in_viewport()
        self.assertTrue(panel.evaluate("el => el.scrollWidth <= el.clientWidth"))
        move(103.8718, 1.2948)
        expect(panel).to_contain_text("5.7 km")
        self.click("Overview")
        self.click("Recenter")
        move(103.88, 1.308)
        expect(panel).to_contain_text("3.9 km")
        move(103.9126, 1.3008)
        expect(panel).to_contain_text("You’ve arrived")
        expect(marker).to_have_count(0)
        self.click("Done")
        expect(self.field("To")).to_have_value("East Coast Park")
        expect(page.locator(".comparison")).to_contain_text("7.4 km")
        self.assertEqual([r.method for r in self.requests], ["GET"])
        self.assertFalse(self.errors)

    def watch(self):
        # Keep references to old callbacks so we can exercise late delivery.
        self.page.evaluate("""() => {
          window.watches = [];
          window.stopped = [];
          window.locks = 0;
          Object.defineProperty(navigator, "wakeLock", {value: {
            async request() {
              locks++;
              return {async release(){locks--}};
            }
          }});
          Object.assign(navigator.geolocation, {
            watchPosition(good, bad, options) {
              watches.push({good, bad, options});
              return watches.length - 1;
            },
            clearWatch(id) { stopped.push(id) },
          });
          window.fix = (longitude, latitude, accuracy = 6, age = 0, index = -1) =>
            watches.at(index).good({
              coords:{longitude,latitude,accuracy,heading:85},timestamp:Date.now()-age
            });
          window.visible = (yes) => {
            Object.defineProperty(document, 'hidden', {configurable:true, value:!yes});
            document.dispatchEvent(new Event('visibilitychange'));
          };
        }""")
        return self.page.get_by_role("region", name="Live navigation")

    def test_live_laptop_reroutes_locally_and_follows_until_panned(self):
        page = self.open(1280)
        panel = self.watch()
        self.plan_trip()
        self.assertEqual(page.evaluate("watches.length"), 0)
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        self.assertTrue(page.evaluate("watches[0].options.enableHighAccuracy"))
        page.evaluate("fix(103.8636,1.2816,6,9000)")
        marker = page.get_by_role("img", name="Live location")
        expect(marker).to_be_in_viewport()
        self.assertGreater(marker.bounding_box()["x"], panel.bounding_box()["width"])
        expect(panel).to_contain_text("7.4 km")
        traffic = []
        page.on("request", lambda r: traffic.append(r.url))
        page.mouse.move(900, 270)
        page.mouse.down()
        page.mouse.move(1040, 280, steps=10)
        page.mouse.up()
        self.click("Recenter")
        # A single bad fix must not discard a selected route.
        page.evaluate("fix(103.8881,1.2912,6,8000)")
        expect(panel).to_contain_text("Off route")
        page.evaluate("fix(103.8636,1.2816,6,7000)")
        expect(panel).to_contain_text("7.4 km")
        # Two accurate fixes on the street alternative prompt a local reroute.
        page.evaluate("fix(103.8881,1.2912,6,5000)")
        page.evaluate("fix(103.8881,1.2912)")
        expect(panel).to_contain_text("2.9 km")
        expect(panel).to_contain_text("Destination ahead")
        self.click("Overview")
        self.expect_route_colors(False, connector=False, walk=False)
        self.click("Recenter")
        expect(marker).to_be_in_viewport()
        page.mouse.click(700, 290)
        self.assertEqual(traffic, [])
        self.click("End navigation")
        self.assertEqual(page.evaluate("[stopped,locks]"), [[0], 0])
        page.evaluate("fix(103.9126,1.3008)")
        expect(marker).to_have_count(0)
        expect(panel).to_have_count(0)
        expect(self.field("From")).to_have_value("Gardens by the Bay")
        expect(page.locator(".comparison")).to_contain_text("7.4 km")
        self.assertEqual(len(self.requests), 1)
        self.assertFalse(self.errors)

    def compass(self, permission="granted"):
        self.page.evaluate(
            """(permission) => {
          window.sensorRequests = [];
          Object.defineProperty(DeviceOrientationEvent, 'requestPermission', {
            configurable: true,
            value(absolute) {
              sensorRequests.push([absolute, navigator.userActivation.isActive]);
              return new Promise(resolve => {
                window.allowSensor = () => resolve('granted');
                if (permission !== 'pending') resolve(permission);
              });
            }
          });
          window.orient = (type, angles) =>
            dispatchEvent(Object.assign(new Event(type), angles));
          window.face = degrees => orient('deviceorientationabsolute', {
            absolute: true, alpha: (360 - degrees) % 360, beta: 0, gamma: 0
          });
          window.mapBearing = () =>
            -parseFloat(document.querySelector('.north svg').style.transform.slice(7));
          window.markerBearing = () => {
            const marker = document.querySelector('.moving-position');
            const matrix = new DOMMatrix(getComputedStyle(marker).transform);
            return Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
          };
        }""",
            permission,
        )

    def test_live_compass_follows_stationary_turns_and_respects_manual_view(self):
        page = self.open(1280)
        panel = self.watch()
        self.compass()
        self.plan_trip()
        self.assertEqual(page.evaluate("sensorRequests"), [])
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        self.assertEqual(page.evaluate("sensorRequests"), [[True, True]])
        page.evaluate("fix(103.8636, 1.2816);face(90)")
        expect(panel).to_contain_text("Facing E")
        page.wait_for_function(
            "Math.abs(mapBearing() - 90) < 1 && Math.abs(markerBearing()) < 1"
        )
        marker = page.get_by_role("img", name="Live location")
        anchor = marker.bounding_box()
        traffic = []
        page.on("request", lambda req: traffic.append(req.url))
        page.evaluate("face(310)")
        page.wait_for_function(
            "Math.abs(mapBearing() + 50) < 1 && Math.abs(markerBearing()) < 1"
        )
        expect(panel).to_contain_text("Facing NW")
        expect(panel).to_contain_text("7.4 km")
        for axis in ("x", "y"):
            self.assertAlmostEqual(anchor[axis], marker.bounding_box()[axis], delta=2)
        page.get_by_role("button", name="Reset north", exact=False).click()
        expect(panel.get_by_role("button", name="Recenter")).to_be_visible()
        page.evaluate("face(60)")
        page.wait_for_function("Math.abs(markerBearing() - 60) < 1")
        self.assertAlmostEqual(page.evaluate("mapBearing()"), 0, delta=1)
        self.click("Recenter")
        page.wait_for_function(
            "Math.abs(mapBearing() - 60) < 1 && Math.abs(markerBearing()) < 1"
        )
        self.click("Zoom in")
        expect(panel.get_by_role("button", name="Recenter")).to_be_visible()
        for axis in ("x", "y"):
            self.assertAlmostEqual(anchor[axis], marker.bounding_box()[axis], delta=2)
        page.mouse.move(800, 350)
        page.mouse.down(button="right")
        page.mouse.move(1000, 400, steps=12)
        page.mouse.up(button="right")
        page.wait_for_function("Math.abs(mapBearing() - 60) > 5")
        page.wait_for_timeout(500)
        bearing = page.evaluate("mapBearing()")
        page.evaluate("fix(103.86375, 1.28184); face(15)")
        expect(panel).to_contain_text("Facing N")
        self.assertAlmostEqual(page.evaluate("mapBearing()"), bearing, delta=1)
        self.click("Recenter")
        page.wait_for_function(
            "Math.abs(mapBearing() - 15) < 1 && Math.abs(markerBearing()) < 1"
        )
        for axis in ("x", "y"):
            self.assertAlmostEqual(anchor[axis], marker.bounding_box()[axis], delta=2)
        self.assertEqual(traffic, [])
        self.click("End navigation")
        page.evaluate("face(160)")
        expect(marker).to_have_count(0)
        self.assertFalse(self.errors)

    def test_live_compass_wheel_zoom_stays_put_through_an_automatic_reroute(self):
        page = self.open(1280)
        panel = self.watch()
        self.compass()
        self.plan_trip()
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        page.evaluate("fix(103.8636,1.2816,6,9000);face(90)")
        page.wait_for_function("Math.abs(mapBearing() - 90) < 1")
        page.mouse.move(860, 370)
        page.mouse.wheel(0, -120)
        expect(panel.get_by_role("button", name="Recenter")).to_be_visible()
        # A new route must not fit the bounds or resume following the device.
        page.evaluate("fix(103.8881,1.2912,6,5000);fix(103.8881,1.2912);face(210)")
        expect(panel).to_contain_text("2.9 km")
        expect(panel).to_contain_text("Facing SW")
        marker = page.get_by_role("img", name="Live location")
        page.wait_for_function("Math.abs(markerBearing() - 120) < 1")
        expect(marker).not_to_be_in_viewport()
        self.assertAlmostEqual(page.evaluate("mapBearing()"), 90, delta=1)
        self.click("Recenter")
        page.wait_for_function(
            "Math.abs(mapBearing() + 150) < 1 && Math.abs(markerBearing()) < 1"
        )
        expect(marker).to_be_in_viewport()
        self.click("End navigation")
        self.assertFalse(self.errors)

    def test_live_compass_pinch_rotate_pan_and_recenter_from_collapsed_panel(self):
        page = self.open(390)
        panel = self.watch()
        self.compass()
        self.plan_trip()
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        page.evaluate("fix(103.863846,1.281996);face(15)")
        page.wait_for_function("Math.abs(mapBearing() - 15) < 1")
        page.evaluate("""() => {
          const mid = selector => {
            const rect = document.querySelector(selector).getBoundingClientRect();
            return [rect.x + rect.width/2, rect.y + rect.height/2];
          };
          window.markerPoint = () => mid('.moving-position');
          window.scaleCheck = () => {
            const [x,y] = mid('.sketch-point.origin');
            const [a,b] = markerPoint();
            return Math.hypot(a-x,b-y);
          };
        }""")
        x, y = page.evaluate("markerPoint()")
        distance = page.evaluate("scaleCheck()")
        client = page.context.new_cdp_session(page)
        self.addCleanup(client.detach)

        def fingers(fraction):
            radians = math.radians(60 * fraction)
            radius = 40 + 46 * fraction
            client.send(
                "Input.dispatchTouchEvent",
                {
                    "type": "touchStart" if fraction == 0 else "touchMove",
                    "touchPoints": [
                        {
                            "id": i,
                            "x": x + 45 * fraction + sign * radius * math.cos(radians),
                            "y": y + sign * radius * math.sin(radians),
                        }
                        for i, sign in enumerate([-1, 1], 1)
                    ],
                },
            )

        fingers(0)
        for i in range(1, 13):
            fingers(i / 12)
            if i == 6:
                page.evaluate("face(100)")
        client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        expect(panel.get_by_role("button", name="Recenter")).to_be_visible()
        page.wait_for_function("scaleCheck() > " + str(distance * 1.35))
        page.wait_for_timeout(650)
        manual = page.evaluate("mapBearing()")
        self.assertGreater(abs(manual - 15), 20)
        self.assertGreater(abs(page.evaluate("markerPoint()[0]") - x), 20)
        page.evaluate("face(180)")
        page.wait_for_function(
            "Math.abs(Math.abs(markerBearing()+mapBearing()) - 180) < 1"
        )
        self.assertAlmostEqual(page.evaluate("mapBearing()"), manual, delta=1)
        self.click("Collapse")
        self.click("Recenter")
        page.wait_for_function(
            "Math.abs(Math.abs(mapBearing())-180)<1 && Math.abs(markerBearing()) < 1"
        )
        self.assertAlmostEqual(page.evaluate("scaleCheck()"), distance, delta=2)
        self.click("Restore")
        page.wait_for_function("Math.abs(markerPoint()[1] - " + str(y) + ") < 2")
        self.assertAlmostEqual(page.evaluate("markerPoint()[0]"), x, delta=2)
        expect(panel).to_contain_text("Facing S")
        # Resetting north while facing south must rotate around the user,
        # otherwise the bottom sheet can swallow the position marker.
        page.get_by_role("button", name="Reset north", exact=False).click()
        page.wait_for_function("Math.abs(mapBearing()) < 1")
        self.assertAlmostEqual(page.evaluate("markerPoint()[1]"), y, delta=2)
        self.assertAlmostEqual(abs(page.evaluate("markerBearing()")), 180, delta=1)
        self.assertFalse(self.errors)

    def test_live_compass_webkit_rotation_pause_and_cleanup(self):
        page = self.open(320)
        panel = self.watch()
        self.compass()
        self.plan_trip()
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        page.evaluate("""fix(103.8636,1.2816);
            orient('deviceorientation',{absolute:false,alpha:270})""")
        expect(panel).to_contain_text("Moving E")
        page.evaluate(
            """orient('deviceorientation',{webkitCompassHeading:0,webkitCompassAccuracy:8})"""
        )
        expect(panel).to_contain_text("Facing N")
        page.evaluate("""Object.defineProperty(screen.orientation,'angle',{value:90,configurable:true});
            screen.orientation.dispatchEvent(new Event('change'))""")
        page.wait_for_function("Math.abs(mapBearing() - 90) < 1")
        expect(panel).to_contain_text("Facing E")
        page.evaluate("visible(false);face(180);visible(true);fix(103.8636,1.2816)")
        expect(panel).to_contain_text("Moving E")
        self.assertEqual(page.evaluate("sensorRequests.length"), 1)
        page.evaluate("""orient('deviceorientation',{webkitCompassHeading:180,webkitCompassAccuracy:5});
            orient('deviceorientationabsolute',{absolute:true,alpha:null})""")
        expect(panel).to_contain_text("Facing W")
        page.evaluate(
            "orient('deviceorientation',{webkitCompassHeading:100,webkitCompassAccuracy:-1})"
        )
        expect(panel).to_contain_text("Moving E")
        page.evaluate("face(90);fix(103.9126,1.3008)")
        expect(panel).to_contain_text("You’ve arrived")
        page.evaluate("face(130)")
        expect(page.locator(".moving-position")).to_have_count(0)
        expect(panel).not_to_contain_text("Facing")
        self.assertFalse(self.errors)

    def test_live_compass_permission_denied_and_late_authorization(self):
        page = self.open(390)
        panel = self.watch()
        self.compass("denied")
        self.plan_trip()
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        page.evaluate("fix(103.8636,1.2816);face(240)")
        expect(panel).to_contain_text("Moving E")
        expect(panel).to_contain_text("Turn right")
        page.evaluate("""watches[0].good({coords:{longitude:103.8636, latitude:1.2816,
            speed:0, heading:0, accuracy:5}, timestamp:Date.now()})""")
        expect(panel.locator(".nav-direction")).to_be_empty()
        expect(page.locator(".moving-position.has-heading")).to_have_count(0)
        # Stopping should not snap the map back to north at every junction.
        self.assertAlmostEqual(page.evaluate("mapBearing()"), 85, delta=1)
        self.click("End navigation")
        self.compass("pending")
        self.click("Start navigation")
        page.wait_for_function("watches.length === 2")
        page.evaluate("fix(103.8636,1.2816)")
        self.click("End navigation")
        page.evaluate("allowSensor()")
        page.evaluate("face(90)")
        expect(panel).to_have_count(0)
        expect(page.locator(".moving-position")).to_have_count(0)
        self.assertFalse(self.errors)

    def test_live_navigation_pauses_and_ignores_unreliable_or_late_location(self):
        page = self.open(390)
        panel = self.watch()
        self.click("Walking")
        self.plan_trip()
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        marker = page.get_by_role("img", name="Live location")
        page.evaluate("fix(103.9126,1.3008,5,45000)")
        expect(panel).to_contain_text("Waiting for location")
        page.evaluate("fix(103.9126,1.3008,350)")
        expect(panel).to_contain_text("Waiting for better accuracy")
        expect(marker).to_have_count(0)
        page.evaluate("fix(103.8636,1.2816)")
        expect(panel).to_contain_text("93 min")
        page.evaluate("watches[0].bad({code:3})")
        expect(panel).to_contain_text("Waiting for location")
        expect(marker).to_have_count(0)
        page.evaluate("fix(103.8636,1.2816)")
        expect(marker).to_be_in_viewport()
        page.evaluate("visible(false)")
        self.assertEqual(page.evaluate("[stopped,locks]"), [[0], 0])
        page.evaluate("fix(103.9126,1.3008)")
        expect(panel).to_contain_text("Navigation paused")
        expect(marker).to_have_count(0)
        page.evaluate("visible(true)")
        page.evaluate("fix(103.9126,1.3008,6,0,0)")
        expect(panel).to_contain_text("Finding your location")
        page.evaluate("fix(103.88,1.308)")
        expect(panel).to_contain_text("3.9 km")
        self.assertEqual(page.evaluate("locks"), 1)
        self.click("Close panel")
        self.assertEqual(page.evaluate("[stopped,locks]"), [[0, 1], 0])
        page.evaluate("visible(false);visible(true);fix(103.8636,1.2816)")
        self.assertEqual(page.evaluate("watches.length"), 2)
        expect(marker).to_have_count(0)
        self.assertFalse(self.errors)

    def test_live_location_denied_then_retry_and_page_exit(self):
        page = self.open(320)
        panel = self.watch()
        self.plan_trip()
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        page.evaluate("watches[0].bad({code:1})")
        expect(panel).to_contain_text("Location blocked")
        self.assertEqual(page.evaluate("[stopped,locks]"), [[0], 0])
        self.click("Back to route")
        self.click("Start navigation")
        page.wait_for_function("watches.length === 2")
        page.evaluate("fix(103.8636,1.2816)")
        expect(panel).to_contain_text("Turn right")
        page.set_viewport_size({"width": 667, "height": 375})
        page.wait_for_function("""() => {
            const pin = document.querySelector('.moving-position')?.getBoundingClientRect();
            const sheet = document.querySelector('dialog.workspace-panel').getBoundingClientRect();
            return pin && pin.left > sheet.right && pin.right < innerWidth;
        }""")
        self.click("Overview")
        self.click("Recenter")
        self.click("Collapse")
        expect(page.locator(".workspace-panel")).to_have_attribute(
            "data-guidance", "Turn right · In 3.5 km"
        )
        self.click("Restore")
        page.evaluate("window.dispatchEvent(new Event('pagehide'))")
        self.assertEqual(page.evaluate("[stopped,locks]"), [[0, 1], 0])
        expect(panel).to_have_count(0)
        self.assertFalse(self.errors)

    def test_live_guidance_distinguishes_mapped_path_from_pins(self):
        page = self.open(390)
        panel = self.watch()
        for label, value in [("From", "1.2816,103.8629"), ("To", "1.3008,103.9133")]:
            field = self.field(label)
            field.fill(value)
            field.press("Enter")
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        page.evaluate("fix(103.8629,1.2816)")
        expect(panel).to_contain_text("Join the route")
        expect(panel).to_contain_text("78 m away")
        page.evaluate("fix(103.8636,1.2816)")
        expect(panel).to_contain_text("Turn right")
        page.evaluate("fix(103.9126,1.3008)")
        expect(panel).to_contain_text("End of route")
        expect(panel).to_contain_text("78 m from the path")
        self.assertEqual(page.evaluate("stopped"), [0])
        self.assertFalse(self.errors)

    def test_live_server_alternative_downloads_only_the_public_graph(self):
        page = self.open(1280)
        panel = self.watch()
        self.click("Route settings")
        page.get_by_text("Calculation", exact=True).click()
        page.get_by_label("Calculate on server").check()
        self.click("Done")
        methods = []

        def calculate(route):
            methods.append(route.request.method)
            if route.request.method == "GET":
                self.assertEqual(
                    parse_qs(urlsplit(route.request.url).query), {"compress": ["gzip"]}
                )
                return route.fallback()
            request = route.request.post_data_json
            stops = [request["origin"], request["destination"]]
            route.fulfill(
                json={
                    "graph": {
                        "version": self.graph["version"],
                        "source": json.loads(self.graph["payload"])["source"],
                    },
                    "routes": [
                        {
                            "geometry": [stops[0], [103.88, 1.308], stops[1]],
                            "stops": stops,
                            "metres": 7400,
                            "minutes": 30,
                            "segments": [
                                {"metres": 3500, "attributes": {"pcn": True}},
                                {"metres": 3900, "attributes": {"pcn": True}},
                            ],
                        },
                        {
                            "geometry": stops,
                            "stops": stops,
                            "metres": 5800,
                            "minutes": 24,
                            "segments": [{"metres": 5800, "attributes": {"pcn": None}}],
                        },
                    ],
                }
            )

        page.route("**/api/graph*", calculate)
        for label, place in [("From", "Gardens by the Bay"), ("To", "East Coast Park")]:
            field = self.field(label)
            field.fill(place)
            field.press("Enter")
        self.click("Calculate on server")
        alternative = page.locator(".comparison button").nth(1)
        alternative.click()
        self.assertEqual(methods, ["POST"])
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        page.evaluate("fix(103.8636,1.2816,6,6000)")
        expect(panel).to_contain_text("5.8 km")
        page.evaluate("fix(103.88,1.308,6,5000);fix(103.88,1.308)")
        expect(panel).to_contain_text("3.9 km")
        self.click("End navigation")
        expect(alternative).to_have_attribute("aria-pressed", "true")
        self.assertEqual(methods, ["POST", "GET"])
        self.assertFalse(self.errors)

    def test_live_reroute_retains_pending_waypoints_and_original_settings(self):
        page = self.open(390)
        panel = self.watch()
        page.evaluate("""() => {
          window.jobs = [];
          const post = Worker.prototype.postMessage;
          Worker.prototype.postMessage = function(...args) {
            if (args[0]?.kind === "reroute") jobs.push(args[0].input);
            return post.apply(this,args);
          };
        }""")
        self.plan_trip()
        for n, coords in enumerate(["1.308,103.88", "1.3044,103.8963"], 1):
            self.click("Add stop")
            field = self.field("Via " + str(n))
            field.fill(coords)
            field.press("Enter")
            expect(page.locator(".comparison")).to_be_visible()
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        page.evaluate("fix(103.88,1.308);fix(103.880326,1.307928)")
        expect(panel).to_contain_text("Waypoint 2")
        page.evaluate("fix(103.70,1.35)")
        self.click("Reroute now")
        expect(panel).to_contain_text("No mapped path within 250 m")
        page.evaluate("fix(103.8881,1.2912)")
        self.click("Reroute now")
        expect(panel).to_contain_text("Distance left")
        jobs = page.evaluate("jobs")
        self.assertEqual(len(jobs), 2)
        for job in jobs:
            self.assertEqual(job["waypoints"], [[103.8963, 1.3044]])
            self.assertEqual(job["destination"], [103.9126, 1.3008])
            self.assertEqual(job["mode"], "cycling")
            self.assertEqual(job["penalties"]["pcn"], 0.5)
        self.click("End navigation")
        expect(self.field("Via 1")).to_have_value("1.308, 103.88")
        self.assertFalse(self.errors)

    def test_live_voice_requires_a_local_voice_and_an_explicit_start(self):
        page = self.open(320)
        panel = self.watch()
        page.evaluate("""() => {
          window.spoken = [];
          window.voices = [{lang:'en-US',localService:false}];
          Object.defineProperty(window, 'speechSynthesis', {value:
            Object.assign(new EventTarget(), {
              getVoices: () => voices,
              speak: (u) => spoken.push([u.text, u.voice.localService]), cancel: () => {},
            })});
          window.SpeechSynthesisUtterance = class { constructor(text) {this.text = text} };
        }""")
        self.plan_trip()
        self.click("Start navigation")
        page.wait_for_function("watches.length === 1")
        page.evaluate("fix(103.8636,1.2816)")
        voice = panel.get_by_role("button", name="Voice guidance")
        expect(voice).to_be_hidden()
        page.evaluate("""voices.push({lang:'en-SG',localService:true});
            speechSynthesis.dispatchEvent(new Event('voiceschanged'))""")
        expect(voice).to_be_in_viewport()
        self.assertEqual(page.evaluate("spoken"), [])
        self.click("Voice guidance")
        page.evaluate("fix(103.864,1.282244);fix(103.864,1.282244)")
        self.assertEqual(
            page.evaluate("spoken"),
            [["In 3.5 km, Turn right onto East Park Connector.", True]],
        )
        self.click("Voice guidance")
        page.evaluate("fix(103.9126,1.3008)")
        expect(panel).to_contain_text("You’ve arrived")
        self.assertEqual(page.evaluate("[stopped,locks,spoken.length]"), [[0], 0, 1])
        self.assertFalse(self.errors)

    def test_place_to_directions(self):
        page = self.open(390)
        self.click("Close panel")
        self.click("Search places")
        page.get_by_role("searchbox").fill("East Coast Park")
        self.click("East Coast Park")
        expect(page.get_by_text("Save place")).to_have_count(0)
        self.click("Directions")
        expect(self.field("To")).to_have_value("East Coast Park")
        self.field("From").fill("1.2816,103.8636")
        self.field("From").press("Enter")
        expect(page.locator(".comparison")).to_contain_text("7.4 km")
        self.assertFalse(self.errors)

    def test_pick_and_edit(self):
        self.pick_and_edit(1280)

    def test_phone(self):
        self.pick_and_edit(390)

    def test_short_phone(self):
        self.pick_and_edit(320)

    def expect_route_colors(self, phone, *, connector, walk):
        # Sample the exposed map, excluding the legend and results sheet.
        panel = self.page.locator(".workspace-panel").bounding_box()
        viewport = self.page.viewport_size
        left = 0 if phone else panel["x"] + panel["width"]
        clip = {
            "x": left,
            "y": 0,
            "width": viewport["width"] - left,
            "height": panel["y"] if phone else viewport["height"],
        }
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            image = Image.open(io.BytesIO(self.page.screenshot(clip=clip))).convert(
                "RGB"
            )
            colors = {color for count, color in image.getcolors(1000000) if count > 4}
            if ((0, 132, 94) in colors) == connector and (
                (217, 80, 9) in colors
            ) == walk:
                return
        self.fail(
            f"Route colors did not match the selected route ({connector=}, {walk=})"
        )

    def pick_and_edit(self, width):
        page = self.open(width)
        click = self.click
        click("Route settings")
        page.get_by_text("Calculation", exact=True).click()
        page.get_by_label("Calculate on server").check()
        click("Done")
        phone = width < 600
        page.mouse.click(*((90, 265) if phone else (680, 300)))
        page.mouse.click(*((250, 225) if phone else (800, 340)))
        before = self.field("From").input_value()
        click("Swap")
        expect(self.field("To")).to_have_value(before)
        click("Add stop")
        page.mouse.click(*((width // 2, 150) if phone else (740, 320)))
        click("Remove waypoint 1")
        self.assertFalse(self.requests)
        sent = []

        def calculate(route):
            data = route.request.post_data_json
            sent.append(data)
            x, y = data["origin"]
            stops = [[x, y + 0.001], data["destination"]]
            dx = stops[1][0] - x
            dy = stops[1][1] - y
            route.fulfill(
                json={
                    "graph": {
                        "version": self.graph["version"],
                        "source": json.loads(self.graph["payload"])["source"],
                    },
                    "routes": [
                        {
                            "geometry": [
                                stops[0],
                                [x + dx / 3, y],
                                [x + dx * 2 / 3, y + dy],
                                stops[1],
                            ],
                            "stops": stops,
                            "score": 412,
                            "metres": 412,
                            "minutes": 3,
                            "omitted": [],
                            "segments": [
                                {"metres": 140, "attributes": {"pcn": None}},
                                {
                                    "metres": 152,
                                    "attributes": {"pcn": True, "dismount": True},
                                },
                                {"metres": 120, "attributes": {"pcn": True}},
                            ],
                        },
                        {
                            "geometry": [stops[0], [x, y + dy], stops[1]],
                            "stops": stops,
                            "score": 430,
                            "metres": 570,
                            "minutes": 4,
                            "segments": [
                                {"metres": 210, "attributes": {"pcn": True}},
                                {"metres": 360, "attributes": {"pcn": True}},
                            ],
                        },
                        {
                            "geometry": stops,
                            "stops": stops,
                            "score": 478,
                            "metres": 300,
                            "minutes": 2,
                            "segments": [{"metres": 300, "attributes": {"pcn": None}}],
                        },
                    ],
                }
            )

        page.route("**/api/graph*", calculate)
        if phone:
            click("Expand")
        click("Calculate on server")
        legend = page.get_by_role("list", name="Selected route legend")
        expect(legend).to_contain_text("Walk your bike · 152 m total")
        expect(legend).to_contain_text("Park connector")
        expect(legend).to_contain_text("Other sections")
        expect(legend.locator("li.dashed")).to_have_count(1)
        expect(legend).to_be_in_viewport(ratio=1)
        self.expect_route_colors(phone, connector=True, walk=True)
        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0]["mode"], "cycling")
        self.assertEqual(
            sent[0]["penalties"],
            {
                "pcn": 0.5,
                "cycling_path": 1,
                "footpath": 3,
                "road_local": 2.5,
                "road_secondary": 2.2,
                "road_major": 2.5,
            },
        )
        self.assertNotIn("weights", sent[0])
        self.assertTrue(sent[0]["serverConsent"])
        if phone:
            expect(page.get_by_role("button", name="Expand")).to_be_visible()
        expect(page.get_by_role("button", name="Start navigation")).to_be_visible()
        rows = page.get_by_role("list", name="Route suggestions").get_by_role("button")
        expect(rows).to_have_count(3)
        expect(rows.first).to_have_attribute("aria-pressed", "true")
        self.assertLess(rows.first.bounding_box()["y"], rows.nth(1).bounding_box()["y"])
        rows.nth(1).click()
        expect(legend).to_have_text("Park connector")
        self.expect_route_colors(phone, connector=True, walk=False)
        rows.nth(2).click()
        expect(legend).to_have_text("Route")
        self.expect_route_colors(phone, connector=False, walk=False)
        click("Adjust road penalties")
        expect(page.get_by_role("slider")).to_have_count(6)
        click("Done")
        expect(rows.nth(2)).to_have_attribute("aria-pressed", "true")
        rows.first.click()
        expect(legend).to_contain_text("Walk your bike")
        expect(page.get_by_role("button", name="Highlight PCN")).to_have_count(0)
        page.get_by_text("Route details").click()
        expect(page.get_by_text("111 m from pin")).to_be_visible()
        expect(page.get_by_role("link", name="ODbL")).to_be_visible()
        click("Walking")
        self.assertEqual(len(sent), 1)
        expect(legend).to_have_count(0)
        self.expect_route_colors(phone, connector=False, walk=False)
        page.route("**/api/graph*", lambda route: route.fulfill(status=422, json={}))
        click("Calculate on server")
        expect(page.get_by_text("No eligible route.", exact=False)).to_be_visible()
        expect(page.get_by_role("button", name="Calculate on server")).to_be_enabled()
        expect(page.get_by_role("button", name="Cancel calculation")).to_be_hidden()
        click("Clear")
        expect(page.get_by_role("button", name="Calculate on server")).to_be_hidden()
        self.assertFalse(self.errors)


if __name__ == "__main__":
    unittest.main()
