# Pixel City

**Paste a latitude and longitude. Watch your neighborhood come to life in 3D pixel art.**

## Run the prototype

Use Node.js 24 and a WebGL 2 browser. The two sample neighborhoods ship with the project.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Use the location control next to **Pixel City** to paste decimal coordinates or choose a sample. The default is Hanoi. For Bangkok, open `/?lat=13.7246073&lon=100.5386843`.

- Drag to pan, scroll to zoom and right-drag or Shift-drag to rotate. On touchscreens, use two fingers to pinch and twist. Arrow keys pan, Q and E rotate, and + and − zoom.
- The compass points north and resets rotation when pressed. The target button recenters the pin and resets zoom. Settings control shadows, the pin, driving side and saved maps.
- The slider controls **new trips**. Existing vehicles finish their trips when demand drops to zero. Pause freezes traffic. **Share view** copies the location, camera, demand, driving side and pause state into a URL. Each browser runs its own simulation.

### Build and map coverage

Run `npm run build` and serve `dist/` at the site root. For Cloudflare Pages use that build command and output directory. Use `npm run preview` for a local production check.

Production builds work without a backend for pins within about 370 metres on each axis of either sample center. To support other places set `VITE_MAP_ENDPOINT` at build time to a browser-accessible Overpass-compatible interpreter that permits caching. The URL is public. Keep credentials out of it. The worker sends a GET request with an Overpass QL `data` parameter for the missing region. Responses must include complete way node lists, referenced nodes and via-node restriction relations. Use a CORS-enabled service or a same-origin path starting with a slash.

During local development only, the default for other pins is the public Overpass API. It receives the requested bounding box and can time out. Sample pins use local files. The custom importer supports latitudes through ±85° and excludes boxes near the antimeridian. Custom pins default to right-hand traffic. Set **Drive on the left** as appropriate.

The worker builds a 500 m neighborhood with extra scenery and routing space in a 4 × 4 grid of 250 m tiles. It assigns buildings and segments to one tile each and reconnects roads by node ID. Memory and IndexedDB cache the mesh buffers, instance data and graph fragments. Sample revisions and a seven-day expiry for remote data trigger revalidation. Change `generator` in `src/map.js` when changing the cached format or baked appearance.

The model uses one simulated stream per direction, a fixed two-phase signal cycle, and reservations for nearby crossings. It supports standard via-node turn restrictions. Conditional and via-way restrictions, full multipolygon assembly, road elevation profiles and multi-lane passing are outside this prototype. Heights without reliable tags, street trees and rooftop details are stylized. Map coverage varies.

### Checks

```sh
npm test
npx playwright install chromium
npm run test:browser
```

The browser suite builds and serves the app on localhost, checks controls and link restoration, reopens the page, verifies zero builds and zero data requests for a full hit, shifts one tile, switches to Bangkok on a narrow viewport and clears the cache. Set `CHROMIUM_PATH` to use an existing browser. To replay a saved Overpass JSON response for `44.045, -121.314`, set `BEND_FIXTURE` to its file path and `VITE_MAP_ENDPOINT` to `https://map.test/interpreter` for this test only.

Inspect `window.pixelCityStats` for first street and traffic render submission times in milliseconds, feature counts and tile builds. These timings include worker and main thread preparation, and exclude the initial page download and GPU completion.

### Recreate the sample data

[Source files, dates and attribution](public/data/README.txt) accompany the downloadable [Hanoi](public/data/hanoi.json) and [Bangkok](public/data/bangkok.json) databases. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Download the two Geofabrik PBFs listed there outside the repository. In a Python virtual environment run the following commands from the repository root.

```sh
python -m pip install osmium==4.4.0
python scripts/extract.py hanoi /path/to/vietnam-261224.osm.pbf
python scripts/extract.py bangkok /path/to/thailand-261224.osm.pbf
```

Update the source notices and the revision in `src/map.js` when replacing these extracts.

## Original concept and goals


Imagine opening `21.0409775, 105.7901997` in Hanoi. The street outside Lâm Viên appears, buildings rise around it, and motorbikes queue behind a bus. Drag the traffic slider toward rush hour and watch the queue stretch back through the next block. Share the view with a friend or reopen it tomorrow without rebuilding the neighborhood.

The first release should answer two questions. Can people recognize their own street? Can they see how a decision at one junction affects traffic down the road?

## First session

1. Paste decimal coordinates, choose a sample location, or open a link such as `/?lat=13.7246073&lon=100.5386843`. Validate the point before requesting data.
2. Start with a **500 × 500 metre** window around the pin. Show the nearest streets first, then add buildings, trees and traffic. Keep the camera usable while details load.
3. Pan, zoom and rotate an angled orthographic view. Use a limited palette, crisp pixel edges, stepped roofs and simple windows. Preserve the bends in the roads and the shapes of the blocks.
4. Pause the simulation or adjust traffic from quiet to rush hour. Keep **Simulated traffic** visible. A shared link restores the place, camera and traffic setting. Each visitor runs their own simulation.
5. Revisit the same area and see the saved scenery immediately where available. If map coverage is sparse, show what is mapped and explain missing detail. Never invent streets to fill gaps.

## Level 2 traffic

Vehicles follow the real street network. Their trips, signal timing and congestion are simulated locally. This level needs neither a live traffic feed nor a generative AI service.

| Behavior | First implementation |
| --- | --- |
| Routes | Build a directed road graph from connected OpenStreetMap nodes. Respect one-way streets, access, mapped turn restrictions and local driving side. A bridge crossing a street creates no turn unless the roads connect. |
| Movement | Start with cars and motorbikes. Follow curved lanes, slow for the vehicle ahead and leave a gap when stopped. Spawn only on routes with a reachable exit. |
| Junctions | Use simple phases at mapped signals. Yield at unsignalized crossings and wait for room beyond the intersection before entering. |
| Congestion | Change trip arrival rates with the slider. Let queues form from braking, turning and waiting. Reduce new trips if entry lanes fill up. |
| Edges | Route through a buffer outside the camera view. Let vehicles finish trips off screen. Keep isolated or ambiguous roads visible as scenery. |

**First test.** Run the same junction twice with a fixed random seed. During a red phase, cars queue behind the stop line. On green, they clear in order. With a blocked exit, the next car waits outside the junction. Increasing demand should lengthen the queue without cars overlapping.

## How it runs

- **Cloudflare Pages** serves the static app. Three.js draws the scene in the browser using batched scenery and instanced vehicles. A Web Worker prepares geometry and road data away from the UI thread.
- **OpenStreetMap** supplies buildings, streets, parks and water. Use mapped heights or floor counts when present. Estimate missing heights consistently from building type and footprint. Link [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) in the map and document data sources, dates and ODbL obligations alongside distributed data.
- **Start with two small extracts** from [Geofabrik](https://download.geofabrik.de/asia.html) for repeatable tests. For arbitrary coordinates, choose a source that permits browser access and caching and preserves road connectivity and restrictions. Test those fields before committing to a provider. The [public Overpass service](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) is unsuitable as the production backend.
- **No dedicated app server for the prototype.** If popular places justify sharing generated tiles, publish trusted, versioned builds to [Cloudflare R2](https://developers.cloudflare.com/r2/buckets/public-buckets/) behind a custom domain. A Cloudflare Worker can coordinate on-demand builds later. Keep large regional extracts off [Pages](https://developers.cloudflare.com/pages/platform/limits/).

## Revisit without regenerating

Cache fixed geographic tiles roughly 250 m wide. The exact pin controls the camera. Nearby pins reuse overlapping tiles.

1. Check memory, then [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) for processed mesh buffers, instance transforms and road graph fragments. Key by tile ID, source revision and generator version. Include style only when it changes baked geometry.
2. On a hit, upload buffers to the GPU and reconnect roads by stable node IDs. Restart moving vehicles independently. No map download or geometry rebuild is needed for a complete, current local hit.
3. On a miss, fetch only missing data, build the tile and save it. Read neighboring geometry at boundaries, assign each building one owner and deduplicate road segments so streets join across tiles.
4. Show compatible stale tiles while checking for updates in the background. Evict least recently used tiles under storage pressure. If storage is unavailable, continue in memory. Offer a clear-cache control.

## Build order and checks

| Milestone | Evidence to collect |
| --- | --- |
| 1. Recognizable streets | Generate Hanoi at `21.0409775, 105.7901997` and Bangkok at `13.7246073, 100.5386843` from fresh extracts. Compare intersections and footprints with the source map. Use no hand-authored road plans. |
| 2. Level 2 traffic | Pass the queue test, drive on the right in Hanoi and left in Bangkok, and cross tile boundaries without jumps. Check a one-way street and a grade-separated crossing. |
| 3. Fast returns | Reload after closing the tab. Verify zero geometry builds on a full cache hit. Shift the view one tile and count only newly required builds. Test eviction and a generator upgrade. |
| 4. Arbitrary pins | Load a third neighborhood without code changes. Try a rural point, a dense downtown and a location with no drivable roads. Show a useful result or a clear retry state. |

**Performance goals, still unmeasured.** For the initial 500 m square on a modern laptop, aim for a usable map with moving traffic in 3–8 seconds cold and under 1 second on a full local cache hit. Time from coordinate submission to first streets and to moving traffic separately. Record device, network, feature counts and median and slowest times across repeated runs. Measure mobile separately.

The first prototype should prove one junction works end to end. Pedestrian crossings, buses, weather, day/night lighting and live congestion data can follow once the street network and cache are reliable.

## Projects to study

- [Dioramap](https://github.com/omlahore/dioramap) for turning real coordinates into pixel-art architecture.
- [OpenGeoWorld](https://github.com/perezjoan/opengeoworld) for browser-based neighborhood generation and moving street life.
- [A/B Street](https://github.com/a-b-street/abstreet) for road import, intersections and traffic simulation.
