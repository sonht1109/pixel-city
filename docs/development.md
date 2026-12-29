# Development and testing

[Pixel City](../README.md)

[Local setup](../README.md#run-the-prototype) · [Build and deploy](#build-and-deploy) · [Checks](#checks) · [Startup checks](#startup-checks) · [Performance targets](#performance-targets)

Run commands from the repository root. For custom data sources, see [map providers](maps.md#coverage), [place search](maps.md#place-search) and [optional city packs](maps.md#optional-city-packs).

## Build and deploy

Run `npm run build` and serve `dist/` at the site root. For Cloudflare Pages use that build command and output directory. Use `npm run preview` for a local production check.

To share a built preview on your network, use `npm run preview -- --host 0.0.0.0 --port 5174 --strictPort` after building. This binds all IPv4 interfaces.

The production build creates `data/hoan-kiem.v1.json.gz` from the public extract. It stores differences between consecutive node IDs and coordinates and between references along each way. The worker restores the original data on a tile miss. A complete sample cache hit skips the download. Development uses the original JSON. Keep both files available when serving `dist/`.

Vite gives Three.js its own hashed URL. [The Cloudflare headers file](../public/_headers) allows browsers to cache hashed assets for a year. Apply the same policy to `/assets/*` if your host ignores this file. Festival scenes load when the pin and local time match the schedule. Dragon Bridge loads its show and lighting code when the mapped bridge is present.

## Checks

```sh
npm test
npm run test:rush
npx playwright install chromium
npm run test:browser
```

### Map fidelity

The [map tests](../tests/map-fidelity.test.js) compare the positions and connecting streets of intersections in the central 500 × 500 m neighborhood with the bundled OpenStreetMap extract. They also check every closed building outline in the full 16-tile window, including the buffer. The sample has 22 intersections and 1,905 building footprints. The [water tests](../tests/water.test.js) check the lake, both islands and a split shoreline across cached chunks.

The [Mekong Delta fixture](../tests/fixtures/mekong.json) covers `10.11, 105.49` in Vietnam. It contains two residential streets, a canal and no buildings. The tests check each generated segment against its source way and verify that routes stay on the correct bank. To replay this fixture offline in Chromium and check the sparse coverage notice on both a fresh load and a cached visit, run `VITE_MAP_ENDPOINT=https://map.test/interpreter npm run test:browser`. The browser test intercepts that URL. Use the test endpoint only for this check.

### Rush hour

The rush-hour test runs the sample for 30 simulated minutes at maximum demand with seed 721. It checks vehicle and walker footprints every 50 simulated milliseconds, checks routes against the imported graph, verifies off-screen endpoints at different camera angles, and then requires every admitted vehicle to finish within an hour of disabling arrivals.

Before the sample change, across 8 [rush-hour runs](../tests/rush-hour.mjs), all 5,031 vehicles finished their trips, including 201 buses. The runs included 64,933 walker crossings. No vehicle overlapped another vehicle or a walker. The two custom pins were in Hanoi and Bangkok. The custom Bangkok pin has no route for buses. The Bend pin has not been run since buses and walkers were added.

| Seed | Demand | Locations |
| --- | --- | --- |
| 721 | 100% | Both original samples and both custom pins |
| 42 | 100% | Both custom pins |
| 123 | 60% | Both custom pins |

Set `TEST_PACKS=1` to include custom Hanoi and Bangkok pins and `BEND_FIXTURE` to include a saved Overpass JSON response for Bend. Both options work offline. Pass a single pin name after `--` to isolate a run. Set `SEED` and `DEMAND` to vary the traffic.

```sh
TEST_PACKS=1 npm run test:rush -- hanoi-pack
TEST_PACKS=1 npm run test:rush -- bangkok-pack
BEND_FIXTURE=/path/to/bend.json SEED=123 DEMAND=60 npm run test:rush -- bend
```

### Browser tests

The browser suite builds and serves the app on localhost, checks controls and link restoration, reopens the page, verifies zero builds and zero data requests for a full hit, shifts one tile, returns to the lake on a narrow viewport and clears the cache. Set `CHROMIUM_PATH` to use an existing browser. To replay a saved Overpass JSON response for `44.045, -121.314`, set `BEND_FIXTURE` to its file path and `VITE_MAP_ENDPOINT` to `https://map.test/interpreter` for this test only.

## Startup checks

- `npm run size` reports raw and gzip bytes by file and totals the initial JavaScript, including Three.js. The worker and on-demand imports are listed separately. A second in-memory build changes only the app and checks that the Three.js URL and contents stay identical. The check also rejects event renderers in startup imports. Check the deployed server’s response headers and transferred bytes for actual download sizes.
- `npm run bench:startup` builds the site and measures three pairs of Hoàn Kiếm visits in Chromium on localhost. Set `RUNS` to change the count or `CHROMIUM_PATH` to select the browser. Each pair starts in a fresh browser context and reopens the sample in a new tab with the same storage. The check requires one map request and 16 tile builds on the first visit, then zero requests and builds on the second. It uses Balanced settings, workday noon, clear weather and the Classic theme.

The benchmark reports individual runs, medians and slowest times in milliseconds. In `window.pixelCityStats`, `documentMs` measures navigation through the end of the HTML response. `pageMs` includes that time, script loading and initialization up to the first location load. `streetMs` and `trafficMs` start with the location load and end at render submission. The benchmark adds `pageMs` to each to report times from navigation. These measurements exclude GPU completion.

## Performance targets

On a modern laptop, aim for moving traffic within 3–8 seconds on a cold load and under 1 second on a full cache hit. These targets still need validation. Measure time from coordinate submission to first streets and to moving traffic separately. Record device, network, feature counts, median and slowest times across repeated runs. Report mobile results separately.
