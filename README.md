# <img src="https://cdn.jsdelivr.net/gh/sonht1109/pixel-city@097763ebf88152855725ebae6223753eaf3f626e/public/logo.svg" width="44" height="44" align="center" alt=""> Pixel City

**Explore real neighborhoods in 3D pixel art.** Pixel City builds a 500 × 500 metre scene from OpenStreetMap and simulates street life in your browser. Watch students walk to school, buses pick up passengers and motorbikes queue at red lights.

[Explore Hoàn Kiếm Lake in Hanoi](https://pixel-city.sonht.top/?lat=21.027843412445435&lon=105.85230032633304) · [Run locally](#run-the-prototype) · [Reference](#reference)

![Hoàn Kiếm Lake in Pixel City with a pin on Turtle Isle](docs/hanoi.png)

## Run the prototype

Use Node.js 24 and a browser with WebGL 2.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The Hoàn Kiếm Lake sample is included in the repository.

## Try it

- **Find a place.** Search by name or address, paste coordinates such as `21.0285, 105.8542`, or paste a full map link.
- **Move around.** Drag to pan, scroll to zoom and right-drag to rotate. On a touchscreen, pinch and twist with two fingers.
- **Watch rush hour.** Open the clock, choose **Workday** and set the hour to **17:00**. Choose **Now** to return to local time.
- **Share a scene.** Select **Share view** → **Copy link** to share the pin, camera and playback settings. Each visitor runs their own simulation.

## Map coverage

Vietnam and Thailand use the hosted Pixel City map service by default. Elsewhere, the app uses the OpenStreetMap Overpass API. You can enter another compatible server under **Map URL**. The browser caches map tiles for repeat visits.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [sources and attribution](public/data/README.txt).

## Reference

| Guide | Topics |
| --- | --- |
| [Using Pixel City](docs/guide.md) | Controls, saved views, [special events](docs/guide.md#special-events), weather, themes and performance settings |
| [Street life and traffic](docs/simulation.md) | Daily schedules, bus and taxi rides, trains, night races and junction rules |
| [Map data](docs/maps.md) | Coverage, providers, caching, sample data, city packs and [place enrichment](docs/place-enrichment.md) |
| [Development and testing](docs/development.md) | Production builds, deployment, [checks](docs/development.md#checks) and startup benchmarks |
| [Roadmap](docs/roadmap.md) | Completed features, planned work and [original design goals](docs/design.md) |
