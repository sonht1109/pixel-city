# <img src="https://cdn.jsdelivr.net/gh/sonht1109/pixel-city@097763ebf88152855725ebae6223753eaf3f626e/public/logo.svg" width="44" height="44" align="center" alt=""> Pixel City

**Search for a place or paste coordinates. Watch your neighborhood come to life in 3D pixel art.**

![Hoàn Kiếm Lake in Pixel City with a pin on Turtle Isle](docs/hanoi.png)

[Run the prototype](#run-the-prototype) · [Map coverage](#build-and-map-coverage) · [Run the checks](#checks)

## Roadmap

### 1. Explore a neighborhood

- [x] Generate 3D streets, buildings, trees and water from OpenStreetMap for Hoàn Kiếm Lake in Hanoi.
- [x] Pan, zoom and rotate the map on desktop and touchscreens.
- [x] Share a link that restores the pin, camera, hour, driving side and pause state.
- [x] Compare intersections and building footprints in the sample with the [source extract](#checks).
- [ ] Ask residents which streets they recognize.

### 2. Simulate Level 2 traffic

- [x] Route cars, motorbikes and buses across tiles using one-way streets, access rules, turn restrictions and local driving side.
- [x] Queue at red lights, yield at crossings and wait for space beyond a junction.
- [x] Prevent circular waits and keep vehicles separated at bridge entrances and exits.
- [x] Verify that all traffic clears after rush hour in [8 stress runs](#checks) across four locations.

### 3. Reopen saved maps

- [x] Cache tiles in memory and IndexedDB, refresh stale data and let users clear saved maps.
- [x] Reopen a fully cached sample without downloading map data or rebuilding tiles.
- [x] Reuse 12 of 16 tiles when the view shifts by one tile.
- [ ] [Benchmark cold and cached loads](#performance-targets) on laptops and phones.

### 4. Explore beyond the sample

- [x] Accept coordinates and full map links, load optional city packs and fetch other areas from a configured map provider.
- [x] Let users cancel a lookup or retry a failed request without losing the previous view.
- [x] Test dense city centers, a saved response from Bend, Oregon, and an area with no drivable roads.
- [x] Check that the [rural Mekong Delta test](tests/map-fidelity.test.js) shows only mapped streets and keeps traffic on each bank of the canal.

### 5. Render anywhere in the world (personal use)

- [x] Prioritize Vietnam and Thailand with the hosted OpenStreetMap · Pixel City chunk service.
- [x] Route Vietnam and Thailand pins to their country dataset automatically and keep optional Hanoi and Bangkok city packs local-first.
- [x] For other countries, use another map URL. The browser has a Map URL field with the OpenStreetMap Overpass API as the default, and users can enter any HTTPS Overpass-compatible server.
- [x] Move remote fetches and IndexedDB tile keys onto a fixed global grid (such as ~1 km chunks) and raise the local cache TTL/limit so revisited areas stay fast offline.
- [x] Render water multipolygons with islands across tile boundaries.
- [ ] Support `type=multipolygon` relations for courtyards and large buildings, and enforce geometry budgets for dense city centers.
- [x] Search for places and addresses without pasting decimal coordinates.
- [ ] Support antimeridian crossings and verify map fidelity and traffic across diverse global regions and OSM tagging styles.
- [ ] Extend the hosted Pixel City map service to more countries.

### 6. Live wallpaper on Windows

- [ ] Add a render-only mode with no controls or search, a desktop camera and local saved scene data.
- [ ] Cap frame rate and traffic density, and pause when the desktop is hidden or locked.
- [ ] Package the render-only build for Lively Wallpaper and Wallpaper Engine, and export a video loop fallback.
- [ ] Measure GPU use, memory and laptop battery drain against a static wallpaper.

### 7. Daily activities

- [x] Replace the traffic slider with an hour picker. It starts at the local time of the selected place, and traffic and light follow the hour.
- [x] Give people trips between real buildings: home to office from 8 to 10 AM, then home or to food, clothes and shopping centers from 4 to 6 PM.
- [x] Send students to nearby schools and back, only where a school is mapped.
- [x] Make nights quiet, with fewer walkers, bikes and cars.
- [x] Turn tall streetlights on at 6 PM and off at 6 AM.
- [x] Make weekends different, with fewer workers and students and more people out for food and shopping.
- [x] Dress office workers in suits, vests and work bags, and students in uniforms with backpacks.
- [x] Let students walk in groups of two or three and tell each other jokes.
- [x] Let drivers and riders honk in a traffic jam.
- [x] Blink turn signals on vehicles before and during a left or right turn.
- [x] Run a metro at regular intervals where a railway is mapped, on the ground or elevated.
- [x] Jump to the Đà Nẵng International Fireworks Festival and watch spectators fill the riverside grandstands.
- [x] Visit the annual Yi Peng lantern release in Chiang Mai with a crowd, candle ceremony and fireworks.
- [x] Watch Cầu Rồng breathe fire and spray water in Đà Nẵng. Choose **Dragon Bridge show** under **Special events** for a weekend preview at **21:00**. The simulation runs two rounds of nine fire bursts, three water rounds and changing lights until 21:15. Live mode schedules the show on Friday through Sunday, January 1, April 30, May 1, September 2 and the app’s Tết dates. Special event changes are not synced.
- [x] Let car and motorbike taxis pick up and drop off passengers at reachable building entrances, favoring tall buildings. Passengers greet the driver before boarding and say goodbye as they step out of the car or climb off the bike.
- [x] Send a garbage truck out at midnight only where a bin is reachable. A worker gets out to empty curbside bins and loads the bags into the truck.
- [x] Add trucks to regular traffic. Occasionally send out ambulances and police cars on emergency calls. Ambulances travel at high speed, and both emergency vehicles can proceed through red lights when the intersection is clear.
- [x] Add motorbike races in big cities after 2 AM local time when it isn’t raining. Five to seven riders race without helmets, honk, laugh and weave between lanes, sometimes against traffic. Two police motorcyclists chase them and order them to stop. The whole group runs red lights while other road users yield. Show a **View race** button to follow the racers while a race is underway.
- [x] Add more tree designs along streets and in parks, including broad canopies, tall stepped crowns and tiered evergreens.

### Later ideas

- [x] Add walkers on quiet streets, footpaths and crossings, and buses on major roads.
- [x] Follow local daylight and weather at the pin, or set either manually.
- [x] Choose a visual theme for the city and the controls, and share it in the link.
- [ ] Evaluate live congestion data as an optional layer.

## Run the prototype

Use Node.js 24 and a WebGL 2 browser. The project includes one sample centered on Turtle Isle in Hoàn Kiếm Lake, Hanoi.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. To share a built preview on your network, use `npm run preview -- --host 0.0.0.0 --port 5174 --strictPort` after building. This binds all IPv4 interfaces.

Select **Search** next to the city name or tap the magnifying glass on mobile. Enter an address or place name, press **Go** or Enter, then choose a match. Try `Hồ Hoàn Kiếm`, `วัดพระแก้ว กรุงเทพมหานคร` or `天安门 北京`. If the right result is missing, try separating the place and city with a space. House numbers and local names depend on OpenStreetMap coverage.

Returning to the homepage opens the last successfully loaded pin with its manually chosen date, hour, day type and pause state. Clearing recent searches also forgets that pin and its playback settings. A new location starts at its own local time.

This browser remembers your performance settings, pin visibility, horn sounds, theme, time of day and weather. Driving-side overrides are saved separately for each country. Saved horn sounds start after a click or key press. Explicit settings in a shared link take priority for that visit and leave your saved choices intact.

You can also paste decimal coordinates such as `21.0285, 105.8542` or a full Google Maps, Apple Maps, OpenStreetMap or Pixel City link containing coordinates. The browser reads these locally. Expand short links first.

Only submitted address and place queries go to [Photon](https://github.com/komoot/photon#demo-server). Its free public demo needs no API key and is intended for very occasional searches, with no uptime guarantee. For regular use, set `VITE_PHOTON_URL` to your own Photon search endpoint (for example `https://search.example.org/api/`) before starting Vite or building the app. The endpoint must allow requests from your site.

The form shows whether the pin is covered locally. During a new search the previous scene stays available until map data arrives. **Cancel** stops a pending lookup. **Retry** repeats a failed lookup. For a direct link use `/?lat=21.027843412445435&lon=105.85230032633304`.

- Drag to pan, scroll to zoom and right-drag or Shift-drag to rotate. On touchscreens, use two fingers to pinch and twist. Arrow keys pan, Q and E rotate, and + and − zoom.
- The compass points north and resets rotation when pressed. The target button recenters the pin and resets zoom. Settings control shadows, the pin, driving side, time of day, weather, theme and saved maps.
- Press the clock beside Pause to show or hide the time controls. Pick a **Local date** in the current year at the pin and adjust the hour with the slider. The selected date sets the weekday, daylight, automatic holiday theme and scheduled shows. **Workday** and **Weekend** override the weekday. **Now** restores the live local date and time. Picking an hour starts the streets again with the usual traffic of that hour. Pause freezes traffic, walkers and falling rain or snow. **Share view** copies the location, camera, date, hour, day type, driving side, pause state, time of day, weather and theme into a URL. Each browser runs its own simulation.

### Performance settings

Open **Map settings → Performance**. New browsers start on **Balanced**. Existing graphics, shadow and speech bubble choices carry over. Adjust individual controls to customize a preset. The menu shows **Custom** whenever the combination differs from all three presets. These choices stay on this browser when you share a view.

| Preset | Graphics | Frame rate limit | Traffic | Pedestrians | Shadows |
| --- | --- | --- | --- | --- | --- |
| Performance | Low | 30 FPS | Low | Off | Off |
| Balanced | Standard | 60 FPS | Medium | Low | Off |
| Quality | High | Unlimited | Full | Full | On |

**Performance** also simplifies regular vehicles and switches off pets, speech bubbles, weather effects and lighting effects. Balanced and Quality enable these features. You can set a 15 FPS limit separately. Lower frame limits keep traffic moving at its usual speed.

- Low and Medium traffic use 50% and 75% of the usual arrival rate and road capacity. Low pedestrian density targets half the usual crowd. With pedestrians off, buses pass every stop. Taxi passengers still appear at buildings.
- Changing density, pets or trains restarts traffic and ends active rides. Trains are a separate preference that presets leave alone.
- Weather effects control rain, snow, fog and wet surfaces. Weather still affects the sky, clothing and races. Lighting effects control halos and pools of light on the ground. Lamps and traffic signals remain visible.

### Build and map coverage

Run `npm run build` and serve `dist/` at the site root. For Cloudflare Pages use that build command and output directory. Use `npm run preview` for a local production check.

The production build creates `data/hoan-kiem.v1.json.gz` from the public extract. It stores differences between consecutive node IDs and coordinates and between references along each way. The worker restores the original data on a tile miss. A complete sample cache hit skips the download. Development uses the original JSON. Keep both files available when serving `dist/`.

Vite gives Three.js its own hashed URL. [The Cloudflare headers file](public/_headers) allows browsers to cache hashed assets for a year. Apply the same policy to `/assets/*` if your host ignores this file. Festival scenes load when the pin and local time match the schedule. Dragon Bridge loads its show and lighting code when the mapped bridge is present.

All builds include pins within about 370 metres north, south, east and west of the Hoàn Kiếm Lake sample center. Optional local packs extend coverage across central Hanoi and Bangkok. Git excludes these packs. A pin is served from a pack when the full tile window fits. On a cache miss the browser fetches up to nine compressed one-kilometre chunks, including a 60 m margin for features that cross the window boundary. The packs cover about 11.4 km in each direction from each pack center, allowing room for the routing buffer.

**Vietnam and Thailand are the priority.** Pins in either country use the hosted **OpenStreetMap · Pixel City** service at `https://pixel-city-map.sonht.top` by default. The manifest lists one immutable revision per country. The browser pins that revision for the scene and fetches only missing 1 km cells from `/maps/v1/{country}/{revision}/{zone}/{cell}.json.gz`. A pin outside the hosted country bounds shows available data near the border and warns that coverage is incomplete. Set `VITE_MAP_SERVICE_URL` at build time to point at another hosted Pixel City service.

**Other countries must use another map URL.** When a pin is outside Vietnam and Thailand, or the country lookup fails, the search panel shows a **Map URL** field. The default is the OpenStreetMap Overpass API, `https://overpass-api.de/api/interpreter`. Users can enter another HTTPS Overpass-compatible interpreter. The URL must allow browser CORS, accept a GET request with an Overpass QL `data` parameter and return a complete JSON `elements` response with way node lists, referenced nodes, restriction relations and water multipolygons. Credentials and fragments are rejected. A custom URL stays in memory for the session only and is not added to shared links, logs or storage keys. Changing the URL uses a separate browser cache scope. Reset returns to the OpenStreetMap default. The worker can split a timed-out request into two smaller queries and caches each completed half so Retry can reuse it.

For local development and tests, `VITE_MAP_ENDPOINT` can override the map URL with one HTTPS Overpass-compatible URL. Public mirrors other than the OpenStreetMap default are not used automatically.

The importer supports latitudes through ±85° and excludes boxes crossing the antimeridian. The browser looks up driving side locally with Country Coder. **Drive on the left** overrides the estimate. A shared link preserves the selected side.

Roads tagged `tunnel=yes` stay connected for traffic below the surface. Pixel City draws portals where tunnel ends meet open roads at shared OpenStreetMap nodes. An open approach that shares an endpoint with the tunnel stays visible even if both have a negative `layer`. Pixel City estimates tunnel depth from `layer` using one to three underground levels.

Buildings get a [common design](src/places.js) from their use, such as a hotel, shop, school or temple. Mapped colors, materials, heights and roof shapes always win. In Vietnam and Thailand, the map service also matches nearby places to buildings that have no mapped use, and lists the shops of a building. These shops get street signs, and convenience stores come first. These designs are not real architecture. See the [place enrichment notes](docs/place-enrichment.md).

[City gates](src/gates.js) have open arches and no shop signs. Pixel City recognizes closed outlines tagged `historic=city_gate` or `building=gate`. It can also infer a gate from a narrow, generic building with two short, parallel pedestrian passages that share nodes with opposite walls, as at Royal City in Hanoi. People can walk through the mapped openings. The architecture is an estimate.

Ground colors are estimates. For mapped areas, Pixel City uses `surface` and `landcover` first, then tags such as `natural`, `leisure` and `landuse`. For unmapped ground, it estimates how built up the neighborhood is from building footprints and surface roads. Dense city blocks get a warm gray base and open country gets a muted green base. The renderer uses no aerial imagery.

For lakes and other areas tagged `natural=water`, the importer joins shoreline ways, cuts out islands and clips the water surface to each tile. A provider may omit a water body if no shoreline or member falls inside the requested box. Incomplete rings are skipped.

Mapped trees, street trees and park trees vary between rounded crowns, broad canopies, tall stepped crowns and tiered evergreens. Pixel City checks the full width of each tree trunk against water, including shorelines in adjacent tiles. This applies to mapped trees and trees generated in parks, woods and along roads. Trees can grow on dry islands and branches can overhang the bank.

For coasts, Pixel City fills the sea on the right of each `natural=coastline` way in node order. It uses nearby shoreline segments to identify fully offshore tiles. If a request returns no coastline at all, Pixel City cannot distinguish open sea from unmapped land.

The worker builds a 500 m neighborhood with extra scenery and routing space in a 4 × 4 grid of 250 m tiles. It assigns buildings and segments to one tile each and reconnects roads by node ID. Remote pins anchor to fixed 16 km global zones and fetch missing 500 m map chunks so nearby pins reuse cached tiles and OSM data offline. Memory and IndexedDB cache the mesh buffers, instance data, road graph fragments and remote chunks (up to 400 tiles and 200 chunks on disk). Sample revisions and a 30-day expiry for remote data trigger revalidation, with automatic fallback to saved data when offline. Change `generator` in `src/map.js` when changing the cached format or baked appearance.

### Daily activities

The [daily schedule](src/day.js) sets the traffic for each hour of a workday or a weekend. A workday is busiest from 8 to 10 AM and from 4 to 6 PM. These levels are illustrative and use no live traffic data.

People walk from [door to door](src/doors.js). Each trip starts inside a building. Walkers finish their trip by going inside their destination or boarding a bus. People out for a stroll return to the building they left. Areas without reachable entrances have no walkers. Doorways are estimated on walls facing a reachable pavement.

At elevated stations, walkers can climb [mapped stairs](src/station-access.js), cross a level footbridge and enter the station, or make the reverse trip. The map needs a connected station outline, raised footway, straight stairs and a reachable path at street level. The stairs shift to clear traffic where needed. Trips end at the station door. Train boarding is not simulated.

On sidewalks, walkers step aside for people coming the other way. Faster walkers can pass a slower group or wait behind it. Between 6 AM and noon local time, some people out for a stroll take a dog on a leash. The dog follows its owner around corners and back home. Students and office workers leave pets at home.

A building counts as a home, an office, a school, a shop or a place to eat from its map tags and its shops. A building without a known use counts as an office when it is large, and as a home when it is small.

| Workday | Main trips |
| --- | --- |
| 6 to 10 AM | Home to office, home to school |
| 12 to 1:30 PM | Office to lunch and back |
| 4 to 6 PM | Office and school to home, or to food, clothes and shopping centers first |
| 6 to 10 PM | Out to eat and shop, then home with shopping bags |
| 10 PM to 6 AM | A few people on their way home |

On a weekend, most people go out to eat and shop, and few go to the office or to school. Students appear only where the map has a school that people can reach. If the map shows few shops or offices, some people go to other buildings.

Office workers wear suits, waistcoats or blouses and carry a work bag. Students wear a uniform and a backpack, with a red scarf in Vietnam. Most students walk in groups of two or three and tell [jokes](src/jokes.js). Drivers and riders stuck in the middle or at the end of a jam honk now and then, but not close to a traffic light. Three [sound waves](src/honk.svg) briefly appear in front of a honking vehicle. **Settings** has switches for the speech bubbles and for the horn sounds, which are off by default.

The hour starts at the local time of the selected place. The app looks up the time zone in the browser with [tz-lookup](https://github.com/photostructure/tz-lookup), which can be wrong close to a border. Vietnam and Thailand use fixed zones. If the lookup fails, the app estimates the hour from the longitude. Opening another place returns to its local time.

### Special events

Use the party popper beside the clock to open **Special events**. Choose a show to jump to its location and start playback. During either festival, open the clock and choose **Festival night** to switch dates at the same local hour.

#### Đà Nẵng International Fireworks Festival

Choose **Đà Nẵng fireworks festival** to see the first display over the Hàn River. The [2026 festival schedule](https://diff.vn/en/diff-news/all-about-diff-2026-one-of-the-worlds-most-exciting-summer-festivals/) covers May 30, June 6, 13, 20 and 27, and the July 11 final. The [city’s visitor guide](https://danangfantasticity.com/en/important-notes-for-attending-diff-2026) puts the programme at **20:00–22:00**, with about 20 minutes per team. The launch site is at Hàn River Port, across from the Trần Hưng Đạo grandstands.

The simulation places the two displays at **20:30–20:50** and **21:15–21:35**. Try **18:00** to watch arrivals by car and shuttle, or **22:15** to watch the stands empty and people queue for rides home. Arrival and departure times, crowd size and choreography are illustrative. **Lighting effects** controls the fireworks and reflections.

The [2027 city calendar](https://danangfantasticity.com/en/tin-tuc/danh-muc-su-kien-va-le-hoi-da-nang-2027) lists May through July. Until specific dates are published, the simulation marks the schedule as estimated and uses five Saturdays starting on the last Saturday of May, with a two-week gap before the final.

#### Yi Peng

Choose **Chiang Mai lantern festival** to jump to the first release at **20:15** in Thailand. The pin is the [CAD Cultural Center Lanna arrival point](https://ticket.chiangmainightsafari.com/en/manual/guide-for-fit-cad-khomloy-sky-lantern-festival-24-25-november-2026/) in Mae On, Chiang Mai (`18.766364, 99.242175`). The layout and crowd are illustrative. Visitors arrive from 14:30, candles light at 19:40 and lanterns rise from 20:15 until 20:45.

Try **16:00** to watch people walk in through the side gates or get out of cars and shuttles at the main entrance. At **20:45** the crowd starts heading home in groups. Jump to **21:00** to watch the last pickups. Each side path leads to a shuttle stop. Guests wait in line and board one by one as buses take turns at the curb. The stage stays up until the last person and vehicle have left. The festival plays forward from the selected hour and freezes with Pause. The temporary lane, shuttle schedule and departure times are simulated. **Pedestrians** controls crowd size, **Traffic** sets vehicle frequency and **Lighting effects** controls halos and fireworks.

Both nights follow the same programme. Use **Local date** to switch nights. The [2026 dates are November 24–25](https://yipenglanternfestival.in.th/event/chiang-mai-cad-yi-peng-khomloy-sky-lantern-festival-2026/) and the [2027 dates are November 13–14](https://yipenglanternfestival.in.th/event/chiang-mai-cad-yi-peng-khomloy-sky-lantern-festival-2027/). For later years the simulation estimates the November full moon until published dates are added to `src/yi-peng.js`. Dates outside the pin’s current year revert to today, including in saved and shared views. Live weather still uses current conditions.

### Bus stops

Try [34 Văn Cao in Hanoi](https://pixel-city.sonht.top/?lat=21.0390429&lon=105.8153893&hour=9&zoom=4) or the Hoàn Kiếm Lake sample. Passengers stand under a glass roof with an open entrance facing the street. The shelter stays visible even when map icons are hidden.

Hover over a button in the bottom toolbar or focus it with the keyboard to read its label. The **signpost** button shows or hides all mapped bus stops. The icons start off and the browser remembers your choice. Select a blue icon to follow a walker to that stop. If nobody nearby can reach it, the icon explains why the pickup was skipped. The **bus** button finds the nearest served stop with an available passenger, even with the icons off. The camera follows the walker to the shelter, onto the bus and along the route until the bus leaves the neighborhood. Choose **Cancel wait** or **Stop following** to restore your view, or pan to take control.

[Buses](src/buses.js) run from **5 AM until 10 PM** in the pin’s local time. An approaching bus looks for a solo walker within 24 metres who can reach the shelter in time without crossing traffic, tracks or buildings. Groups and people walking dogs stay together. If nobody qualifies, the bus passes the stop. Passengers board at the front and get off at the rear. For a requested ride, the walker reaches the shelter before flagging down a bus or calling one from upstream. A blocked curb can delay pickup until the next bus. Outside service hours, the wait control disappears. Select a gray icon to see service hours or find out whether the stop has a simulated route.

Stops come from OpenStreetMap nodes tagged `highway=bus_stop` or both `public_transport=platform` and `bus=yes`. Blue buttons appear only where a simulated major-road route has a safe place to stop beside the curb. The simulation aligns platforms with the rendered street and uses its own routes and service hours. For older Hanoi and Bangkok packs and the hosted export format that omitted stops, the browser loads a compressed OpenStreetMap stop file for the country. Current map exports supply stops directly. To regenerate the fallback files, run `python scripts/bus_stops.py vn /path/to/vietnam-261224.osm.pbf` and `python scripts/bus_stops.py th /path/to/thailand-261224.osm.pbf`.

### Taxi rides and emergency calls

Choose **Follow taxi** while a car or motorbike taxi has a [booking](src/taxis.js). The camera favors the nearest upcoming pickup and stays with that taxi through drop-off. If all passengers are already aboard, it joins a ride in progress. Pan to take control or choose **Stop following** to return to your previous view. The camera also returns when the ride ends.

Each ride needs two reachable entrances at least 500 metres apart along the taxi’s route. Buildings at least 20 metres tall get extra weight. As the taxi approaches, the passenger steps outside and waves. Once the taxi stops, the passenger walks to the curb, greets the driver and boards. The taxi roof light goes out or the passenger rides on the back of the bike. At drop-off, a gold coin rises above the taxi as the passenger pays the driver and says goodbye. If the curb stays blocked, the taxi skips the stop.

Compact box trucks share car lanes. Occasionally an ambulance or police car sets off with flashing lights. Emergency vehicles can exceed the speed limit and pass red lights when their path through the junction is clear. They still wait for other vehicles, pedestrians and trains.

### Night races

Set the hour to **02:00** to try a [motorbike race](src/race.js). Races start between 2 AM and 6 AM local time only in big cities. Light rain, rain, heavy rain and storms prevent starts and end any active chase. The loaded map needs at least three buildings 42 metres tall or higher and a through route with room for the riders. Select **View race** to follow the riders. Pan to take control or choose **Stop following** to return to your previous view. The camera also returns when the last police motorcycle leaves.

Five to seven racers ride up to two abreast. Riders vary their pace and can trade the lead. Each row weaves independently on clear straights, sometimes crossing into oncoming lanes. Two police motorcycles hold their lane, slow for turns and accelerate to catch up. The whole group runs red lights. Racers honk every few seconds. Between police orders to pull over, they tease the officers, brag to each other and occasionally laugh. The speech bubble and horn sound settings also apply to races.

The race starts only when the route is clear and the group can cross any railway before the next train. Other vehicles and pedestrians yield along the route. Each stretch reopens as the last officer passes.

### Midnight trash collection

Schools, hospitals and buildings at least 20 metres tall get a green bin with a yellow lid where space allows. Ordinary houses are excluded. The bin goes near the curb, or beside the building if there is no suitable street.

At midnight local time, a [garbage truck](src/collection.js) sets out only if it can reach at least one bin. It takes a random through route with up to five stops. A worker carries a bag from each bin to the truck. The crew skips blocked curbs. Set the hour to **00:00** to replay a run and choose **Follow trash truck** to ride along between stops. Zoom or rotate while following. Pan to take control, or choose **Stop following** to return to your previous view.

### Trains

[Trains](src/metro.js) run on mapped `rail`, `subway`, `light_rail`, `monorail` and `narrow_gauge` tracks, on the ground or elevated. Trams, tracks below the ground and lines that use only yard or siding tracks have no trains. On a line with two tracks, a train comes every 80 seconds in each direction and keeps to the driving side. On a single track, the directions take turns, so the interval is longer. At most eight tracks have trains in one scene.

Trains stop for 14 seconds at mapped stations. At the end of a track they wait and go back. A building that a track passes through has an open hall at the level of the track, and stations have platforms there. A station without a mapped height ends just above this hall. Tracks that end at a switch in the scene have no trains. All positions depend only on the simulation clock. The timetable is illustrative and uses no real schedules.

A road or footpath that meets a track on the ground is a level crossing. The barrier closes before a train comes, and vehicles and walkers wait until the train has passed. The road and the track must share a node on the map. A ground ramp next to a short rail bridge is an estimate, so a train there can pass low over a road.

### Atmosphere and themes

**Time of day** follows the picked hour. Light gradually warms at sunrise and sunset, brightens as the sun climbs above the pin and fades into night. Changes in the hour or weather fade in over a fraction of a second. **Weather** defaults to **Live**. In **Settings → Atmosphere**, you can override either independently. For example, choose **Dusk** and leave **Weather** on **Live** to see the pin’s current weather at sunset. Shared links preserve the mode, so a live view updates when someone opens it.

Tall streetlights along roads, bridges and ramps switch on at 6 PM and off at 6 AM. On bridges the poles stand on the deck edge and the light follows the slope of the road. They follow the hour picker, even when you override the sky or weather. **Now** uses the local time at the pin.

When either setting is automatic, the browser sends the displayed pin’s latitude and longitude rounded to three decimal places to [Open-Meteo](https://open-meteo.com/), including for local maps. It checks temperature and weather every 15 minutes. Choose fixed values for both settings to stop these requests.

The footer shows the temperature in °C when available. Clothes follow it in four steps: hot from 30°C, mild from 22°C, cool from 15°C, and cold below that or in snow. Without a temperature, people dress for mild weather. In rain, from drizzle to thunderstorms, walkers carry umbrellas or wear hooded coats and ponchos, and everyone on a motorbike wears a raincoat. Manually selecting snow or rain also changes their clothing.

If a check fails, the browser retries after five minutes. It keeps the last conditions for that pin and labels them **Last**. Until the first successful report, live weather defaults to clear.

[Time, weather and theme settings](src/atmosphere.js) change lights, fog and shader uniforms. Loaded tiles stay as built. At night, some windows light up and lamps, signals and headlights glow. Rain darkens surfaces and adds puddles to paved ground. Snow settles on flat surfaces. Rain and snow are instanced particles.

**Settings → Atmosphere → Holiday theme** defaults to **Auto**. The selected date determines the theme, defaulting to today at the pin. Choose **Classic** to keep the original trees all year, or pick any holiday to preview it. A shared link preserves the selected mode for that visit.

| Theme | Automatic dates | Decorations |
| --- | --- | --- |
| Christmas | December 15–26 | Snowmen in red scarves stand among decorated evergreens. A light dusting covers flat surfaces unless the weather already brings snow. |
| New Year | December 27–January 3 | Violet trees with gold ribbons and firework ornaments. |
| Tết (Vietnamese Lunar New Year) | New Year’s Eve through the seventh day of the first lunar month | Pink peach and golden apricot blossoms, red lanterns and fallen petals. |
| Classic | All other dates | Original city colors and trees. |

During **Christmas**, a few snowflakes drift down unless it’s already snowing. During **Tết**, pink and golden petals flutter down. Both can appear alongside rain. Turn off **Weather effects** to hide the falling particles.

At night, **New Year** and **Tết** also launch occasional fireworks over the city. Turn off **Lighting effects** to hide them. Pause freezes the fireworks and falling particles in place.

The browser calculates [Tết using the Vietnamese lunar calendar](https://xemamlich.uhm.vn/calrules_en.html) with [@tuquet/lunar](https://www.npmjs.com/package/@tuquet/lunar). Each pin enters the holiday at its own local midnight. No network request is needed for the calendar. Switching themes reuses the tree locations on loaded tiles and keeps the weather and traffic running.

### Level 2 simulation

The [street models](docs/traffic.png) include animated pedestrians, helmeted riders, taxis, buses and three-lens signals. The image shows an earlier set of models. [Outfits](src/wardrobe.js) combine separate tops, bottoms, hair and hats for women and men. The [traffic mix](src/regions.js) depends on the country: Vietnam has mostly motorbikes, cyclos and small electric cars, and Thailand has more pickups and tuk-tuks. Other countries share one mix. Taxis, buses, couriers and bike taxis use the [colors of local operators](src/brands.js), without logos or names. Skin tones use [adjustable artistic presets](src/regions.js) for regions worldwide. These weights are illustrative. The app looks up the pin locally, uses the most specific matching preset and gives all four shades equal weight for unknown locations. Presets leave walking routes and speeds unchanged.

In right-hand traffic, cars and trucks use the two leftmost through lanes, motorbikes use up to three rightmost lanes, and buses keep to the right curb. Left-hand traffic mirrors these choices. Vehicles line up for turns and respect mapped lane arrows. Buses merge back toward the curb before boarding. Vehicles pick the clearer entry and can signal and merge into an open gap on a straight stretch. Even a stopped driver can merge when space opens up. Drivers reserve the whole lane change before moving across. Bikes can ride abreast in a wide single lane or filter between wide through lanes at reduced speed. Regular cars and motorbikes can cruise up to 25% faster off peak, within vehicle limits and mapped speed limits or road-class estimates. The routing graph applies access and one-way tags plus standard via-node and via-way restrictions.

A vehicle reserves the space its body sweeps as it turns. It waits for room on the far side before entering a junction. On a major road, queues can extend past an unsignaled side street or median opening when no simulated route uses that branch. Before extending a reservation, the simulation checks whose remaining routes would cross the proposed stopping position. If stopping there would create a circular wait, the vehicle waits farther back. A turn signal blinks from 30 metres before a left or right turn until the vehicle leaves the junction. Nearby signal heads share a two-phase clock. At unsignalized conflicts, major approaches have priority, with longer waits increasing priority. Buses are about 10 metres long. They use only routes where every street is a major road. As stopped queues fill the network, the simulation reduces arrivals. Trips start and finish beyond the visible area. At low zoom, the camera limits panning to keep those endpoints off screen.

Walkers use the pavement of residential streets, living streets, unclassified streets and service roads, and mapped footpaths. They stay off road bridges, highways and the pavement of main roads. They cross a main road only at a mapped crossing or signal, and never cross a motorway or trunk road. The rules use road types, because land use is often missing from the map.

Each traffic light phase lasts 30 seconds. Cars and bikes can move up beside a queue if they can finish the lane change before the stop line. They wait there on red. On green, each driver checks the path through the junction and the space beyond it. Drivers with a clear path can accelerate together, even if a vehicle beside them stays stopped.

At signals, walkers wait for traffic to stop on red and check that the whole group has time to cross. Elsewhere, they gather briefly and yield to approaching vehicles. After eight seconds they take the next safe gap. On busy roads they can hold back new arrivals for up to three seconds while vehicles already on the crossing clear it. People on either curb can join a crossing group for three seconds. Everyone reserves a clear path before leaving the curb, and a walker who waits too long looks for another route.

Signals and traffic are simulated. The model does not evaluate conditional access rules or every vehicle-specific restriction. Lane selection and signal grouping are estimates. The map widens very narrow two-way roads for passing clearance. Detailed elevation profiles, complete multipolygon assembly and live traffic feeds remain outside this prototype.

### Checks

```sh
npm test
npm run test:rush
npx playwright install chromium
npm run test:browser
```

The [map tests](tests/map-fidelity.test.js) compare the positions and connecting streets of intersections in the central 500 × 500 m neighborhood with the bundled OpenStreetMap extract. They also check every closed building outline in the full 16-tile window, including the buffer. The sample has 22 intersections and 1,905 building footprints. The [water tests](tests/water.test.js) check the lake, both islands and a split shoreline across cached chunks.

The [Mekong Delta fixture](tests/fixtures/mekong.json) covers `10.11, 105.49` in Vietnam. It contains two residential streets, a canal and no buildings. The tests check each generated segment against its source way and verify that routes stay on the correct bank. To replay this fixture offline in Chromium and check the sparse coverage notice on both a fresh load and a cached visit, run `VITE_MAP_ENDPOINT=https://map.test/interpreter npm run test:browser`. The browser test intercepts that URL. Use the test endpoint only for this check.

The rush-hour test runs the sample for 30 simulated minutes at maximum demand with seed 721. It checks vehicle and walker footprints every 50 simulated milliseconds, checks routes against the imported graph, verifies off-screen endpoints at different camera angles, and then requires every admitted vehicle to finish within an hour of disabling arrivals.

Before the sample change, across 8 [rush-hour runs](tests/rush-hour.mjs), all 5,031 vehicles finished their trips, including 201 buses. The runs included 64,933 walker crossings. No vehicle overlapped another vehicle or a walker. The two custom pins were in Hanoi and Bangkok. The custom Bangkok pin has no route for buses. The Bend pin has not been run since buses and walkers were added.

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

The browser suite builds and serves the app on localhost, checks controls and link restoration, reopens the page, verifies zero builds and zero data requests for a full hit, shifts one tile, returns to the lake on a narrow viewport and clears the cache. Set `CHROMIUM_PATH` to use an existing browser. To replay a saved Overpass JSON response for `44.045, -121.314`, set `BEND_FIXTURE` to its file path and `VITE_MAP_ENDPOINT` to `https://map.test/interpreter` for this test only.

### Startup checks

- `npm run size` reports raw and gzip bytes by file and totals the initial JavaScript, including Three.js. The worker and on-demand imports are listed separately. A second in-memory build changes only the app and checks that the Three.js URL and contents stay identical. The check also rejects event renderers in startup imports. Check the deployed server’s response headers and transferred bytes for actual download sizes.
- `npm run bench:startup` builds the site and measures three pairs of Hoàn Kiếm visits in Chromium on localhost. Set `RUNS` to change the count or `CHROMIUM_PATH` to select the browser. Each pair starts in a fresh browser context and reopens the sample in a new tab with the same storage. The check requires one map request and 16 tile builds on the first visit, then zero requests and builds on the second. It uses Balanced settings, workday noon, clear weather and the Classic theme.

The benchmark reports individual runs, medians and slowest times in milliseconds. In `window.pixelCityStats`, `documentMs` measures navigation through the end of the HTML response. `pageMs` includes that time, script loading and initialization up to the first location load. `streetMs` and `trafficMs` start with the location load and end at render submission. The benchmark adds `pageMs` to each to report times from navigation. These measurements exclude GPU completion.

### Performance targets

On a modern laptop, aim for moving traffic within 3–8 seconds on a cold load and under 1 second on a full cache hit. These targets still need validation. Measure time from coordinate submission to first streets and to moving traffic separately. Record device, network, feature counts, median and slowest times across repeated runs. Report mobile results separately.

### Windows live wallpaper

Windows has no API for live HTML wallpaper. Third-party hosts such as [Lively Wallpaper](https://github.com/rocksdanister/lively) and Wallpaper Engine place a borderless browser window behind the desktop icons and load a normal web page. The plan is a render-only build that such a host can load.

- Prepare the scene in the normal app: choose the pin, camera, theme, hour and fixed weather, then save the baked scene.
- Package `index.html`, assets and the saved scene for the host. The wallpaper page must not request map, weather, font or other data while it renders.
- Use a fixed or slow-orbit camera framed for the desktop, including space for desktop icons.
- Cap the frame rate and use fewer vehicles than the interactive app. Pause the simulation when the host reports that the wallpaper is hidden or the desktop is locked.
- Keep the OpenStreetMap attribution visible in the scene or in the package settings.
- Lively Wallpaper accepts a folder or zip with `index.html`. Wallpaper Engine uses a Web wallpaper project with `project.json` and optional user properties.
- Test on a desktop GPU and on laptop integrated graphics. Record GPU use, memory and battery drain. Offer a pre-rendered video loop for hosts without WebGL or low-power use.

### Recreate the sample data

[Source files, dates and attribution](public/data/README.txt) accompany the downloadable [Hoàn Kiếm Lake extract](public/data/hoan-kiem.json). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Download the Vietnam Geofabrik PBF listed there outside the repository. In a Python virtual environment run the following commands from the repository root.

```sh
python -m pip install osmium==4.4.0
python scripts/extract.py hoan-kiem /path/to/vietnam-261224.osm.pbf
```

The rural test fixture uses the same Vietnam source and license. It stores ways `225076254`, `225076255` and `225077909` with their referenced nodes in Overpass JSON format.

To rebuild the optional city packs with water relations, download the corresponding Vietnam or Thailand PBF and run the matching command before starting Vite or building the site.

```sh
python scripts/extract.py hanoi /path/to/vietnam-261224.osm.pbf --pack
python scripts/extract.py bangkok /path/to/thailand-261224.osm.pbf --pack
```

Generated chunks and their indexes live under `public/packs.local/` and are excluded from Git. Vite detects the indexes at startup. Set `TEST_PACKS=1` for the browser suite to exercise both extended areas.

Update the source notices and the revision in `src/map.js` when replacing these extracts.

## Original concept and goals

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

The [junction tests](tests/city.test.js) use a fixed seed to check that cars stop on red, leave in order on green and wait outside a blocked junction. They also check that higher demand produces a longer queue.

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
