# Roadmap

[Pixel City](../README.md)

See the [original concept](design.md) for the project goals and the [Windows wallpaper plan](#windows-live-wallpaper) for packaging details.

## Milestones

### 1. Explore a neighborhood

- [x] Generate 3D streets, buildings, trees and water from OpenStreetMap for Hoàn Kiếm Lake in Hanoi.
- [x] Pan, zoom and rotate the map on desktop and touchscreens.
- [x] Share a link that restores the pin, camera, hour, driving side and pause state.
- [x] Compare intersections and building footprints in the sample with the [source extract](development.md#map-fidelity).
- [ ] Ask residents which streets they recognize.

### 2. Simulate Level 2 traffic

- [x] Route cars, motorbikes and buses across tiles using one-way streets, access rules, turn restrictions and local driving side.
- [x] Queue at red lights, yield at crossings and wait for space beyond a junction.
- [x] Prevent circular waits and keep vehicles separated at bridge entrances and exits.
- [x] Verify that all traffic clears after rush hour in [8 stress runs](development.md#rush-hour) across four locations.

### 3. Reopen saved maps

- [x] Cache tiles in memory and IndexedDB, refresh stale data and let users clear saved maps.
- [x] Reopen a fully cached sample without downloading map data or rebuilding tiles.
- [x] Reuse 12 of 16 tiles when the view shifts by one tile.
- [ ] [Benchmark cold and cached loads](development.md#performance-targets) on laptops and phones.

### 4. Explore beyond the sample

- [x] Accept coordinates and full map links, load optional city packs and fetch other areas from a configured map provider.
- [x] Let users cancel a lookup or retry a failed request without losing the previous view.
- [x] Test dense city centers, a saved response from Bend, Oregon, and an area with no drivable roads.
- [x] Check that the [rural Mekong Delta test](../tests/map-fidelity.test.js) shows only mapped streets and keeps traffic on each bank of the canal.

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
- [x] Count down to midnight on New Year’s Eve and watch fireworks over Hoàn Kiếm Lake in Hanoi.
- [x] Jump to the Đà Nẵng International Fireworks Festival and watch spectators fill the riverside grandstands.
- [x] Visit the annual Yi Peng lantern release in Chiang Mai with a crowd, candle ceremony and fireworks.
- [x] Watch crowds trade splashes on Bangkok’s Khao San Road during [Songkran](guide.md#songkran).
- [x] Watch the [Dragon Bridge show](guide.md#dragon-bridge-show) in Đà Nẵng.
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

## Windows live wallpaper

Windows has no API for live HTML wallpaper. Third-party hosts such as [Lively Wallpaper](https://github.com/rocksdanister/lively) and Wallpaper Engine place a borderless browser window behind the desktop icons and load a normal web page. The plan is a render-only build that such a host can load.

- Prepare the scene in the normal app: choose the pin, camera, theme, hour and fixed weather, then save the baked scene.
- Package `index.html`, assets and the saved scene for the host. The wallpaper page must not request map, weather, font or other data while it renders.
- Use a fixed or slow-orbit camera framed for the desktop, including space for desktop icons.
- Cap the frame rate and use fewer vehicles than the interactive app. Pause the simulation when the host reports that the wallpaper is hidden or the desktop is locked.
- Keep the OpenStreetMap attribution visible in the scene or in the package settings.
- Lively Wallpaper accepts a folder or zip with `index.html`. Wallpaper Engine uses a Web wallpaper project with `project.json` and optional user properties.
- Test on a desktop GPU and on laptop integrated graphics. Record GPU use, memory and battery drain. Offer a pre-rendered video loop for hosts without WebGL or low-power use.
