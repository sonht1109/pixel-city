# Map coverage and data

[Pixel City](../README.md)

[Coverage](#coverage) · [Place search](#place-search) · [Map features](#map-features) · [Tile cache](#tile-cache) · [Recreate the sample data](#recreate-the-sample-data) · [Bus stop data](#bus-stop-data)

## Coverage

### Bundled sample and optional packs

All builds include pins within about 370 metres north, south, east and west of the Hoàn Kiếm Lake sample center. Optional local packs extend coverage across central Hanoi and Bangkok. Git excludes these packs. A pin is served from a pack when the full tile window fits. On a cache miss the browser fetches up to nine compressed one-kilometre chunks, including a 60 m margin for features that cross the window boundary. The packs cover about 11.4 km in each direction from each pack center, allowing room for the routing buffer.

### Vietnam and Thailand

Pins in either country use the hosted **OpenStreetMap · Pixel City** service at `https://pixel-city-map.sonht.top` by default. The manifest lists one immutable revision per country. The browser pins that revision for the scene and fetches only missing 1 km cells from `/maps/v1/{country}/{revision}/{zone}/{cell}.json.gz`. A pin outside the hosted country bounds shows available data near the border and warns that coverage is incomplete. Set `VITE_MAP_SERVICE_URL` at build time to point at another hosted Pixel City service.

### Other countries

When a pin is outside Vietnam and Thailand, or the country lookup fails, the search panel shows a **Map URL** field. The default is the OpenStreetMap Overpass API, `https://overpass-api.de/api/interpreter`. Users can enter another HTTPS Overpass-compatible interpreter. The URL must allow browser CORS, accept a GET request with an Overpass QL `data` parameter and return a complete JSON `elements` response with way node lists, referenced nodes, restriction relations and water multipolygons. Credentials and fragments are rejected. A custom URL stays in memory for the session only and is not added to shared links, logs or storage keys.

Changing the URL uses a separate browser cache scope. Reset returns to the OpenStreetMap default. The worker can split a timed-out request into two smaller queries and caches each completed half so Retry can reuse it.

For local development and tests, `VITE_MAP_ENDPOINT` can override the map URL with one HTTPS Overpass-compatible URL. Public mirrors other than the OpenStreetMap default are not used automatically.

The importer supports latitudes through ±85° and excludes boxes crossing the antimeridian. The browser looks up driving side locally with Country Coder. **Drive on the left** overrides the estimate. A shared link preserves the selected side.

## Place search

Only submitted address and place queries go to [Photon](https://github.com/komoot/photon#demo-server). Its free public demo needs no API key and is intended for very occasional searches, with no uptime guarantee. For regular use, set `VITE_PHOTON_URL` to your own Photon search endpoint (for example `https://search.example.org/api/`) before starting Vite or building the app. The endpoint must allow requests from your site.

## Map features

### Tunnels

Roads tagged `tunnel=yes` stay connected for traffic below the surface. Pixel City draws portals where tunnel ends meet open roads at shared OpenStreetMap nodes. An open approach that shares an endpoint with the tunnel stays visible even if both have a negative `layer`. Pixel City estimates tunnel depth from `layer` using one to three underground levels.

### Buildings and gates

Buildings get a [common design](../src/places.js) from their use, such as a hotel, shop, school or temple. Mapped colors, materials, heights and roof shapes always win. In Vietnam and Thailand, the map service also matches nearby places to buildings that have no mapped use, and lists the shops of a building. These shops get street signs, and convenience stores come first. These designs are not real architecture. See the [place enrichment notes](place-enrichment.md).

[City gates](../src/gates.js) have open arches and no shop signs. Pixel City recognizes closed outlines tagged `historic=city_gate` or `building=gate`. It can also infer a gate from a narrow, generic building with two short, parallel pedestrian passages that share nodes with opposite walls, as at Royal City in Hanoi. People can walk through the mapped openings. The architecture is an estimate.

### Ground and trees

Ground colors are estimates. For mapped areas, Pixel City uses `surface` and `landcover` first, then tags such as `natural`, `leisure` and `landuse`. For unmapped ground, it estimates how built up the neighborhood is from building footprints and surface roads. Dense city blocks get a warm gray base and open country gets a muted green base. The renderer uses no aerial imagery.

Mapped trees, street trees and park trees vary between rounded crowns, broad canopies, tall stepped crowns and tiered evergreens. Pixel City checks the full width of each tree trunk against water, including shorelines in adjacent tiles. This applies to mapped trees and trees generated in parks, woods and along roads. Trees can grow on dry islands and branches can overhang the bank.

### Water and coastlines

For lakes and other areas tagged `natural=water`, the importer joins shoreline ways, cuts out islands and clips the water surface to each tile. A provider may omit a water body if no shoreline or member falls inside the requested box. Incomplete rings are skipped.

For coasts, Pixel City fills the sea on the right of each `natural=coastline` way in node order. It uses nearby shoreline segments to identify fully offshore tiles. If a request returns no coastline at all, Pixel City cannot distinguish open sea from unmapped land.

## Tile cache

The worker builds a 500 m neighborhood with extra scenery and routing space in a 4 × 4 grid of 250 m tiles. It assigns buildings and segments to one tile each and reconnects roads by node ID. Remote pins anchor to fixed 16 km global zones and fetch missing 500 m map chunks so nearby pins reuse cached tiles and OSM data offline.

Memory and IndexedDB cache the mesh buffers, instance data, road graph fragments and remote chunks (up to 400 tiles and 200 chunks on disk). Sample revisions and a 30-day expiry for remote data trigger revalidation, with automatic fallback to saved data when offline. Change `generator` in `src/map.js` when changing the cached format or baked appearance.

## Recreate the sample data

[Source files, dates and attribution](../public/data/README.txt) accompany the downloadable [Hoàn Kiếm Lake extract](../public/data/hoan-kiem.json). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Download the Vietnam Geofabrik PBF listed there outside the repository. In a Python virtual environment run the following commands from the repository root.

```sh
python -m pip install osmium==4.4.0
python scripts/extract.py hoan-kiem /path/to/vietnam-261224.osm.pbf
```

The rural test fixture uses the same Vietnam source and license. It stores ways `225076254`, `225076255` and `225077909` with their referenced nodes in Overpass JSON format.

### Optional city packs

To rebuild the optional city packs with water relations, download the corresponding Vietnam or Thailand PBF and run the matching command before starting Vite or building the site.

```sh
python scripts/extract.py hanoi /path/to/vietnam-261224.osm.pbf --pack
python scripts/extract.py bangkok /path/to/thailand-261224.osm.pbf --pack
```

Generated chunks and their indexes live under `public/packs.local/` and are excluded from Git. Vite detects the indexes at startup. Set `TEST_PACKS=1` for the browser suite to exercise both extended areas.

Update the source notices and the revision in `src/map.js` when replacing these extracts.

## Bus stop data

For older maps without bus stops, regenerate the fallback files from the same Geofabrik extracts. See [Bus stops](simulation.md#bus-stops) for how the simulation uses them.

```sh
python scripts/bus_stops.py vn /path/to/vietnam-261224.osm.pbf
python scripts/bus_stops.py th /path/to/thailand-261224.osm.pbf
```
