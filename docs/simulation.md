# Street life and traffic

[Pixel City](../README.md)

[Daily activities](#daily-activities) · [Bus stops](#bus-stops) · [Taxis and emergency calls](#taxi-rides-and-emergency-calls) · [Trains](#trains) · [Trash collection](#midnight-trash-collection) · [Night races](#night-races) · [Traffic rules](#level-2-simulation)

Use the [clock](guide.md#clock-and-playback) to try these activities. All times are local to the pin. Routes depend on the streets, buildings and tracks available in [the map data](maps.md).

## Daily activities

The [daily schedule](../src/day.js) sets the traffic for each hour of a workday or a weekend. A workday is busiest from 8 to 10 AM and from 4 to 6 PM. These levels are illustrative and use no live traffic data.

People walk from [door to door](../src/doors.js). Each trip starts inside a building. Walkers finish their trip by going inside their destination or boarding a bus. People out for a stroll return to the building they left. Areas without reachable entrances have no walkers. Doorways are estimated on walls facing a reachable pavement.

At elevated stations, walkers can climb [mapped stairs](../src/station-access.js), cross a level footbridge and enter the station, or make the reverse trip. The map needs a connected station outline, raised footway, straight stairs and a reachable path at street level. The stairs shift to clear traffic where needed. Trips end at the station door. Train boarding is not simulated.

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

Office workers wear suits, waistcoats or blouses and carry a work bag. Students wear a uniform and a backpack, with a red scarf in Vietnam. Most students walk in groups of two or three and tell [jokes](../src/jokes.js). Drivers and riders stuck in the middle or at the end of a jam honk now and then, but not close to a traffic light. Three [sound waves](../src/honk.svg) briefly appear in front of a honking vehicle. **Settings** has switches for the speech bubbles and for the horn sounds, which are off by default.

## Bus stops

Try [34 Văn Cao in Hanoi](https://pixel-city.sonht.top/?lat=21.0390429&lon=105.8153893&hour=9&zoom=4) or the Hoàn Kiếm Lake sample. Passengers stand under a glass roof with an open entrance facing the street. The shelter stays visible even when map icons are hidden.

Hover over a button in the bottom toolbar or focus it with the keyboard to read its label. The **signpost** button shows or hides all mapped bus stops. The icons start off and the browser remembers your choice. Select a blue icon to follow a walker to that stop. If nobody nearby can reach it, the icon explains why the pickup was skipped. The **bus** button finds the nearest served stop with an available passenger, even with the icons off. The camera follows the walker to the shelter, onto the bus and along the route until the bus leaves the neighborhood. Choose **Cancel wait** or **Stop following** to restore your view, or pan to take control.

[Buses](../src/buses.js) run from **5 AM until 10 PM** in the pin’s local time. An approaching bus looks for a solo walker within 24 metres who can reach the shelter in time without crossing traffic, tracks or buildings. Groups and people walking dogs stay together. If nobody qualifies, the bus passes the stop. Passengers board at the front and get off at the rear. For a requested ride, the walker reaches the shelter before flagging down a bus or calling one from upstream. A blocked curb can delay pickup until the next bus. Outside service hours, the wait control disappears. Select a gray icon to see service hours or find out whether the stop has a simulated route.

Stops come from OpenStreetMap nodes tagged `highway=bus_stop` or both `public_transport=platform` and `bus=yes`. Blue buttons appear only where a simulated major-road route has a safe place to stop beside the curb. The simulation aligns platforms with the rendered street and uses its own routes and service hours. For older Hanoi and Bangkok packs and the hosted export format that omitted stops, the browser loads a compressed OpenStreetMap stop file for the country. Current map exports supply stops directly. See [bus stop data](maps.md#bus-stop-data) to rebuild the fallback files.

## Taxi rides and emergency calls

Choose **Follow taxi** while a car or motorbike taxi has a [booking](../src/taxis.js). The camera favors the nearest upcoming pickup and stays with that taxi through drop-off. If all passengers are already aboard, it joins a ride in progress. Pan to take control or choose **Stop following** to return to your previous view. The camera also returns when the ride ends.

Each ride needs two reachable entrances at least 500 metres apart along the taxi’s route. Buildings at least 20 metres tall get extra weight. As the taxi approaches, the passenger steps outside and waves. Once the taxi stops, the passenger walks to the curb, greets the driver and boards. The taxi roof light goes out or the passenger rides on the back of the bike. At drop-off, a gold coin rises above the taxi as the passenger pays the driver and says goodbye. If the curb stays blocked, the taxi skips the stop.

Compact box trucks share car lanes. Occasionally an ambulance or police car sets off with flashing lights. Emergency vehicles can exceed the speed limit and pass red lights when their path through the junction is clear. They still wait for other vehicles, pedestrians and trains.

## Trains

[Trains](../src/metro.js) run on mapped `rail`, `subway`, `light_rail`, `monorail` and `narrow_gauge` tracks, on the ground or elevated. Trams, tracks below the ground and lines that use only yard or siding tracks have no trains. On a line with two tracks, a train comes every 80 seconds in each direction and keeps to the driving side. On a single track, the directions take turns, so the interval is longer. At most eight tracks have trains in one scene.

Trains stop for 14 seconds at mapped stations. At the end of a track they wait and go back. A building that a track passes through has an open hall at the level of the track, and stations have platforms there. A station without a mapped height ends just above this hall. Tracks that end at a switch in the scene have no trains. All positions depend only on the simulation clock. The timetable is illustrative and uses no real schedules.

A road or footpath that meets a track on the ground is a level crossing. The barrier closes before a train comes, and vehicles and walkers wait until the train has passed. The road and the track must share a node on the map. A ground ramp next to a short rail bridge is an estimate, so a train there can pass low over a road.

## Midnight trash collection

Schools, hospitals and buildings at least 20 metres tall get a green bin with a yellow lid where space allows. Ordinary houses are excluded. The bin goes near the curb, or beside the building if there is no suitable street.

At midnight local time, a [garbage truck](../src/collection.js) sets out only if it can reach at least one bin. It takes a random through route with up to five stops. A worker carries a bag from each bin to the truck. The crew skips blocked curbs. Set the hour to **00:00** to replay a run and choose **Follow trash truck** to ride along between stops. Zoom or rotate while following. Pan to take control, or choose **Stop following** to return to your previous view.

## Night races

Set the hour to **02:00** to try a [motorbike race](../src/race.js). Races start between 2 AM and 6 AM local time only in big cities. Light rain, rain, heavy rain and storms prevent starts and end any active chase. The loaded map needs at least three buildings 42 metres tall or higher and a through route with room for the riders. Select **View race** to follow the riders. Pan to take control or choose **Stop following** to return to your previous view. The camera also returns when the last police motorcycle leaves.

Five to seven racers ride up to two abreast. Riders vary their pace and can trade the lead. Each row weaves independently on clear straights, sometimes crossing into oncoming lanes. Two police motorcycles hold their lane, slow for turns and accelerate to catch up. The whole group runs red lights. Racers honk every few seconds. Between police orders to pull over, they tease the officers, brag to each other and occasionally laugh. The speech bubble and horn sound settings also apply to races.

The race starts only when the route is clear and the group can cross any railway before the next train. Other vehicles and pedestrians yield along the route. Each stretch reopens as the last officer passes.

## Level 2 simulation

The [street models](traffic.png) include animated pedestrians, helmeted riders, taxis, buses and three-lens signals. The image shows an earlier set of models. [Outfits](../src/wardrobe.js) combine separate tops, bottoms, hair and hats for women and men. The [traffic mix](../src/regions.js) depends on the country: Vietnam has mostly motorbikes, cyclos and small electric cars, and Thailand has more pickups and tuk-tuks. Other countries share one mix. Taxis, buses, couriers and bike taxis use the [colors of local operators](../src/brands.js), without logos or names. Skin tones use [adjustable artistic presets](../src/regions.js) for regions worldwide. These weights are illustrative. The app looks up the pin locally, uses the most specific matching preset and gives all four shades equal weight for unknown locations. Presets leave walking routes and speeds unchanged.

In right-hand traffic, cars and trucks use the two leftmost through lanes, motorbikes use up to three rightmost lanes, and buses keep to the right curb. Left-hand traffic mirrors these choices. Vehicles line up for turns and respect mapped lane arrows. Buses merge back toward the curb before boarding. Vehicles pick the clearer entry and can signal and merge into an open gap on a straight stretch. Even a stopped driver can merge when space opens up. Drivers reserve the whole lane change before moving across. Bikes can ride abreast in a wide single lane or filter between wide through lanes at reduced speed. Regular cars and motorbikes can cruise up to 25% faster off peak, within vehicle limits and mapped speed limits or road-class estimates. The routing graph applies access and one-way tags plus standard via-node and via-way restrictions.

A vehicle reserves the space its body sweeps as it turns. It waits for room on the far side before entering a junction. On a major road, queues can extend past an unsignaled side street or median opening when no simulated route uses that branch. Before extending a reservation, the simulation checks whose remaining routes would cross the proposed stopping position. If stopping there would create a circular wait, the vehicle waits farther back. A turn signal blinks from 30 metres before a left or right turn until the vehicle leaves the junction. Nearby signal heads share a two-phase clock. At unsignalized conflicts, major approaches have priority, with longer waits increasing priority. Buses are about 10 metres long. They use only routes where every street is a major road. As stopped queues fill the network, the simulation reduces arrivals. Trips start and finish beyond the visible area. At low zoom, the camera limits panning to keep those endpoints off screen.

Walkers use the pavement of residential streets, living streets, unclassified streets and service roads, and mapped footpaths. They stay off road bridges, highways and the pavement of main roads. They cross a main road only at a mapped crossing or signal, and never cross a motorway or trunk road. The rules use road types, because land use is often missing from the map.

Each traffic light phase lasts 30 seconds. Cars and bikes can move up beside a queue if they can finish the lane change before the stop line. They wait there on red. On green, each driver checks the path through the junction and the space beyond it. Drivers with a clear path can accelerate together, even if a vehicle beside them stays stopped.

At signals, walkers wait for traffic to stop on red and check that the whole group has time to cross. Elsewhere, they gather briefly and yield to approaching vehicles. After eight seconds they take the next safe gap. On busy roads they can hold back new arrivals for up to three seconds while vehicles already on the crossing clear it. People on either curb can join a crossing group for three seconds. Everyone reserves a clear path before leaving the curb, and a walker who waits too long looks for another route.

Signals and traffic are simulated. The model does not evaluate conditional access rules or every vehicle-specific restriction. Lane selection and signal grouping are estimates. The map widens very narrow two-way roads for passing clearance. Detailed elevation profiles, complete multipolygon assembly and live traffic feeds remain outside this prototype.
