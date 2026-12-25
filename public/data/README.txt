Pixel City neighborhood extracts
================================

© OpenStreetMap contributors
https://www.openstreetmap.org/copyright

The data files hanoi.json and bangkok.json are adapted OpenStreetMap
databases distributed under the Open Database License (ODbL) 1.0.
https://opendatacommons.org/licenses/odbl/1-0/

Geofabrik published the source PBFs. Both files report a replication
timestamp of 2026-12-24T21:21:14Z.

hanoi.json
https://download.geofabrik.de/asia/vietnam/vietnam-261224.osm.pbf
Center 21.0409775, 105.7901997

bangkok.json
https://download.geofabrik.de/asia/thailand/thailand-261224.osm.pbf
Center 13.7246073, 100.5386843

scripts/extract.py selects neighborhood ways and relevant tags, node
coordinates, signals, crossings, mapped trees, lane and speed tags, and via-node and via-way restrictions.
The JSON files in this directory are the downloadable, machine-readable
databases used for the two scenes. Keep attribution and license notices
when redistributing the data. Share publicly used adapted databases under
the ODbL and offer recipients the database or a qualifying change set.
See the license for the full terms.

Optional city packs use the same Geofabrik extracts and ODbL terms.
scripts/packs.py groups complete ways and their referenced nodes into
compressed one-kilometre chunks. When installed, the indexes are at
/packs.local/hanoi/index.json and /packs.local/bangkok/index.json.
Download the chunks from the same directories as {x}_{z}.json.gz,
with each index ranging from -radius to radius minus one.

When an Overpass-compatible endpoint is enabled, pins outside local coverage use
OpenStreetMap data from that endpoint. The app estimates missing heights,
adds decorative trees and details, and simulates vehicles locally.

The optional driving-side lookup uses @rapideditor/country-coder.
See country-coder-license.txt for its ISC license.
