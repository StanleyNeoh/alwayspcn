"""Singapore place names and postal addresses from the street map extract."""

import re

import osmium
import shapely


def category(tags):
    if tags.get("railway") in ("station", "halt"):
        return "Station"
    if tags.get("place") in ("suburb", "town", "neighbourhood", "quarter"):
        return "District"
    if tags.get("highway") == "bus_stop":
        return "Bus stop"
    if tags.get("aeroway") == "terminal":
        return "Airport terminal"
    if tags.get("leisure") in ("park", "nature_reserve", "garden"):
        return "Park"
    if tags.get("shop") == "mall":
        return "Mall"
    for key in ("amenity", "shop", "tourism", "leisure", "office"):
        value = tags.get(key, "").split(";", 1)[0].strip()
        if value and value not in (
            "no",
            "construction",
            "parking",
            "parking_entrance",
            "bicycle_parking",
            "taxi",
            "atm",
            "toilets",
            "information",
            "shelter",
        ):
            if value == "yes":
                return "Place" if key == "amenity" else key.capitalize()
            return value.replace("_", " ").capitalize()
    if tags.get("building") not in (None, "no", "construction"):
        return "Building"
    if tags.get("landuse") in ("residential", "commercial", "retail", "industrial"):
        return "Estate"
    if tags.get("natural") in ("water", "beach", "peak", "wood"):
        return tags["natural"].capitalize()
    return ""


class Catalogue:
    def __init__(self, rows, inside):
        self.rows = rows
        self.inside = inside
        self.factory = osmium.geom.WKBFactory()
        self.districts = {}

    def collect(self, obj, kind="", point=None):
        tags = obj.tags
        name = (tags.get("name:en") or tags.get("name") or "").strip()
        number = tags.get("addr:housenumber", "").strip()
        street = tags.get("addr:street", "").strip()
        building = tags.get("addr:housename", "").strip()
        postcode = tags.get("addr:postcode", "").strip()
        if not re.fullmatch(r"[0-9]{6}", postcode) or postcode == "000000":
            postcode = ""
        address = f"{number} {street}" if number and street else ""
        if not name and not postcode and not address:
            return
        if tags.get("building") == "construction" or tags.get("construction"):
            return
        kind = kind or category(tags)
        if (
            not kind
            or not name
            or re.fullmatch(r"(?:blk|block)? *\d+[a-z]?", name, re.IGNORECASE)
        ):
            if not address and not postcode:
                return
            name = address or f"Singapore {postcode}"
            kind, address = "Address", ""
        # A tenant's building is useful for finding the right branch, but it
        # isn't an alternative name for the tenant.
        if building and building not in (name, address) and kind != "Address":
            address = ", ".join(filter(None, (building, address)))
        if len(name) > 120 or len(kind) > 60 or len(address) > 160:
            return
        if point is None:
            if obj.is_node():
                if not obj.location.valid():
                    return
                point = (obj.lon, obj.lat)
            else:
                # A point on the surface also works for concave buildings and
                # multi-part malls whose centroid can fall outside the building.
                if not obj.num_rings()[0]:
                    return
                polygon = shapely.from_wkb(self.factory.create_multipolygon(obj))
                if tags.get("boundary") == "administrative":
                    if tags.get("place") == "suburb":
                        self.districts[name] = polygon
                    return
                pin = polygon.representative_point()
                point = (round(pin.x, 6), round(pin.y, 6))
        if not self.inside(*point):
            return
        if kind == "Bus stop":
            address = tags.get("ref", "")[:10]
        aliases = [
            tags.get(key) for key in ("short_name", "alt_name", "name", "name:zh")
        ]
        if kind == "Address":
            aliases.append(building)
        if kind == "Station":
            aliases.append(tags.get("ref"))
        alternatives = ";".join(dict.fromkeys(a for a in aliases if a and a != name))[
            :256
        ]
        # Keep separate branches of the same business. Roads have many
        # connected ways and should give a single suggestion.
        key = (name, kind)
        if kind not in ("Road", "Park connector", "District", "Station", "Park"):
            key += (postcode or address or point,)
        self.rows.setdefault(key, [name, kind, *point, postcode, address, alternatives])

    def finish(self):
        # Give branches a useful locality even when no street address is tagged.
        if not self.districts:
            return
        names = list(self.districts)
        tree = shapely.STRtree(list(self.districts.values()))
        rows = [
            row
            for row in self.rows.values()
            if row[1] not in ("Address", "District", "Road", "Park connector")
        ]
        if not rows:
            return
        pins = shapely.points([row[2:4] for row in rows])
        for i, district in zip(*tree.query(pins, predicate="within")):
            row, area = rows[i], names[district]
            if area.lower() not in (row[0] + " " + row[5]).lower():
                row[5] = ", ".join(filter(None, [row[5], area]))
