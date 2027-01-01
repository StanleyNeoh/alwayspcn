# Rainfall layer

[Sign in](../accounts.md), open **Menu → Plugins** and enable **Rainfall**. Tap its name to open the tool. Use **Rainfall button** to choose **On map** or **Menu only**. Check **Show Rainfall** to load a snapshot. Select a station to inspect it. Hide and show again for another snapshot. Visibility follows workspace preferences, including when reopening a saved workspace.

The account-gated handler fetches [NEA/MSS Rainfall](https://data.gov.sg/datasets/d_6580738cdd7db79374ed3152159fbd69/view) under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence). A request sends no map coordinates, polls no feed and caches a single response in memory for five minutes per server process, including failures. Review quotas and rights before expanding use.

The observation time in Singapore and the access time can differ. The five-minute total describes a station only. A question mark means there is no usable measurement for that station. The map shows an unchanged snapshot until hidden or reloaded, with no forecast or inference about nearby paths. Unavailable responses clear the layer. Try again after five minutes.

From web, run `uv run mapping/browser.py GuestMap.test_rainfall` with Chromium installed to exercise the layer using local fixtures.
