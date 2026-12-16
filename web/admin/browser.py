# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright==1.66.0"]
# ///
import os
import subprocess

from playwright.sync_api import sync_playwright, expect

with subprocess.Popen(
    ["bun", "admin/test-server.ts"],
    stdout=subprocess.PIPE,
    env={**os.environ, "APCN_AIRFLOW_URL": "http://localhost:9999/?token=secret"},
    text=True,
) as server:
    try:
        url = server.stdout.readline().strip()
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            page = browser.new_page()
            response = page.request.get(url + "api/admin/datasets")
            assert response.ok and "no-store" in response.headers["cache-control"]
            assert "must-not-appear" not in response.text() and "secret" not in response.text()
            rows = response.json()["versions"]
            paths = [r for r in rows if r["dataset"] == "pcn_paths"]
            assert len(paths) == 2
            active = next(r for r in paths if r["active"])
            assert active["checked"] > active["published"]
            assert active["bytes"] > 0
            assert active["preview"][0]["id"] == 2
            assert active["sources"][0]["attribution"] == "NParks Tracks"
            permissions = next(r for r in rows if r["dataset"] == "pcn_permissions")
            assert permissions["inputs"]["pcn_paths"] != active["version"]
            page.goto(url + "admin")
            expect(page.get_by_role("heading", name="Datasets")).to_be_visible(timeout=2000)
            page.get_by_role("link", name="pcn_permissions").first.click()
            page.get_by_role("link", name="Lineage").click()
            page.get_by_role("link", name="pcn_paths " + permissions["inputs"]["pcn_paths"]).click()
            expect(page.get_by_text("Retained", exact=True)).to_be_visible()
            page.get_by_role("link", name="Preview").click()
            expect(page.get_by_text("Test PC")).to_be_visible()
            page.get_by_role("link", name="Sources").click()
            expect(page.get_by_text("NParks Tracks", exact=True)).to_be_visible()
            page.set_viewport_size({"width":375,"height":750})
            assert page.evaluate("document.body.scrollWidth <= innerWidth")
    finally:
        server.terminate()
