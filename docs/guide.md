# Exploring Pixel City

[Pixel City](../README.md)

[Search](#search) · [Controls](#controls) · [Saved views](#saved-views) · [Special events](#special-events) · [Atmosphere and themes](#atmosphere-and-themes) · [Performance](#performance-settings)

## Search

Select **Search** next to the city name or tap the magnifying glass on mobile. Enter an address or place name, press **Go** or Enter, then choose a match. Try `Hồ Hoàn Kiếm`, `วัดพระแก้ว กรุงเทพมหานคร` or `天安门 北京`. If the right result is missing, try separating the place and city with a space. House numbers and local names depend on OpenStreetMap coverage.

You can also paste decimal coordinates such as `21.0285, 105.8542` or a full Google Maps, Apple Maps, OpenStreetMap or Pixel City link containing coordinates. The browser reads these locally. Expand short links first.

The form shows whether the pin is covered locally. During a new search the previous scene stays available until map data arrives. **Cancel** stops a pending lookup. **Retry** repeats a failed lookup. For a direct link use `/?lat=21.027843412445435&lon=105.85230032633304`.

See [map coverage](maps.md#coverage) for available regions and [place search](maps.md#place-search) for what the browser sends to Photon.

## Controls

- Drag to pan, scroll to zoom and right-drag or Shift-drag to rotate. On touchscreens, use two fingers to pinch and twist. Arrow keys pan, Q and E rotate, and + and − zoom.
- The compass points north and resets rotation when pressed. The target button recenters the pin and resets zoom. Settings control shadows, the pin, driving side, time of day, weather, theme and saved maps.

To follow someone through the neighborhood, try a [bus ride](simulation.md#bus-stops) or [taxi ride](simulation.md#taxi-rides-and-emergency-calls).

### Clock and playback

Press the clock beside Pause to show or hide the time controls. Pick a **Local date** in the current year at the pin and adjust the time in one-minute steps. The clock previews the time as you drag. The streets update when you stop moving the slider. The selected date sets the weekday, daylight, automatic holiday theme and scheduled shows. **Workday** and **Weekend** override the weekday. **Now** restores the live local date and time. Picking an hour starts the streets again with the usual traffic of that hour. Pause freezes traffic, walkers and falling rain or snow.

The hour starts at the local time of the selected place. The app looks up the time zone in the browser with [tz-lookup](https://github.com/photostructure/tz-lookup), which can be wrong close to a border. Vietnam and Thailand use fixed zones. If the lookup fails, the app estimates the hour from the longitude. Opening another place returns to its local time.

## Saved views

Select **Share view** → **Copy link** to copy a URL with the location, camera, date, hour, day type, driving side, pause state, time of day, weather and theme. Each browser runs its own simulation.

Returning to the homepage opens the last successfully loaded pin with its manually chosen date, hour, day type and pause state. Clearing recent searches also forgets that pin and its playback settings. A new location starts at its own local time.

This browser remembers your performance settings, pin visibility, horn sounds, theme, time of day and weather. Driving-side overrides are saved separately for each country. Saved horn sounds start after a click or key press. Explicit settings in a shared link take priority for that visit and leave your saved choices intact.

## Special events

Use the party popper beside the clock to open **Special events**. Choose an event to jump to its location and start playback. For a multi-day festival, open the clock and choose **Festival day** or **Festival night** to switch dates at the same local hour.

### Hanoi New Year countdown

Choose **Hanoi New Year countdown** to jump to **23:59:50 on December 31** at Hoàn Kiếm Lake. As the numbers count down from 10 on screen and on the stage, spectators stand up in a wave, bounce with the count and wave light sticks. At midnight, everyone jumps together as **Happy New Year!** and the new year appear over the fireworks. Pause freezes the preview. Select the event again to replay it, or choose **Now** to follow Hanoi time (UTC+7). **Lighting effects** controls the light sticks, fireworks and their reflections.

[Hanoi’s 2027 programme](https://thanglong.baochinhphu.vn/ha-noi-to-chuc-chuoi-hoat-dong-chao-don-nam-moi-2027-103261228154431072.htm) runs from **20:00 on December 31, 2026** to **00:10 on January 1, 2027** on the east side of the lake. Fireworks start at **00:00**. The simulation uses the programme’s end as the fireworks cutoff and repeats the schedule annually. The floating stage, ten-second countdown and fireworks choreography are illustrative.

Open the clock and choose **Festival time → Crowd view · 23:59:49** for a close-up starting one second before the count. Choose **Countdown** for the wide lake view.

The cheers gradually fade over the first four minutes of the new year. Try **Crowd view · 00:03** to see some guests still waving while others lower their arms, sit down or walk to their rides. About one in five leaves during the fireworks. Most stay for the finale.

Use **Festival time** to follow arrivals and departures. Guests start arriving at **18:00**. Try **Arrivals · 19:00** to watch them step out of cars and shuttles and walk along the boardwalk to the stage. After the fireworks, try **Departures · 00:11** or **Last rides · 00:13**. Guests walk briskly through the aisles. Some head home along the lake, while others queue at two shuttle stops or meet a ride at the main gate. Each shuttle carries up to 20 people across all three stops. The stage stays up until the last vehicle clears. These travel times and the reserved stretch of Đinh Tiên Hoàng are simulated. **Pedestrians** sets attendance and **Traffic** controls pickup frequency.

### Đà Nẵng International Fireworks Festival

Choose **Đà Nẵng fireworks festival** to see the first display over the Hàn River. The [2026 festival schedule](https://diff.vn/en/diff-news/all-about-diff-2026-one-of-the-worlds-most-exciting-summer-festivals/) covers May 30, June 6, 13, 20 and 27, and the July 11 final. The [city’s visitor guide](https://danangfantasticity.com/en/important-notes-for-attending-diff-2026) puts the programme at **20:00–22:00**, with about 20 minutes per team. The launch site is at Hàn River Port, across from the Trần Hưng Đạo grandstands.

The simulation places the two displays at **20:30–20:50** and **21:15–21:35**. Try **18:00** to watch arrivals by car and shuttle, or **22:15** to watch the stands empty and people queue for rides home. Arrival and departure times, crowd size and choreography are illustrative. **Lighting effects** controls the fireworks and reflections.

The [2027 city calendar](https://danangfantasticity.com/en/tin-tuc/danh-muc-su-kien-va-le-hoi-da-nang-2027) lists May through July. Until specific dates are published, the simulation marks the schedule as estimated and uses five Saturdays starting on the last Saturday of May, with a two-week gap before the final.

### Yi Peng

Choose **Chiang Mai lantern festival** to jump to the first release at **20:15** in Thailand. The pin is the [CAD Cultural Center Lanna arrival point](https://ticket.chiangmainightsafari.com/en/manual/guide-for-fit-cad-khomloy-sky-lantern-festival-24-25-november-2026/) in Mae On, Chiang Mai (`18.766364, 99.242175`). The layout and crowd are illustrative. Visitors arrive from 14:30, candles light at 19:40 and lanterns rise from 20:15 until 20:45.

Zoom in at **20:15** to see guests stand, lift lanterns with both hands and let go in waves. They cheer and hop as the lanterns drift away, then take turns sitting down for a few seconds before their next launch.

Try **16:00** to watch people walk in through the side gates or get out of cars and shuttles at the main entrance. At **20:45** the crowd starts heading home in groups. Try **20:47** to see the paths fill up or **20:50** to watch the last pickups. Some guests walk home through the side gates. Others queue and board one by one, with up to 20 people on each shuttle. The stage stays up until the last person and vehicle have left. The festival plays forward from the selected hour and freezes with Pause. The temporary lane, shuttle schedule and departure times are simulated. **Pedestrians** controls crowd size, **Traffic** sets vehicle frequency and **Lighting effects** controls halos and fireworks.

Both nights follow the same programme. Use **Local date** to switch nights. The [2026 dates are November 24–25](https://yipenglanternfestival.in.th/event/chiang-mai-cad-yi-peng-khomloy-sky-lantern-festival-2026/) and the [2027 dates are November 13–14](https://yipenglanternfestival.in.th/event/chiang-mai-cad-yi-peng-khomloy-sky-lantern-festival-2027/). For later years the simulation estimates the November full moon until published dates are added to `src/yi-peng.js`. Dates outside the pin’s current year revert to today, including in saved and shared views. Live weather still uses current conditions.

### Songkran

Choose **Songkran water fight** to visit Khao San Road in Bangkok at **15:00** on April 13. Pan along the street or follow people into the nearby footpaths. They keep walking as they trade splashes and turn to spray new people they meet. When a gun runs dry, its owner steps out to one of the blue tanks on either side of the road, pumps more water into the gun and rejoins the fight.

During the water fight, only participants with water guns enter Khao San Road. Other pedestrians and vehicles use the surrounding streets. The simulation runs **April 13–15, 12:00–22:00** each year, based on the [2026 water play hours](https://www.thestar.com.my/aseanplus/aseanplus-news/2026/04/13/bangkok-steps-up-safety-measures-for-songkran-festival-2026). **Settings → Pedestrians** controls the crowd. Low brings 384 people, Full brings 768 and Off leaves the stalls empty.

### Dragon Bridge show

Watch Cầu Rồng breathe fire and spray water in Đà Nẵng. Choose **Dragon Bridge show** under **Special events** for a weekend preview at **21:00**. The simulation runs two rounds of nine fire bursts, three water rounds and changing lights until 21:15. Live mode schedules the show on Friday through Sunday, January 1, April 30, May 1, September 2 and the app’s Tết dates. Special event changes are not synced.

## Atmosphere and themes

**Time of day** follows the picked hour. Light gradually warms at sunrise and sunset, brightens as the sun climbs above the pin and fades into night. Changes in the hour or weather fade in over a fraction of a second. **Weather** defaults to **Live**. In **Settings → Atmosphere**, you can override either independently. For example, choose **Dusk** and leave **Weather** on **Live** to see the pin’s current weather at sunset. Shared links preserve the mode, so a live view updates when someone opens it.

Tall streetlights along roads, bridges and ramps switch on at 6 PM and off at 6 AM. On bridges the poles stand on the deck edge and the light follows the slope of the road. They follow the hour picker, even when you override the sky or weather. **Now** uses the local time at the pin.

When either setting is automatic, the browser sends the displayed pin’s latitude and longitude rounded to three decimal places to [Open-Meteo](https://open-meteo.com/), including for local maps. It checks temperature and weather every 15 minutes. Choose fixed values for both settings to stop these requests.

The footer shows the temperature in °C when available. Clothes follow it in four steps: hot from 30°C, mild from 22°C, cool from 15°C, and cold below that or in snow. Without a temperature, people dress for mild weather. In rain, from drizzle to thunderstorms, walkers carry umbrellas or wear hooded coats and ponchos, and everyone on a motorbike wears a raincoat. Manually selecting snow or rain also changes their clothing.

If a check fails, the browser retries after five minutes. It keeps the last conditions for that pin and labels them **Last**. Until the first successful report, live weather defaults to clear.

[Time, weather and theme settings](../src/atmosphere.js) change lights, fog and shader uniforms. Loaded tiles stay as built. At night, some windows light up and lamps, signals and headlights glow. Rain darkens surfaces and adds puddles to paved ground. Snow settles on flat surfaces. Rain and snow are instanced particles.

**Settings → Atmosphere → Holiday theme** defaults to **Auto**. The selected date determines the theme, defaulting to today at the pin. Choose **Classic** to keep the original trees all year, or pick any holiday to preview it. A shared link preserves the selected mode for that visit.

| Theme                           | Automatic dates                                                 | Decorations                                                                                                                           |
| ------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Christmas                       | December 15–26                                                  | Snowmen in red scarves stand among decorated evergreens. A light dusting covers flat surfaces unless the weather already brings snow. |
| New Year                        | December 27–January 3                                           | Violet trees with gold ribbons and firework ornaments.                                                                                |
| Tết (Vietnamese Lunar New Year) | New Year’s Eve through the seventh day of the first lunar month | Pink peach and golden apricot blossoms, red lanterns and fallen petals.                                                               |
| Classic                         | All other dates                                                 | Original city colors and trees.                                                                                                       |

During **Christmas**, a few snowflakes drift down unless it’s already snowing. During **Tết**, pink and golden petals flutter down. Both can appear alongside rain. Turn off **Weather effects** to hide the falling particles.

At night, **New Year** and **Tết** also launch occasional fireworks over the city. Turn off **Lighting effects** to hide them. Pause freezes the fireworks and falling particles in place.

The browser calculates [Tết using the Vietnamese lunar calendar](https://xemamlich.uhm.vn/calrules_en.html) with [@tuquet/lunar](https://www.npmjs.com/package/@tuquet/lunar). Each pin enters the holiday at its own local midnight. No network request is needed for the calendar. Switching themes reuses the tree locations on loaded tiles and keeps the weather and traffic running.

## Performance settings

Open **Map settings → Performance**. New browsers start on **Balanced**. Existing graphics, shadow and speech bubble choices carry over. Adjust individual controls to customize a preset. The menu shows **Custom** whenever the combination differs from all three presets. These choices stay on this browser when you share a view.

| Preset      | Graphics | Frame rate limit | Traffic | Pedestrians | Shadows |
| ----------- | -------- | ---------------- | ------- | ----------- | ------- |
| Performance | Low      | 30 FPS           | Low     | Off         | Off     |
| Balanced    | Standard | 60 FPS           | Medium  | Low         | Off     |
| Quality     | High     | Unlimited        | Full    | Full        | On      |

**Performance** also simplifies regular vehicles and switches off pets, speech bubbles, weather effects and lighting effects. Balanced and Quality enable these features. You can set a 15 FPS limit separately. Lower frame limits keep traffic moving at its usual speed.

- Low and Medium traffic use 50% and 75% of the usual arrival rate and road capacity. Low pedestrian density targets half the usual crowd. With pedestrians off, buses pass every stop. Taxi passengers still appear at buildings.
- Changing density, pets or trains restarts traffic and ends active rides. Trains are a separate preference that presets leave alone.
- Weather effects control rain, snow, fog and wet surfaces. Weather still affects the sky, clothing and races. Lighting effects control halos and pools of light on the ground. Lamps and traffic signals remain visible.
