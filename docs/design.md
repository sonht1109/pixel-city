# Original concept and goals

[Pixel City](../README.md)

These notes describe the original design. See the [roadmap](roadmap.md) for progress and the [simulation reference](simulation.md) for current behavior.

Imagine opening `21.027843412445435, 105.85230032633304` in Hanoi. Hoàn Kiếm Lake appears, buildings rise along its shore, and motorbikes queue behind a bus. Move the hour to 5 PM and watch the queue stretch back through the next block. Share the view with a friend or reopen it tomorrow without rebuilding the neighborhood.

The first release should answer two questions. Can people recognize their own street? Can they see how a decision at one junction affects traffic down the road?

## First session

1. Choose an address search result, paste decimal coordinates, choose a sample location, or open a link such as `/?lat=21.027843412445435&lon=105.85230032633304`. Validate the point before requesting map data.
2. Start with a **500 × 500 metre** window around the pin. Show the nearest streets first, then add buildings, trees and traffic. Keep the camera usable while details load.
3. Pan, zoom and rotate an angled orthographic view. Use a limited palette, crisp pixel edges, stepped roofs and simple windows. Preserve the bends in the roads and the shapes of the blocks.
4. Pause the simulation or pick an hour of the day. Keep **Simulated** visible. A shared link restores the place, camera and hour. Each visitor runs their own simulation.
5. Revisit the same area and see the saved scenery immediately where available. If map coverage is sparse, show what is mapped and explain missing detail. Never invent streets to fill gaps.

## Level 2 traffic

Vehicles follow the real street network. Their trips, signal timing and congestion are simulated locally. This level needs neither a live traffic feed nor a generative AI service.

| Behavior | First implementation |
| --- | --- |
| Routes | Build a directed road graph from connected OpenStreetMap nodes. Respect one-way streets, access, mapped turn restrictions and local driving side. A bridge crossing a street creates no turn unless the roads connect. |
| Movement | Start with cars and motorbikes. Follow curved lanes, slow for the vehicle ahead and leave a gap when stopped. Spawn only on routes with a reachable exit. |
| Junctions | Use simple phases at mapped signals. Yield at unsignalized crossings and wait for room beyond the intersection before entering. |
| Congestion | Change trip arrival rates with the hour of the day. Let queues form from braking, turning and waiting. Reduce new trips if entry lanes fill up. |
| Edges | Route through a buffer outside the camera view. Let vehicles finish trips off screen. Keep isolated or ambiguous roads visible as scenery. |

The [junction tests](../tests/city.test.js) use a fixed seed to check that cars stop on red, leave in order on green and wait outside a blocked junction. They also check that higher demand produces a longer queue.

## How it runs

- **Cloudflare Workers** serves the static app. Three.js draws the scene in the browser using batched scenery and instanced vehicles. A Web Worker prepares geometry and road data away from the UI thread.
- **OpenStreetMap** supplies buildings, streets, parks and water. Use mapped heights or floor counts when present. Estimate missing heights consistently from building type and footprint. Link [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) in the map and document data sources, dates and ODbL obligations alongside distributed data.
- **Start with a small extract** from [Geofabrik](https://download.geofabrik.de/asia.html) for repeatable tests. For arbitrary coordinates, choose a source that permits browser access and caching and preserves road connectivity and restrictions. Test those fields before committing to a provider. The [public Overpass service](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html) is unsuitable as the production backend.
- **Hosted map service for Vietnam and Thailand.** [`pixel-city-server`](https://github.com/sonht1109/pixel-city-server) serves immutable GeoDesk indexes and compressed 1 km chunks behind Nginx and Cloudflare. Other countries use the browser-entered Map URL (OpenStreetMap Overpass API by default) and fetch directly from that server without cookies or referrer.

## Revisit without regenerating

Cache fixed geographic tiles roughly 250 m wide. The exact pin controls the camera. Nearby pins reuse overlapping tiles.

1. Check memory, then [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) for processed mesh buffers, instance transforms and road graph fragments. Key by tile ID, source revision and generator version. Include style only when it changes baked geometry.
2. On a hit, upload buffers to the GPU and reconnect roads by stable node IDs. Restart moving vehicles independently. No map download or geometry rebuild is needed for a complete, current local hit.
3. On a miss, fetch only missing data, build the tile and save it. Read neighboring geometry at boundaries, assign each building one owner and deduplicate road segments so streets join across tiles.
4. Show compatible stale tiles while checking for updates in the background. Evict least recently used tiles under storage pressure. If storage is unavailable, continue in memory. Offer a clear-cache control.

## Projects to study

- [Dioramap](https://github.com/omlahore/dioramap) for turning real coordinates into pixel-art architecture.
- [OpenGeoWorld](https://github.com/perezjoan/opengeoworld) for browser-based neighborhood generation and moving street life.
- [A/B Street](https://github.com/a-b-street/abstreet) for road import, intersections and traffic simulation.
