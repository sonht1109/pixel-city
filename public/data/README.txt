Pixel City neighborhood extracts
================================

© OpenStreetMap contributors
https://www.openstreetmap.org/copyright

The file hoan-kiem.json and its compressed production copy
hoan-kiem.v1.json.gz are an adapted OpenStreetMap database distributed
under the Open Database License (ODbL) 1.0.
https://opendatacommons.org/licenses/odbl/1-0/

Geofabrik published the source PBF with a replication timestamp of
2026-12-24T21:21:14Z.

hoan-kiem.json
https://download.geofabrik.de/asia/vietnam/vietnam-261224.osm.pbf
Center 21.027843412445435, 105.85230032633304

scripts/extract.py selects neighborhood ways and relevant tags, node
coordinates, signals, crossings, bus stops, mapped trees, lane and speed tags,
and via-node and via-way restrictions.
Osmium assembles water multipolygons. Each outer ring is stored as a way
with a fourth field listing its inner rings. Keep attribution and license notices
when redistributing the data. Share publicly used adapted databases under
the ODbL and offer recipients the database or a qualifying change set.
See the license for the full terms.

Optional city packs use the same ODbL terms. Hanoi uses the Vietnam
extract above and Bangkok uses the following Geofabrik extract.
https://download.geofabrik.de/asia/thailand/thailand-261224.osm.pbf
scripts/packs.py groups complete ways and their referenced nodes into
compressed one-kilometre chunks. When installed, the indexes are at
/packs.local/hanoi/index.json and /packs.local/bangkok/index.json.
Download the chunks from the same directories as {x}_{z}.json.gz,
with each index ranging from -radius to radius minus one.

bus-stops-vn.json.gz and bus-stops-th.json.gz are also distributed under
the ODbL 1.0 terms above. scripts/bus_stops.py selects bus stop IDs,
coordinates and names from the same 2026-12-24 Geofabrik extracts for
use with older maps that lack bus stop nodes.

Pins in Vietnam and Thailand use the hosted Pixel City map service at
https://pixel-city-map.sonht.top by default. It serves compressed
one-kilometre chunks derived from Geofabrik snapshots of Vietnam and
Thailand (2026-12-24) with `gol build -w`, preserving original node IDs,
tags, buildings, water rings and turn restrictions. Chunks are cached by
country and revision. The hosted service is a transformation of the same
OpenStreetMap data and is distributed under the ODbL 1.0 terms above.

The service also matches OpenStreetMap places, such as shops and hotels, to
the buildings around them. A matched building can gain a name and use tags.
Tags named pixel:place and pixel:name mark these additions.

When the service manifest lists "places" for a country, some of these names
and uses come from Foursquare OS Places, Copyright 2024 Foursquare Labs,
Inc., licensed under the Apache License 2.0
(http://www.apache.org/licenses/LICENSE-2.0). The manifest has the source
release date in "places_date". Closed, duplicate and private places are
removed and categories are reduced to a few building designs. Buildings
with a name from this source have the tag pixel:name=foursquare.

Pins in other countries use another map URL. The search panel has a Map
URL field that defaults to the OpenStreetMap Overpass API
(https://overpass-api.de/api/interpreter) and accepts any HTTPS
Overpass-compatible server. The browser fetches directly without cookies
or referrer, and keeps a custom URL in memory for the session only. The
app estimates missing heights, adds decorative trees and details, and
simulates vehicles locally.

The optional driving-side lookup uses @rapideditor/country-coder.
See country-coder-license.txt for its ISC license.
