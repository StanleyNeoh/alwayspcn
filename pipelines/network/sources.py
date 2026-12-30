"""Fixed source catalogue and bounded, anonymous download clients."""

import json
import re
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from hashlib import md5, sha256
from pathlib import Path
from urllib.parse import urlparse

import requests

HERE = Path(__file__).resolve().parents[1]
NPARKS = "National Parks Board"
URA = "Urban Redevelopment Authority"
LTA = "Land Transport Authority"
SODL = "https://data.gov.sg/open-data-licence"


@dataclass(frozen=True)
class Feed:
    title: str
    agency: str
    page: str
    minimum: int

    @property
    def dataset(self):
        return self.page.split("/")[-2]


def read(name):
    return json.loads((HERE / name).read_text())


tracks, loop, plan = read("tracks.json"), read("loop.json"), read("ura.json")
GOVERNMENT = {
    "tracks": Feed("NParks Tracks", NPARKS, tracks["sourceUrl"], 12000),
    "loop": Feed("NParks Park Connector Loop", NPARKS, loop["sourceUrl"], 650),
    "connectors": Feed(
        "URA MP2025 Park Connector Line", URA, plan["connectors"]["sourceUrl"], 1200
    ),
    "cycling": Feed(
        "URA MP2025 Cycling Network", URA, plan["cycling"]["sourceUrl"], 3500
    ),
    "lta": Feed(
        "LTA Cycling Path Network",
        LTA,
        "https://data.gov.sg/datasets/d_8f468b25193f64be8a16fa7d8f60f553/view",
        6800,
    ),
}
OSM = {
    "origin": "https://download.bbbike.org/osm/bbbike/Singapore/Singapore.osm.pbf",
    "attribution": "Routing data © OpenStreetMap contributors",
    "sourceUrl": "https://www.openstreetmap.org/copyright",
    "licence": "ODbL 1.0",
    "licenceUrl": "https://opendatacommons.org/licenses/odbl/1-0/",
    "expireDays": 30,
}
# The BBBike city extract feeds the planner. OSM France also covers outlying
# Singapore streets beyond the edges of that extract.
MAP_ORIGIN = "https://download.openstreetmap.fr/extracts/asia/singapore.osm.pbf"
PUBLIC = (*GOVERNMENT, "osm", "routing")
GUIDE = "https://pcncyclingsingapore.wordpress.com/"
MAX_FILE = 96 * 1024 * 1024


def digest(data):
    return sha256(data).hexdigest()


def download(url, limit=MAX_FILE):
    # No redirects, cookies, API keys or inherited credentials for signed downloads.
    for attempt in range(3):
        try:
            with requests.Session() as session:
                session.trust_env = False
                with session.get(
                    url,
                    timeout=(10, 45),
                    stream=True,
                    allow_redirects=False,
                    headers={"User-Agent": "AlwaysPCN/2 Singapore network refresh"},
                ) as res:
                    if res.status_code in (200, 201):
                        if int(res.headers.get("Content-Length", 0)) > limit:
                            raise ValueError("Source exceeds size limit")
                        data = bytearray()
                        for chunk in res.iter_content(128 * 1024):
                            if len(data) + len(chunk) > limit:
                                raise ValueError("Source exceeds size limit")
                            data.extend(chunk)
                        return bytes(data)
                    error = f"Upstream HTTP {res.status_code}"
                    if res.status_code not in (408, 429, 500, 502, 503, 504):
                        raise ValueError(error)
                    retry = res.headers.get("Retry-After", "")
                    delay = min(int(retry), 60) if retry.isdecimal() else 11
        except requests.RequestException:
            # A transport exception may contain the entire signed URL.
            error = "Network failure"
            delay = 5
        if attempt < 2:
            time.sleep(delay * (attempt + 1))
    raise ValueError(error)


def government_metadata(feed):
    url = f"https://api-production.data.gov.sg/v2/public/api/datasets/{feed.dataset}/metadata"
    record = json.loads(download(url, 1024 * 1024))["data"]
    if (
        record["datasetId"] != feed.dataset
        or record["managedBy"] != feed.agency
        or record["format"] != "GEOJSON"
        or record["isDeprecated"] is not False
        or not 0 < record["datasetSize"] <= MAX_FILE
    ):
        raise ValueError("Dataset identity, publisher, format or availability changed")
    modified = datetime.fromisoformat(record["lastUpdatedAt"]).astimezone(UTC)
    if modified > datetime.now(UTC):
        raise ValueError("Upstream timestamp is in the future")
    return modified.isoformat(), record["datasetSize"]


def signed_url(record):
    url = record.get("data", {}).get("url", "")
    parsed = urlparse(url)
    if (
        record.get("code") != 0
        or parsed.scheme != "https"
        or parsed.netloc
        not in {
            "s3.ap-southeast-1.amazonaws.com",
            "storage.data.gov.sg",
        }
    ):
        raise ValueError("Unexpected data.gov.sg download location or status")
    return url


class Downloads:
    """Throttle the anonymous GeoJSON poll endpoint separately from metadata."""

    def __init__(self):
        self.next_poll = 0.0

    def government(self, feed, size):
        time.sleep(max(0, self.next_poll - time.monotonic()))
        url = f"https://api-open.data.gov.sg/v1/public/api/datasets/{feed.dataset}/poll-download"
        record = json.loads(download(url, 128 * 1024))
        self.next_poll = time.monotonic() + 5.2
        data = download(signed_url(record))
        if len(data) != size:
            raise ValueError("Source size changed during download")
        return data


def osm_checksum(origin):
    if origin == MAP_ORIGIN:
        listing = download(origin + ".md5", 1024)
        match = re.fullmatch(rb"([0-9a-f]{32}) +singapore\.osm\.pbf\s*", listing)
        if not match:
            raise ValueError("Unexpected OSM France transfer manifest")
        return match[1].decode()
    listing = download(OSM["origin"].rsplit("/", 1)[0] + "/CHECKSUM.txt", 1024 * 1024)
    (checksum,) = re.findall(
        rb"^([0-9a-f]{32}) +Singapore\.osm\.pbf\r?$", listing, re.M
    )
    return checksum.decode()


def osm_bytes(origin, checksum):
    data = download(origin)
    # The extract providers publish MD5 as a transfer check. Use SHA-256 for snapshot identity.
    if md5(data, usedforsecurity=False).hexdigest() != checksum:
        raise ValueError("OSM transfer check failed")
    return data
