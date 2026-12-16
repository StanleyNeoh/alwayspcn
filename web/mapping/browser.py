# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright==1.66.0", "pillow>=11"]
# ///
import io
import os
import subprocess
import unittest

from PIL import Image
from playwright.sync_api import sync_playwright, expect


class GuestMap(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server = subprocess.Popen(
            ["bun", "server.ts"],
            env={**os.environ, "PORT": "0"},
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
        self.page = self.browser.new_page(reduced_motion="reduce")
        self.addCleanup(self.page.close)
        self.tiles = []
        self.unexpected = []
        self.page.on(
            "response",
            lambda r: self.unexpected.append(r.url) if r.status >= 400 else None,
        )
        self.page.route("**/*", self.respond)
        self.page.on("pageerror", lambda error: self.unexpected.append(str(error)))

    def respond(self, route):
        url = route.request.url
        if url in {
            self.url + path
            for path in ("", "guest.css", "guest.js", "tiles.worker.js")
        }:
            return route.continue_()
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

    def test_guest_sees_singapore(self):
        self.page.goto(self.url)
        credit = self.page.get_by_role("link", name="OpenStreetMap contributors")
        expect(credit).to_be_in_viewport(ratio=1)
        expect(credit).to_have_attribute(
            "href", "https://www.openstreetmap.org/copyright"
        )
        self.page.wait_for_load_state("networkidle")
        self.assertIn("https://tile.openstreetmap.org/12/3229/2033.png", self.tiles)
        center = Image.open(io.BytesIO(self.page.screenshot())).getpixel((640, 360))
        self.assertEqual(center[:3], (255, 0, 255))
        self.assertEqual([], self.unexpected)
        expect(self.page.get_by_role("alert")).to_be_empty()

    def test_code_server_proxy(self):
        prefix = self.url + "proxy/3000/"
        requests = []

        def proxy(route):
            path = route.request.url.removeprefix(prefix)
            requests.append(path)
            route.fulfill(response=route.fetch(url=self.url + path))

        self.page.route(prefix + "**", proxy)
        self.page.goto(prefix)
        self.page.wait_for_load_state("networkidle")
        for asset in ("guest.js", "guest.css", "tiles.worker.js"):
            self.assertIn(asset, requests)
        expect(self.page.get_by_role("button", name="Zoom in")).to_be_visible()
        self.assertTrue(self.tiles)
        self.assertEqual([], self.unexpected)

    def test_phone_controls(self):
        self.page.set_viewport_size({"width": 320, "height": 568})
        self.page.goto(self.url)
        self.page.set_default_timeout(5000)
        self.page.get_by_role("button", name="Zoom in").click()
        self.page.wait_for_load_state("networkidle")
        self.assertTrue(any("/13/" in url for url in self.tiles))
        self.page.get_by_role("button", name="Zoom out").click()
        compass = self.page.get_by_role("button", name="Reset north", exact=False)
        self.page.get_by_role("region", name="Map").focus()
        self.page.keyboard.press("Shift+ArrowRight")
        expect(compass).not_to_have_accessible_name("Reset north (0°)")
        compass.click()
        expect(compass).to_have_accessible_name("Reset north (0°)")
        expect(self.page.get_by_role("link")).to_be_in_viewport(ratio=1)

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
            self.url + "guest.js",
            lambda r: r.fulfill(
                content_type="application/javascript",
                body=script
                + b"""
            const surface = document.querySelector("main")
            const replacement = {
              id: "notes", name: "Notes", version: "1", permissions: [],
              mount(root, platform) {
                root.textContent = platform.locate ? "Unexpected location access" : "Notebook"
                return () => {document.title = "Closed"}
              }
            }
            window.closeWorkspace = openWorkspace(surface, [replacement], "notes")
            """,
            ),
        )
        self.page.goto(self.url)
        surface = self.page.get_by_role("main")
        expect(surface).to_have_text("Notebook")
        self.page.evaluate("closeWorkspace()")
        expect(self.page).to_have_title("Closed")
        expect(surface).to_be_empty(timeout=500)
        self.assertEqual(self.tiles, [])

    def test_tile_failure(self):
        self.page.route("https://tile.openstreetmap.org/**", lambda r: r.abort())
        self.page.goto(self.url)
        expect(self.page.get_by_role("alert")).to_contain_text(
            "Map tiles unavailable", timeout=2000
        )


if __name__ == "__main__":
    unittest.main()
