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
from playwright.sync_api import sync_playwright, expect


class GuestMap(unittest.TestCase):
    def depart_fixture(self):
        page = self.page
        page.add_init_script("""navigator.geolocation.watchPosition = ok => {
            window.depart = () => {
                for (const age of [8000, 4000, 0])
                    ok({timestamp: Date.now() - age, coords: {
                        longitude: 103.825, latitude: 1.342, accuracy: 5, heading: null
                    }})
            }
            return 17
        }""")
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").click()
        page.get_by_text("Use Lornie example").click()

    def test_revoked_rerouting(self):
        page = self.page
        posts = []
        def server(route):
            if route.request.method != "POST":
                return route.abort()
            data = route.request.post_data_json
            posts.append(data)
            points = [data["origin"], data["destination"]]
            route.fulfill(json={
                "graph": {"source": {}, "version": "one"},
                "routes": [{
                    "version": "one", "geometry": points, "stops": points, "stopMetres": [0,645],
                    "segments": [{"attributes": {}, "metres": 645, "original": ["a","b"]}],
                    "score": 645, "metres": 645, "minutes": 9, "omitted": []
                }]
            })
        page.route("**/api/graph*",server)
        self.depart_fixture()
        page.get_by_label("Calculate on server").check()
        page.get_by_text("Calculate route").click()
        page.get_by_text("Start navigation").click(timeout=3000)
        page.evaluate("localStorage.removeItem('alwayspcn.routing.server'); depart()")
        expect(page.get_by_role("dialog")).to_contain_text("Could not reroute")
        self.assertEqual(len(posts), 1)

    def test_reroute(self):
        calls = self.graph_fixture(detour=True)
        page = self.page
        self.depart_fixture()
        page.get_by_text("Calculate route").click()
        page.get_by_text("Start navigation").click(timeout=3000)
        page.evaluate("depart()")
        expect(page.get_by_role("dialog")).to_contain_text("350 m remaining", timeout=2000)
        expect(page.get_by_text("Destination in 350 m")).to_be_visible()
        page.get_by_text("End navigation").click()
        self.assertEqual(len(calls), 2)

    def test_voice(self):
        self.graph_fixture()
        page = self.page
        page.set_viewport_size({"width": 320, "height": 568})
        page.emulate_media(reduced_motion="reduce")
        page.add_init_script("""
            window.spoken = []
            speechSynthesis.speak = utterance => spoken.push(utterance.text)
            speechSynthesis.cancel = () => spoken.push("cancel")
            navigator.geolocation.watchPosition = ok => {
                let time = Date.now() - 5000
                window.fix = () => ok({ timestamp: ++time, coords: {
                    longitude: 103.827931, latitude: 1.341192, heading: null, accuracy: 2
                }})
                return 1
            }
        """)
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").click()
        page.get_by_text("Use Lornie example").click()
        page.get_by_text("Calculate route").click()
        page.get_by_text("Start navigation").click(timeout=3000)
        voice = page.get_by_role("button", name="Enable voice")
        voice.click(timeout=2000)
        page.evaluate("fix(); fix(); fix()")
        expect(page.get_by_text("At destination")).to_be_visible()
        self.assertEqual(page.evaluate("spoken"), ["At destination"])
        page.get_by_role("button", name="Recenter", exact=True).click()
        dialog = page.get_by_role("dialog")
        self.assertTrue(dialog.evaluate("e => e.scrollWidth <= e.clientWidth"))
        page.get_by_role("button", name="Mute voice").click()
        self.assertEqual(page.evaluate("spoken.at(-1)"), "cancel")
        voice.click()
        page.get_by_text("End navigation").click()
        page.evaluate("fix()")
        self.assertEqual(page.evaluate("spoken.at(-1)"), "cancel")
        self.assertEqual(page.evaluate("spoken.length"), 4)

    def test_closure_during_navigation(self):
        self.graph_fixture(detour=True, close=True)
        page = self.page
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").click()
        page.get_by_text("Use Lornie example").click()
        page.get_by_text("Calculate route").click()
        page.get_by_text("Start navigation").click(timeout=3000)
        expect(page.get_by_role("dialog")).to_contain_text("Path closed")
        expect(page.get_by_label("Point 1",exact=True)).to_have_count(0)
        page.get_by_text("End navigation").click(timeout=2000)
        expect(page.get_by_text("Start navigation")).to_have_count(0)
        page.get_by_text("Calculate route").click(timeout=2000)
        expect(page.get_by_role("dialog")).to_contain_text("700 m")

    def test_foreground(self):
        self.graph_fixture()
        page = self.page
        page.add_init_script("""navigator.geolocation.watchPosition = (ok, fail) => {
            window.deny = () => fail({ code: 1 })
            return 17
        }
        navigator.geolocation.clearWatch = id => window.cleared = id
        """)
        page.add_init_script("Object.defineProperty(window, 'speechSynthesis', { value: undefined })")
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").click()
        page.get_by_text("Use Lornie example").click()
        page.get_by_text("Calculate route").click()
        page.get_by_text("Start navigation").click(timeout=2000)
        expect(page.get_by_role("button", name="Voice unavailable")).to_be_disabled()
        page.evaluate("deny()")
        dialog = page.get_by_role("dialog")
        expect(dialog).to_contain_text("Location permission denied")
        page.context.set_offline(True)
        expect(dialog).to_contain_text("Offline")
        expect(dialog).to_contain_text("645 m remaining")
        page.get_by_text("End navigation").click()
        self.assertEqual(page.evaluate("window.cleared"), 17)
        expect(page.get_by_text("Calculate route")).to_be_visible()

    def test_interrupted(self):
        calls = self.graph_fixture()
        page = self.page
        page.goto(self.url)
        plan = page.get_by_role("button",name="Plan route")
        plan.click()
        example = page.get_by_text("Use Lornie example")
        example.click()
        run = page.get_by_text("Calculate route")
        run.click()
        dialog = page.get_by_role("dialog")
        expect(dialog).to_contain_text("645 m")
        # Simulate a tab lost midway through checking the cached graph.
        page.evaluate("() => { crypto.subtle.digest = () => new Promise(() => {}) }")
        run.click()
        expect(dialog).to_contain_text("Checking routing graph", timeout=1500)
        page.reload()
        plan.click()
        expect(page.get_by_text("Local calculation was interrupted", exact=False)).to_be_visible(timeout=1000)
        expect(page.get_by_label("Calculate on server")).not_to_be_checked()
        self.assertEqual(len(calls),2)
        example.click()
        page.get_by_text("Retry on device").click(timeout=1500)
        expect(dialog).to_contain_text("Cached")
        self.assertEqual(len(calls),3)

    def test_execution(self):
        page = self.page
        calls = []
        def offline(route):
            calls.append((route.request.method,route.request.url))
            route.abort()
        page.route("**/api/graph*", offline)
        page.goto(self.url)
        plan = page.get_by_role("button",name="Plan route")
        plan.click()
        option = page.get_by_label("Calculate on server")
        expect(option).not_to_be_checked(timeout=1000)
        option.check()
        page.reload()
        plan.click()
        expect(option).to_be_checked()
        page.get_by_text("Use Lornie example").click()
        run = page.get_by_text("Calculate route")
        run.click()
        expect(page.get_by_role("dialog")).to_contain_text("Server unavailable", timeout=2000)
        self.assertEqual(calls,[("POST",self.url+"api/graph")])
        option.uncheck()
        page.route(self.url+"api/session", lambda r:r.fulfill(json={"account":{"id":"member","admin":False},"google":True}))
        page.reload()
        plan.click()
        expect(option).not_to_be_checked()
        option.check()
        page.reload()
        plan.click()
        expect(option).to_be_checked()
        option.uncheck()
        page.get_by_text("Use Lornie example").click()
        run.click()
        expect(page.get_by_role("dialog")).to_contain_text("Graph unavailable")
        self.assertEqual([method for method,_ in calls],["POST","GET"])

    def test_rainfall(self):
        self.assertEqual(self.page.request.get(self.url+"api/rainfall").status, 403)
        page = self.page
        page.route(self.url+"api/session", lambda r: r.fulfill(json={"account":{"id":"member","admin":False},"google":True}))
        page.on("dialog", lambda d: d.accept())
        requests = []
        def rainfall(route):
            requests.append(route)
            route.fulfill(json={"code":0, "accessed":1797382800000, "data":{
                "stations":[{"id":str(i),"name":name,"location":{"longitude":103.833+i*.05,"latitude":1.336}}
                            for i,name in enumerate(["Hill","Lake"])],
                "readingType":"TB1 Rainfall 5 Minute Total F","readingUnit":"mm",
                "readings":[{"timestamp":"2026-12-16T11:35:00+08:00","data":[{"stationId":"0","value":0}]}]}})
        page.route("**/api/rainfall*", rainfall)
        page.goto(self.url)
        button = lambda name: page.get_by_role("button", name=name, exact=True)
        button("Plugins").click()
        button("Enable Weather").click(timeout=2500)
        button("Rainfall").click(timeout=2000)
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
        button("Plugins").click()
        button("Disable Weather").click()
        expect(button("Hill · 0 mm")).to_have_count(0)
        expect(page.get_by_role("link", name="NEA/MSS Rainfall")).to_have_count(0)
        expect(button("Rainfall")).to_have_count(0)
        expect(button("Plan route")).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_stale_workspace(self):
        page = self.page
        page.add_init_script("window.WebSocket = class {constructor(){window.feed=this}}")
        page.route(self.url+"api/session", lambda r:r.fulfill(json={"account":{"id":"member","admin":False},"google":True}))
        saved = {"enabled":["old","pcn-overlay","routing"], "pins":["old","routing","pcn-overlay"],
                 "preferences":{"pcn-overlay":{"visible":False}, "mapping":{"style":"dark"}}}
        writes = []
        def workspace(route):
            if route.request.method == "PUT":
                writes.append(route.request.post_data_json)
            route.fulfill(json=saved)
        page.route(self.url+"api/workspace",workspace)
        page.goto(self.url)
        page.evaluate("""feed.onmessage({data:'{"pcn-overlay":{"available":false}}'})""")
        style = page.get_by_label("Map style")
        expect(style).to_have_value("dark")
        layer = page.get_by_role("button", name="Park connectors", exact=True)
        expect(layer).to_have_count(0)
        expect(page.get_by_role("button",name="Plan route")).to_be_visible(timeout=2000)
        self.assertFalse(writes)
        with page.expect_response("**/api/workspace"):
            style.select_option("classic")
        self.assertEqual(writes[-1]["preferences"]["pcn-overlay"], {"visible":False})
        page.evaluate("feed.onmessage({data:'{}'})")
        layer.click()
        expect(page.get_by_label("Show paths")).not_to_be_checked()
        expect(style).to_have_value("classic")

    @classmethod
    def setUpClass(cls):
        server = subprocess.Popen(
            ["bun", "server.ts"],
            env={**os.environ, "PORT": "0", "ALWAYSPCN_PUBLIC_AREA": "trial", "ALWAYSPCN_PUBLIC_GRAPH": ""},
            stdout=subprocess.PIPE,
            text=True,
        )
        cls.addClassCleanup(server.wait)
        cls.addClassCleanup(server.terminate)
        cls.url = server.stdout.readline().strip()
        server.stdout.close()
        playwright = cls.enterClassContext(sync_playwright())
        cls.browser = playwright.chromium.launch()
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.page = self.browser.new_page(
            reduced_motion="reduce",
            has_touch=self._testMethodName in ("test_phone_back", "test_waypoints", "test_touch"),
        )
        self.addCleanup(self.page.close)
        self.tiles = []
        self.unexpected = []
        self.page.on(
            "response",
            lambda r: self.unexpected.append(r.url) if r.status >= 400 else None,
        )
        self.page.route("**/*", self.respond)
        choices = {"enabled":["mapping","pcn-overlay","routing"],"pins":["pcn-overlay","routing"],"preferences":{}}
        def workspace(route):
            if route.request.method == "PUT":
                choices.update(route.request.post_data_json)
            route.fulfill(json=choices)
        self.workspace_response = workspace
        self.page.route(self.url+"api/workspace",workspace)
        self.page.on("pageerror", lambda error: self.unexpected.append(str(error)))

    def respond(self, route):
        url = route.request.url
        if url.startswith(self.url + "api/pcn?"):
            return route.fulfill(json=self.connector())
        if url.partition("?")[0] in {
            self.url + path for path in ("", "api/session", "api/plugins", "guest.css", "guest.js", "tiles.worker.js")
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

    def test_saved(self):
        page = self.page
        page.add_init_script("window.WebSocket = class {constructor(){window.feed=this;setTimeout(()=>this.onmessage({data:'{}'}),0)}}")
        page.set_default_timeout(5000)
        button = lambda name: page.get_by_role("button", name=name, exact=True)
        session = {"account": None, "google": True}
        page.route(self.url+"api/session",lambda r:r.fulfill(json=session))
        page.goto(self.url)
        button("Plan route").click()
        button("Use Lornie example").click()
        button("Prefer PCN").click()
        button("Save profile").click()
        button("Cancel").click()
        expect(page.get_by_role("slider")).to_have_value("1")
        expect(button("Calculate route")).to_be_enabled()
        items = {}
        def saved(route):
            account = route.request.headers["x-account"]
            objects = items.setdefault(account, {})
            if route.request.method == "PUT":
                item = route.request.post_data_json
                objects[item["id"]] = item
            route.fulfill(json=list(objects.values()))
        page.route(self.url+"api/saved", saved)
        session["account"] = {"id":"first", "admin":False}
        page.reload()
        expect(page.locator(".signed-in")).to_be_visible()
        button("Plan route").click()
        button("Prefer PCN").click()
        def keep(label, name):
            page.once("dialog",lambda d:d.accept(name))
            with page.expect_response(lambda r:r.url.endswith("api/saved") and r.request.method=="PUT"):
                button(label).click()
        keep("Save profile","Green")
        button("Saved").click()
        keep("Rename","Parks")
        expect(button("Parks")).to_be_visible()
        keep("Duplicate","Weekend")
        page.reload()
        expect(page.locator(".signed-in")).to_be_visible()
        button("Saved").click()
        page.set_viewport_size({"width":390,"height":844})
        button("Weekend").click()
        button("Use Lornie example").click()
        button("Add waypoint").click()
        button("Use map centre").click()
        page.get_by_label("Travel mode").select_option("cycling")
        keep("Save route","Ride")
        button("Search places").click()
        button("East Coast Park").click()
        keep("Save place","Beach")
        button("Saved").click()
        page.evaluate("""feed.onmessage({data:'{"routing":{"available":false}}'})""")
        expect(button("Ride")).to_have_count(0)
        expect(button("Beach")).to_be_visible()
        page.evaluate("feed.onmessage({data:'{}'})")
        expect(button("Ride")).to_be_visible()
        button("Beach").click()
        expect(page.get_by_role("heading",name="East Coast Park")).to_be_visible()
        button("Saved").click()
        button("Map").click()
        button("Plugins").click()
        button("Plan route").click()
        page.get_by_label("Calculate on server").check()
        button("Saved").click()
        button("Ride").click()
        expect(page.get_by_label("Calculate on server")).to_be_checked()
        expect(page.get_by_label("Travel mode")).to_have_value("cycling")
        expect(button("Remove waypoint 1")).to_be_visible()
        expect(page.get_by_role("slider")).to_have_value("1")
        page.route(self.url+"api/auth/sign-out",lambda r:r.fulfill(json={}))
        button("Account").click()
        session["account"] = None
        button("Log out").click()
        expect(button("Saved")).to_be_visible()
        button("Plan route").click()
        expect(page.get_by_role("slider")).to_have_value("0")
        session["account"] = {"id":"second","admin":False}
        page.reload()
        expect(page.locator(".signed-in")).to_be_visible()
        button("Saved").click()
        expect(page.get_by_role("dialog")).to_contain_text("Nothing saved")
        self.assertEqual([], self.unexpected)

    def test_account_workspace(self):
        page = self.page
        page.route(self.url+"api/session",lambda r:r.fulfill(json={"account":{"id":"member","admin":False},"google":True}))
        page.goto(self.url)
        button = lambda name: page.get_by_role("button", name=name, exact=True)
        button("Plugins").click()
        button("Move Routing up").click(timeout=2000)
        button("Close panel").click()
        page.get_by_label("Map style").select_option("dark")
        button("Park connectors").click()
        page.get_by_label("Opacity").fill("55")
        with page.expect_response(lambda r: r.url.endswith("api/workspace") and r.request.method=="PUT" and '"visible":false' in r.request.post_data):
            page.get_by_label("Show paths").uncheck()
        page = self.browser.new_page(viewport={"width": 390, "height": 800})
        self.addCleanup(page.close)
        page.route("**/*", self.respond)
        page.route(self.url+"api/workspace", self.workspace_response)
        page.route(self.url+"api/session",lambda r:r.fulfill(json={"account":{"id":"member","admin":False},"google":True}))
        page.goto(self.url)
        expect(page.get_by_label("Map style")).to_have_value("dark")
        rail = page.get_by_role("navigation", name="Shortcuts")
        expect(rail.get_by_role("button")).to_have_text(["Plan route"])
        button("Plugins").click()
        button("Park connectors").click()
        expect(page.get_by_label("Show paths")).not_to_be_checked()
        expect(page.get_by_label("Opacity")).to_have_value("55")
        self.assertEqual([], self.unexpected)

    def test_plugin_registry(self):
        # Even a forged admin control cannot mutate settings without a session.
        request = self.page.request
        response = request.post(self.url + "api/plugins", data={"id":"pcn-overlay","available":False})
        self.assertEqual(response.status, 401)
        self.assertEqual(request.get(self.url + "api/plugins").json(), {})
        self.page.route(self.url+"api/session",lambda r:r.fulfill(json={"account":{"id":"test","admin":True},"google":True}))
        self.page.goto(self.url+"#plugins")
        settings = self.page.get_by_role("article").filter(has_text="Routing")
        expect(settings.get_by_label("Guest default")).to_be_disabled()
        expect(settings.get_by_label("Available globally")).to_be_enabled()
        self.page.once("dialog",lambda d:d.dismiss())
        self.page.get_by_role("button",name="Disable Park connectors").click()
        layer = self.page.get_by_role("button",name="Park connectors",exact=True)
        expect(layer).to_be_visible()
        self.page.once("dialog",lambda d:d.accept())
        self.page.get_by_role("button",name="Disable Park connectors").click()
        expect(layer).to_have_count(0)
        self.page.once("dialog",lambda d:d.accept())
        self.page.get_by_role("button",name="Enable Park connectors").click()
        expect(layer).to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_plugin_revocation(self):
        self.page.add_init_script("window.WebSocket = class {constructor(){window.feed=this}}")
        self.page.goto(self.url)
        self.page.evaluate("feed.onmessage({data:'{}'})")
        style = self.page.get_by_label("Map style")
        style.select_option("dark")
        layer = self.page.get_by_role("button", name="Park connectors")
        layer.click(timeout=3000)
        self.page.evaluate("""feed.onmessage({data:'{"pcn-overlay":{"available":false}}'})""")
        expect(layer).to_have_count(0)
        expect(self.page.get_by_role("dialog")).to_have_count(0)
        self.page.get_by_role("button", name="Plugins", exact=True).click()
        expect(self.page.get_by_role("dialog")).to_contain_text("suspended")
        self.page.evaluate("feed.onmessage({data:'{}'})")
        expect(layer).to_be_visible()
        expect(style).to_have_value("dark")
        self.page.get_by_role("button", name="Close panel").click()
        plan = self.page.get_by_role("button", name="Plan route")
        plan.click()
        expect(self.page.get_by_label("Travel mode")).to_be_visible()
        self.page.evaluate("""feed.onmessage({data:'{"routing":{"available":false}}'})""")
        expect(plan).to_have_count(0)
        expect(self.page.get_by_role("dialog")).to_have_count(0)
        expect(layer).to_be_visible()
        self.page.evaluate("feed.onmessage({data:'{}'})")
        expect(plan).to_be_visible()
        self.assertEqual([], self.unexpected)

    def graph_fixture(self, pcn=True, detour=False, close=False):
        import hashlib
        import json

        calls = []
        network = {
            "attributes": {"schema":"pcn.v1","pcn":True} if pcn else None,
            "schema": "routing.v1", "expires": "2099-01-01",
            "nodes": {"a": [103.822176,1.340493],"b":[103.827931,1.341192]},
            "edges": [{"from":"a","to":"b","metres":645,"modes":["walking","cycling"]}],
            "source": {"attribution":"Test Tracks","sourceUrl":"https://example.org/",
                       "accessed":"2026-12-16","licence":"Test licence","licenceUrl":"https://example.org/"},
            "warning":"Trial only"
        }
        if detour:
            network["nodes"]["c"] = [103.825, 1.342]
            network["edges"].extend([
                {"from":"a","to":"c","metres":350,"modes":["walking"]},
                {"from":"c","to":"b","metres":350,"modes":["walking"],"attributes":{"pcn":False}},
            ])
        def download(route):
            calls.append(route.request.url)
            if len(calls)>1 and not close:
                return route.abort()
            if len(calls)==2:
                network["edges"].pop(0)
            payload = json.dumps(network)
            route.fulfill(json={"version":hashlib.sha256(payload.encode()).hexdigest(),"payload":payload})
        page = self.page
        page.route("**/api/graph*",download)
        return calls

    def test_route_while_tiles_pending(self):
        self.graph_fixture()
        page = self.page
        page.set_viewport_size({"width": 1280, "height": 800})
        stalled = []
        page.route("**/test/**/*.pbf", stalled.append)
        page.goto(self.url, wait_until="domcontentloaded")
        page.get_by_role("button", name="Plan route").click()
        page.get_by_text("Use Lornie example").click()
        page.get_by_role("button",name="Calculate route").click()
        expect(page.get_by_role("dialog")).to_contain_text("645 m")
        page.wait_for_timeout(700)
        shot = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
        page.unroute("**/test/**/*.pbf")
        self.assertTrue(stalled)
        for request in stalled:
            request.abort()
        # The blue route must span the gap between the markers without waiting for tiles.
        crop = shot.crop((560, 100, 1040, 700))
        blue = sum(count for count, (r, g, b) in crop.getcolors(480 * 600)
                   if r < 15 and 80 < g < 110 and b > 170)
        self.assertGreater(blue, 500)

    def test_planner_width(self):
        page = self.page
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").click()
        page.get_by_text("Use Lornie example").click()
        for width, height in [(1280, 720), (320, 568)]:
            page.set_viewport_size({"width": width, "height": height})
            slider = page.get_by_role("slider")
            expect(slider).to_be_visible()
            dialog = page.get_by_role("dialog")
            self.assertEqual(dialog.evaluate("""panel => [panel, ...panel.querySelectorAll("*")]
                .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
                .map(el => el.tagName)"""), [], width)

    def test_plan(self):
        calls = self.graph_fixture()
        self.page.set_viewport_size({"width": 390, "height": 844})
        page = self.page
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").click(timeout=2000)
        page.get_by_label("Travel mode").select_option("cycling")
        page.get_by_text("Use Lornie example").click()
        self.assertEqual(calls,[])
        calculate = page.get_by_role("button",name="Calculate route")
        calculate.click()
        dialog = page.get_by_role("dialog")
        expect(dialog).to_contain_text("645 m")
        expect(dialog).to_contain_text("Trial only")
        expect(dialog).to_contain_text("Test Tracks")
        expect(page.get_by_label("Point 1",exact=True)).to_be_visible()
        page.get_by_text("Highlight PCN").click()
        expect(page.get_by_text("Highlight PCN")).to_have_attribute("aria-pressed", "true")
        calculate.click()
        expect(dialog).to_contain_text("Cached")
        page.route("**/api/graph*", lambda r: r.fulfill(status=403))
        calculate.click()
        expect(dialog).to_contain_text("Graph unavailable", timeout=1000)
        self.unexpected.remove(calls[0])
        page.keyboard.press("Escape")
        expect(page.get_by_label("Point 1",exact=True)).to_have_count(0)
        self.assertEqual(self.unexpected,[])

    def test_waypoints(self):
        calls = self.graph_fixture()
        page = self.page
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").tap(timeout=2500)
        page.get_by_label("Travel mode").select_option("cycling")
        page.get_by_text("Use Lornie example").tap()
        start, end = [page.get_by_label(f"Point {n}", exact=True).bounding_box() for n in (1, 2)]
        for fraction in (0.7, 0.3):
            page.get_by_text("Add waypoint", exact=True).tap(timeout=2000)
            page.touchscreen.tap(*[
                start[axis] + (end[axis] - start[axis]) * fraction + start[size] / 2
                for axis, size in (("x", "width"), ("y", "height"))
            ])
        calculate = page.get_by_text("Calculate route")
        calculate.tap()
        dialog = page.get_by_role("dialog")
        expect(dialog).to_contain_text("Leg 2")
        expect(page.get_by_label("Point 4", exact=True)).to_be_visible()
        page.get_by_role("button", name="Move waypoint 2 up").press("Enter")
        calculate.press("Enter")
        expect(dialog).to_contain_text("645 m")
        page.get_by_role("button", name="Remove waypoint 1").tap()
        expect(page.get_by_label("Point 4", exact=True)).to_have_count(0)
        expect(dialog).not_to_contain_text("645 m")
        self.assertEqual(len(calls), 2)
        self.assertEqual(self.unexpected, [])

    def test_missing_pcn(self):
        self.graph_fixture(pcn=False)
        page = self.page
        page.goto(self.url)
        page.get_by_role("button", name="Plan route").click(timeout=2000)
        page.get_by_text("Prefer PCN", exact=True).click()
        page.get_by_text("Use Lornie example").click()
        page.get_by_text("Calculate route").click()
        dialog = page.get_by_role("dialog")
        expect(dialog).to_contain_text("645 m unknown")
        expect(dialog).to_contain_text("PCN preference skipped", timeout=1000)
        expect(page.get_by_text("Highlight PCN")).to_have_count(0)
        expect(page.get_by_role("slider",name="Park connectors")).to_have_value("1")
        self.assertEqual(self.unexpected, [])

    def test_plan_without_maplibre(self):
        self.graph_fixture(detour=True)
        script = subprocess.check_output(
            ["bun", "build", "routing/index.ts", "--loader", ".css:text"]
        )
        self.page.route(
            self.url + "guest.js*",
            lambda r: r.fulfill(
                content_type="application/javascript",
                body=script + b"""
                const tool = routing.contribute((params, signal) => fetch("./api/graph?" + params, {signal}));
                const sketch = {
                    center: () => window.centre || [103.827931,1.341192],
                    select: callback => window.pick = callback,
                    draw: (points,line,highlight) => {window.path = line || []; window.highlight=highlight},
                    fit: points => window.bounds = points
                };
                window.closeTool = tool.open(document.querySelector("main"),sketch);
                """,
            ),
        )
        page = self.page
        page.goto(self.url)
        self.assertEqual(self.unexpected, [])
        page.get_by_text("Prefer PCN",exact=True).click(timeout=1500)
        slider = page.get_by_role("slider",name="Park connectors")
        expect(slider).to_have_value("1")
        page.evaluate("pick([103.822176,1.340493])")
        page.get_by_text("Use map centre").click()
        page.get_by_label("Score tolerance").select_option("100", timeout=1500)
        page.get_by_text("Calculate route").click()
        expect(page.get_by_role("main")).to_contain_text("645 m")
        self.assertEqual(page.evaluate("window.path"), [[103.822176,1.340493],[103.827931,1.341192]])
        self.assertEqual(page.evaluate("window.bounds"), page.evaluate("window.path"))
        expect(page.get_by_role("main")).to_contain_text("100% PCN · 0 m unknown")
        page.get_by_text("Highlight PCN").click()
        self.assertEqual(page.evaluate("window.highlight"), [page.evaluate("window.path")])
        page.get_by_role("button", name="Route 2").click(timeout=1500)
        expect(page.get_by_role("main")).to_contain_text("50% PCN")
        self.assertEqual(page.evaluate("window.path[1]"), [103.825, 1.342])
        expect(slider).to_have_value("1")
        slider.press("Home")
        expect(slider).to_have_value("-1")
        self.assertEqual(page.evaluate("window.path"), [])
        page.get_by_text("Neutral",exact=True).click()
        expect(slider).to_have_value("0")
        page.get_by_text("Add waypoint", exact=True).press("Enter")
        centre = page.get_by_text("Use map centre")
        for longitude in (103.826, 103.824):
            page.evaluate("lng => window.centre = [lng,1.3408]", longitude)
            centre.press("Enter")
        calculate = page.get_by_text("Calculate route")
        calculate.press("Enter")
        expect(page.get_by_role("main")).to_contain_text("Leg 2")
        self.assertEqual(page.evaluate("window.path"), [])
        page.get_by_role("button", name="Move waypoint 1 down").press("Enter")
        calculate.press("Enter")
        expect(page.get_by_role("main")).to_contain_text("645 m")
        path = page.evaluate("window.path")
        self.assertEqual(len(path), 4)
        self.assertLess(path[1][0], path[2][0])
        page.get_by_role("button", name="Remove waypoint 2").press("Enter")
        self.assertEqual(page.evaluate("window.path"), [])
        page.evaluate("closeTool()")
        self.assertEqual(page.evaluate("window.path"), [])
        self.assertEqual(self.unexpected, [])

    def test_cancel_sign_in(self):
        self.page.goto(self.url)
        style = self.page.get_by_label("Map style")
        style.select_option("dark")
        account = self.page.get_by_role("button", name="Account", exact=True)
        account.click(timeout=2500)
        expect(self.page.get_by_role("dialog")).to_contain_text("Google")
        self.page.get_by_role("button", name="Cancel").click()
        expect(style).to_have_value("dark")
        expect(account).to_be_focused()
        self.assertEqual([], self.unexpected)

    def test_sign_in_preserves_active_map(self):
        session = {"account": None, "google": True}
        self.page.route(self.url + "api/session", lambda r: r.fulfill(json=session))

        def login(route):
            session["account"] = {"id": "new-account", "admin": False}
            route.fulfill(json={"url": self.url + "auth-return"})

        self.page.route(self.url + "api/auth/sign-in/social", login)
        self.page.goto(self.url)
        style = self.page.get_by_label("Map style")
        expect(style).to_have_value("light")
        style.select_option("dark")
        trigger = self.page.get_by_role("button", name="Account", exact=True)
        trigger.click()
        self.page.get_by_role("button", name="Sign in with Google").click()
        expect(self.page.get_by_role("dialog")).not_to_be_visible()
        expect(style).to_have_value("dark")
        trigger.click()
        expect(self.page.get_by_role("dialog")).to_contain_text("new-account")
        self.assertEqual([], self.unexpected)

    def test_logout_shared_device(self):
        session = {"account": {"id": "first-person", "admin": False}, "google": True}
        self.page.route(self.url + "api/session", lambda r: r.fulfill(json=session))

        def logout(route):
            session["account"] = None
            route.fulfill(json={"success": True})

        self.page.route(self.url + "api/auth/sign-out", logout)
        self.page.goto(self.url)
        self.page.get_by_label("Map style").select_option("dark")
        trigger = self.page.get_by_role("button", name="Account", exact=True)
        trigger.click()
        expect(self.page.get_by_role("dialog")).to_contain_text("first-person")
        self.page.get_by_role("button", name="Log out").click()
        expect(self.page.get_by_label("Map style")).to_have_value("light")
        trigger.click()
        expect(self.page.get_by_role("dialog")).to_contain_text("Sign in with Google")
        expect(self.page.locator("body")).not_to_contain_text("first-person")
        self.assertEqual([], self.unexpected)

    def test_publication_transition(self):
        data = self.connector()
        data["metadata"]["freshness"] = "stale"
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        self.expect_map_color(lambda rgb: rgb[1] > rgb[0] + 65)
        expect(self.page.get_by_role("button", name="Park connectors")).to_contain_text(
            "Stale", timeout=1500
        )
        self.page.mouse.click(640, 360)
        dialog = self.page.get_by_role("dialog")
        expect(dialog).to_contain_text("v1")
        data["metadata"]["freshness"] = "expired"
        self.page.get_by_role("button", name="Zoom in").click()
        expect(dialog).to_contain_text("Expired")
        expect(dialog).not_to_contain_text("Kallang")
        self.expect_map_color(lambda rgb: rgb[0] > 200)
        self.assertEqual([], self.unexpected)

    def test_share_segment_at_coverage_edge(self):
        data = self.connector()
        data["features"][0]["geometry"]["coordinates"] = [[104.149, 1.52], [104.15, 1.52]]
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.goto(self.url + "#map=1.52,104.1495,15")
        self.expect_map_color(lambda rgb: rgb[1] > rgb[0] + 65)
        self.page.mouse.click(640, 360)
        link = self.page.get_by_role("link", name="Segment link").get_attribute("href", timeout=1500)
        self.page.goto("about:blank")
        self.page.goto(link)
        expect(self.page.get_by_role("dialog")).to_contain_text("Kallang Park Connector")
        self.expect_map_color(lambda rgb: rgb[2] > rgb[1] + 90)

    def test_segment_link(self):
        self.page.goto(self.url + "#map=1.32154,103.867642,15&pcn=v1.15043")
        dialog = self.page.get_by_role("dialog")
        expect(dialog).to_contain_text("Kallang Park Connector", timeout=2000)
        href = dialog.get_by_role("link", name="Segment link").get_attribute("href")
        self.assertIn("pcn=v1.15043", href)
        self.page.goto(href.replace("v1.", "v2."))
        self.page.reload()
        expect(self.page.get_by_role("button", name="Park connectors")).to_be_visible()
        self.page.wait_for_load_state("networkidle")
        expect(dialog).not_to_be_visible()
        self.assertEqual([], self.unexpected)

    def test_credits(self):
        for width in (320, 600, 820):
            self.page.set_viewport_size({"width": width, "height": 568})
            self.page.goto(self.url)
            expect(self.page.get_by_text("Accessed 2026-12-16", exact=False).last).to_be_in_viewport(timeout=1500)
            for name in ("NParks Tracks", "Licence", "OpenStreetMap contributors"):
                link = self.page.get_by_role("link", name=name)
                expect(link).to_be_in_viewport(ratio=1)
                link.click(trial=True, timeout=1000)

    def test_layer_settings(self):
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        self.expect_map_color(lambda rgb: rgb[1] > rgb[0] + 65)
        trigger = self.page.get_by_role("button", name="Park connectors")
        trigger.click(timeout=2000)
        self.page.get_by_label("Show paths").uncheck()
        self.expect_map_color(lambda rgb: rgb[0] > 200)
        self.page.get_by_label("Layer order").select_option("above")
        self.page.get_by_label("Opacity").fill("50")
        self.page.get_by_label("Show paths").check()
        self.page.keyboard.press("Escape")
        self.expect_map_color(lambda rgb: 100 < rgb[0] < 155)
        self.page.get_by_label("Map style").select_option("dark")
        self.expect_map_color(lambda rgb: 10 < rgb[0] < 28)
        trigger.click()
        expect(self.page.get_by_label("Layer order")).to_have_value("above")
        expect(self.page.get_by_label("Opacity")).to_have_value("50")
        self.assertEqual([], self.unexpected)

    def test_indicative_loop(self):
        data = self.connector()
        data["metadata"]["supplement"] = {
            "attribution": "NParks Park Connector Loop", "sourceUrl": "https://data.gov.sg/loop",
        }
        line = data["features"][0]
        line["id"] = 2147561234
        line["properties"] = {"source": "loop", "name": "Punggol Park Connector"}
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.set_viewport_size({"width": 320, "height": 568})
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        expect(self.page.get_by_role("link", name="NParks Park Connector Loop")).to_be_in_viewport(ratio=1)
        self.expect_map_color(lambda rgb: rgb[2] > rgb[1] + 40)
        self.page.mouse.click(160, 284)
        dialog = self.page.get_by_role("dialog")
        expect(dialog).to_contain_text("Punggol Park Connector")
        expect(dialog).to_contain_text("Indicative")
        expect(dialog).to_contain_text("Cycling unknown")
        self.assertEqual([], self.unexpected)

    def test_master_plan(self):
        data = self.connector()
        data["metadata"]["plan"] = {
            key: {"attribution": "URA " + key, "sourceUrl": "https://data.gov.sg/" + key}
            for key in ("connectors", "cycling")
        }
        line = data["features"][0]
        data["metadata"]["supplement"] = {"attribution": "NParks Park Connector Loop", "sourceUrl": "https://data.gov.sg/loop"}
        self.page.set_viewport_size({"width": 320, "height": 568})
        line["id"] = 8589934600
        line["properties"] = {"source": "PLANNED"}
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        expect(self.page.get_by_role("link", name="URA cycling")).to_be_in_viewport()
        route = self.page.get_by_role("button", name="Plan route").bounding_box()
        layer = self.page.get_by_role("button", name="Park connectors").bounding_box()
        self.assertLessEqual(route["y"] + route["height"], layer["y"])
        self.page.get_by_role("button", name="Park connectors").click()
        credit = self.page.locator(".credit").bounding_box()
        panel = self.page.get_by_role("dialog").bounding_box()
        self.assertLessEqual(panel["y"] + panel["height"], credit["y"])
        expect(self.page.get_by_label("URA PCN · status unknown")).to_be_checked()
        expect(self.page.get_by_label("Existing cycling")).not_to_be_checked()
        self.page.get_by_label("Planned cycling").check()
        self.page.keyboard.press("Escape")
        self.expect_map_color(lambda rgb: rgb[0] > rgb[1] + 90)
        self.page.mouse.click(160, 284)
        expect(self.page.get_by_role("dialog")).to_contain_text("Planned cycling")
        self.assertEqual([], self.unexpected)

    def test_status_filter(self):
        data = self.connector()
        data["metadata"]["plan"] = {
            key: {"attribution": "URA " + key, "sourceUrl": "https://data.gov.sg/" + key}
            for key in ("connectors", "cycling")
        }
        data["features"].append({
            **data["features"][0], "id": 8589970958,
            "properties": {"source": "CONFLICT", "sourceIds": [36366, 36367]},
        })
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        expect(self.page.get_by_role("link", name="URA cycling")).to_be_visible()
        self.page.get_by_role("button", name="Park connectors").click()
        status = self.page.get_by_label("Status", exact=True)
        status.select_option(label="Existing", timeout=1500)
        expect(self.page.get_by_label("Existing cycling")).to_be_checked()
        expect(self.page.get_by_label("URA PCN · status unknown")).not_to_be_checked()
        status.select_option(label="Planned")
        expect(self.page.get_by_label("Planned cycling")).to_be_checked()
        expect(self.page.get_by_label("NParks Tracks")).not_to_be_checked()
        expect(self.page.get_by_label("Conflicting status")).not_to_be_checked()
        self.expect_map_color(lambda rgb: min(rgb)>200)
        status.select_option(label="Conflicting")
        self.page.keyboard.press("Escape")
        self.expect_map_color(lambda rgb: rgb[0]>rgb[1]+40)
        self.page.mouse.click(640,360)
        expect(self.page.get_by_role("dialog")).to_contain_text("36366, 36367")
        self.assertEqual([], self.unexpected)

    def test_section_evidence(self):
        data = self.connector()
        review = {"title":"PIE crossing","note":"Bridge under construction","status":"planned",
                  "checked":"2026-12-16","url":"https://www.ura.gov.sg/bridge"}
        data["metadata"]["sectionReviews"] = [review]
        data["metadata"]["plan"] = {
            key: {"attribution": "URA " + key, "sourceUrl": "https://data.gov.sg/" + key}
            for key in ("connectors", "cycling")
        }
        data["features"][0]["properties"] = {"source":"PCN","review":review}
        self.page.route(self.url + "api/pcn?*", lambda r: r.fulfill(json=data))
        self.page.goto(self.url + "#map=1.32154,103.867642,15")
        expect(self.page.get_by_role("link", name="URA cycling")).to_be_visible()
        self.page.get_by_role("button", name="Park connectors").click()
        status = self.page.get_by_label("Status",exact=True)
        status.select_option(label="Unverified")
        self.expect_map_color(lambda rgb: min(rgb)>200)
        status.select_option(label="Planned")
        self.page.keyboard.press("Escape")
        self.expect_map_color(lambda rgb: rgb[0]>rgb[1]+90)
        self.page.mouse.click(640,360)
        dialog = self.page.get_by_role("dialog")
        expect(dialog).to_contain_text("Bridge under construction")
        expect(dialog.get_by_role("link",name="Project evidence")).to_have_attribute("href",review["url"])
        self.assertEqual([], self.unexpected)

    def test_connector(self):
        prefix = self.url + "proxy/3000/"
        self.page.route(
            prefix + "**",
            lambda r: r.fulfill(
                response=r.fetch(url=self.url + r.request.url.removeprefix(prefix))
            ),
        )
        self.page.route(
            prefix + "api/pcn?*", lambda r: r.fulfill(json=self.connector())
        )
        self.page.goto(prefix + "#map=1.32154,103.867642,15")
        expect(self.page.get_by_role("link", name="NParks Tracks")).to_be_in_viewport()
        self.expect_map_color(lambda rgb: rgb[1] > rgb[0] + 65)
        self.page.mouse.click(640, 360)
        dialog = self.page.get_by_role("dialog")
        expect(dialog).to_contain_text("Kallang Park Connector")
        expect(dialog).to_contain_text("Cycling unknown")
        expect(dialog).to_contain_text("NParks reports", timeout=500)
        expect(dialog).to_contain_text("Singapore Open Data Licence")
        expect(dialog).to_contain_text("Fresh")
        self.expect_map_color(lambda rgb: rgb[2] > rgb[1] + 90)
        self.assertEqual([], self.unexpected)

    def connector(self):
        return {
            "type": "FeatureCollection",
            "metadata": {
                "freshness": "fresh",
                "attribution": "NParks Tracks",
                "sourceUrl": "https://data.gov.sg/",
                "accessed": "2026-12-16",
                "licenceUrl": "https://data.gov.sg/open-data-licence",
                "licence": "Singapore Open Data Licence 1.0",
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
                        "name": "Kallang Park Connector",
                        "walking": "Y",
                        "cycling": None,
                    },
                }
            ],
        }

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

    def test_proxy_links(self):
        prefix = self.url + "proxy/3000/"
        self.page.route(
            prefix + "**",
            lambda r: r.fulfill(
                response=r.fetch(url=self.url + r.request.url.removeprefix(prefix))
            ),
        )
        self.page.route(
            prefix + "api/pcn?*", lambda r: r.fulfill(json=self.connector())
        )
        self.page.goto(prefix + "#map=1.336,103.833,13")
        self.page.wait_for_load_state("networkidle")
        self.assertTrue(any("/13/" in url for url in self.tiles))
        self.page.get_by_role("button", name="Search places").click()
        self.page.get_by_role("button", name="Marina Barrage").click()
        link = self.page.get_by_role("link", name="Place link").get_attribute("href")
        self.assertTrue(link.startswith(prefix + "#place="))
        self.page.goto(prefix)
        self.page.goto(link)
        self.page.reload()
        expect(self.page.get_by_role("heading", name="Marina Barrage")).to_be_visible()
        self.page.get_by_role("button", name="Close panel").click()
        expect(self.page.get_by_role("dialog")).to_have_count(0)
        self.assertEqual([], self.unexpected)

    def test_map_destination_keeps_camera(self):
        self.page.goto(self.url + "#place=West%20Coast%20Park")
        self.page.get_by_role("button", name="Map",exact=True).click()
        self.page.get_by_role("button", name="Search places").click()
        href = self.page.get_by_role("link", name="Map link").get_attribute("href")
        self.assertTrue(href.endswith(",15.00"), href)

    def test_replace_place_keeps_camera(self):
        self.page.goto(self.url + "#place=West%20Coast%20Park")
        expect(self.page.get_by_role("dialog")).to_contain_text("West Coast Park")
        self.page.get_by_role("button", name="Park connectors").click()
        self.page.get_by_role("button", name="Search places").click()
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
        self.page.get_by_role("button", name="Zoom in").click()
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
        self.page.get_by_label("Map style").select_option("dark")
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
        expect(self.page.get_by_label("Map style")).to_have_value("dark")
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
        self.page.get_by_label("Filter by source").select_option(label="Photon")
        self.page.get_by_role("searchbox").fill(name)
        self.page.get_by_role("button", name="Search Photon").click()
        hits = self.page.get_by_role("button", name=name)
        expect(hits).to_have_count(4, timeout=2000)
        expect(hits).to_contain_text([
            "Park · Marina Gardens Drive · 018593",
            "Bus stop · Marina South · 018593",
            "Station · 018593 · 1.282, 103.86",
            "Station · 018593 · 1.283, 103.86",
        ])
        dialog = self.page.get_by_role("dialog")
        self.assertTrue(dialog.evaluate("el => el.scrollWidth <= el.clientWidth"))
        self.page.get_by_role("button", name="1.283, 103.86").click()
        expect(dialog).to_contain_text("1.283, 103.86")
        self.assertEqual([], self.unexpected)

    def test_remote_selection(self):
        self.page.goto(self.url)
        self.page.set_default_timeout(2000)
        self.page.get_by_role("button", name="Search places").click()
        query = self.page.get_by_role("searchbox")
        query.fill("1.32,103.81")
        search = self.page.get_by_role("button", name="Search Photon")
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
        page.route(self.url + "guest.js*", lambda r: r.fulfill(
            content_type="application/javascript", body=script))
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

    def test_directions_by_keyboard(self):
        page = self.page
        page.goto(self.url)
        search = page.get_by_role("button", name="Search places")
        search.press("Enter")
        page.get_by_role("searchbox").fill("Lornie")
        page.get_by_role("button", name="Lornie trial endpoint").press("Enter", timeout=2000)
        page.get_by_role("button", name="Directions").press("Enter", timeout=2000)
        expect(page.get_by_label("Selected place")).to_have_count(0)
        expect(page.get_by_label("Travel mode")).to_be_focused()
        expect(page.get_by_role("button", name="2 End")).to_contain_text("1.34119, 103.82793")
        expect(page.get_by_label("Point 2", exact=True)).to_be_visible()
        page.keyboard.press("Escape")
        expect(search).to_be_focused()
        expect(page.get_by_label("Point 2", exact=True)).to_have_count(0)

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
        expect(self.page.get_by_role("button", name="Directions")).to_have_count(0)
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
        expect(self.page.get_by_label("Map style")).to_have_value("light")
        self.assertEqual([], self.unexpected)
        expect(self.page.get_by_role("alert")).to_be_empty()

    def expect_map_color(self, matches):
        # A completed tile request can precede the next WebGL frame.
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            frame = Image.open(io.BytesIO(self.page.screenshot()))
            center = frame.getpixel((frame.width // 2, frame.height // 2))[:3]
            if matches(center):
                return
        self.fail(f"Map did not paint the expected color. Last pixel was {center}")

    def test_switch_styles_without_resetting_view(self):
        self.page.goto(self.url)
        self.page.set_default_timeout(3000)
        self.page.get_by_role("button", name="Zoom in").click()
        self.page.wait_for_load_state("networkidle")
        styles = self.page.get_by_label("Map style")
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
        self.page.get_by_label("Map style").select_option("dark")
        self.page.wait_for_load_state("networkidle")
        self.expect_map_color(lambda rgb: max(rgb) < 90)
        expect(self.page.get_by_role("link", name="OpenFreeMap")).to_be_in_viewport()
        self.assertEqual([], self.unexpected)

    def test_code_server_proxy(self):
        prefix = self.url + "proxy/3000/"
        requests = []

        def proxy(route):
            path = route.request.url.removeprefix(prefix)
            requests.append(path.partition("?")[0])
            route.fulfill(response=route.fetch(url=self.url + path))

        self.page.route(prefix + "**", proxy)
        self.page.route(
            prefix + "api/pcn?*", lambda r: r.fulfill(json=self.connector())
        )
        self.page.goto(prefix)
        self.page.wait_for_load_state("networkidle")
        for asset in ("guest.js", "guest.css", "tiles.worker.js"):
            self.assertIn(asset, requests)
        expect(self.page.get_by_role("button", name="Zoom in")).to_be_visible()
        for width in (1280, 390, 320):
            self.page.set_viewport_size({"width": width, "height": 640})
            expect(self.page.get_by_text("Map style", exact=True)).to_be_in_viewport(
                ratio=1, timeout=1000
            )
            selector = self.page.get_by_role("combobox", name="Map style")
            expect(selector).to_be_in_viewport(ratio=1)
            selector.click(trial=True, timeout=1500)
        self.assertTrue(self.tiles)
        self.assertEqual([], self.unexpected)

    def test_upgrade_from_cached_guest_assets(self):
        # Browsers may still have the previous unversioned bundle cached.
        for asset in ("guest.js", "guest.css"):
            self.page.route(self.url + asset, lambda r: r.fulfill(status=200, body=""))
        response = self.page.goto(self.url)
        expect(self.page.get_by_role("combobox", name="Map style")).to_be_in_viewport(
            ratio=1, timeout=2000
        )
        self.assertIn("no-store", response.headers.get("cache-control", ""))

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
        expect(compass).to_have_accessible_name("Reset north (0°)")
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
              {id: "notes-data", version: "1", dataset: "notes", permissions: ["location"], contribute(read,saved,launch,services) { return services?.location || services?.speech || services?.getCurrentPosition ? "Unexpected services" : "Notebook" }},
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
