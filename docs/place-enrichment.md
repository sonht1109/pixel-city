# Place enrichment and common building designs

Draft, 2026-12-26

## Status

- Phase 1 is implemented: more OSM tags, OSM POI matching and category designs.
- Phase 2 is implemented and tested with synthetic data. The first real import
  needs a Hugging Face account that accepted the Foursquare terms.
- Phase 3 is not started.

Decisions and changes from the draft:

- **Access path:** the importer reads the newest gated Hugging Face release with
  `HF_TOKEN`, or local Parquet files with `--source`.
- **Where it runs:** the `import-places` Compose service. It uses the import image.
- **Script name:** `scripts/import_places.py`. `scripts/release.py` publishes both
  map and places releases, so a daily map import keeps the places file.
- **More rows are skipped:** `privatevenue` and `doesnt_exist` flags, and rows with
  `date_closed`. Private venues can be homes.
- **ATMs are ignored.** They are common and do not define a building.
- **Match target:** only `building=*` outlines, not `building:part`. Parts take the
  category of their outline in the browser.
- **Large buildings:** a shop, food, bank or office place does not set the category
  of a building above 1,000 m2.
- **Cell borders:** places and buildings are read 250 m beyond the cell margin. Then
  neighboring cells give the same tags to a shared building.
- **Added names** have a `pixel:name` tag with the source, `osm` or `foursquare`.
- **Failed enrichment:** the chunk is served with OSM shapes only and `no-store`, so
  Nginx does not keep it.
- **Signs:** a tile shows at most 48 signs. Stations and mapped names come first.
  The map data has no sign design, so these are estimates. A sign hangs on the wall
  that faces the nearest street: above a shopfront, or below the roof of a large
  building.
- **Address names:** a building without a name uses `addr:housename`. Many towers have
  their name only there. OSM data wins, so a Foursquare name does not replace it.
- **Shop signs:** the `pixel:shops` tag lists up to 4 shops of a building. The size rule
  for large buildings does not apply, because a shop sign does not change the building.
  A tile shows at most 48 shop signs, in addition to 48 name signs. The old frontend
  ignores the tag.
- **Recent places win:** one year of age counts as 5 m of distance. The import skips
  places without an update for 5 years. It also drops an older place when a newer one
  has the same address and group.
- **Name signs face the main road:** a main road counts as 25 m closer than a lane. A
  large building repeats its name on the opposite side, after all other names have a
  sign. A wall that a neighbor covers gets no sign.
- **Radius:** 25 m stays. In the densest Hanoi cell, OSM POIs alone set a category
  for 1,385 of 8,407 buildings. Bangkok is not tuned yet.
- **Chunk size:** the dense Hanoi cells grow by about 1.3%.

## Goal

Give buildings a category-based common design using:

1. OpenStreetMap building and place tags.
2. Foursquare OS Places as a free, self-hosted POI enrichment layer.
3. Deterministic procedural detail when both sources have no style tags.

The browser must not call Foursquare directly. `map-api` merges place data into
chunks while it builds a 1 km cell.

This is not a source of real architecture. Foursquare OS Places has POI names,
categories and addresses. It has no height, floors, colour, facade, roof or
popularity score.

## Data sources

| Source                          | Role                                                              | License    | Access                                                       |
| ------------------------------- | ----------------------------------------------------------------- | ---------- | ------------------------------------------------------------ |
| Geofabrik PBF -> GeoDesk `.gol` | Geometry, heights, levels, roof, colour, material, place tags     | ODbL 1.0   | Already self-hosted                                          |
| Foursquare OS Places            | POI name and category for popularity/common design                | Apache 2.0 | Free; gated through Foursquare Places Portal or Hugging Face |
| OSM POI nodes                   | Local shops, amenities and tourism nodes that sit near a building | ODbL 1.0   | Already in the `.gol` index                                  |

Foursquare OS Places is downloaded offline per country. Do not add a live
Foursquare API dependency.

Useful OS Places columns: `fsq_place_id`, `name`, `latitude`, `longitude`,
`fsq_category_labels`, `address`, `country`, `unresolved_flags`.

Skip rows with `unresolved_flags` such as `closed`, `delete`, `duplicate` or
`inappropriate`.

## Release bundle

Extend each country release directory:

```text
data/releases/vn/<revision>/
  vn.gol
  places.sqlite
  release.json
```

`places.sqlite` schema:

```sql
CREATE TABLE places (
  id INTEGER PRIMARY KEY,
  fsq_place_id TEXT,
  name TEXT NOT NULL,
  category TEXT,
  group_name TEXT,
  tag_key TEXT,
  tag_value TEXT,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  date_refreshed TEXT
);

CREATE VIRTUAL TABLE places_rtree USING rtree(
  id, min_lat, max_lat, min_lon, max_lon
);
```

Index `places_rtree` for every row. Example query by chunk bounds:

```sql
SELECT p.name, p.group_name, p.tag_key, p.tag_value, p.lat, p.lon
FROM places p
JOIN places_rtree r ON p.id = r.id
WHERE r.max_lat >= ? AND r.min_lat <= ? AND r.max_lon >= ? AND r.min_lon <= ?
ORDER BY p.id
```

The release revision digest includes the OSM source hash, chunk settings and
places digest. Updating places creates a new revision and new chunk URLs.

## Category mapping

Normalize Foursquare category labels to a small common design group:

| Group       | Foursquare examples                       | Common OSM-like tag                     |
| ----------- | ----------------------------------------- | --------------------------------------- |
| `transport` | Train station, Metro station, Bus station | `public_transport=station`              |
| `hotel`     | Hotel, Resort, Bed and Breakfast          | `tourism=hotel`                         |
| `food`      | Restaurant, Cafe, Fast Food, Bar          | `amenity=restaurant/cafe/fast_food/bar` |
| `shop`      | Clothing, Convenience, Supermarket, Mall  | `shop=yes` or a narrower shop value     |
| `office`    | Office, Coworking Space                   | `office=yes`                            |
| `hospital`  | Hospital, Clinic                          | `amenity=hospital` or `amenity=clinic`  |
| `school`    | School, University, College               | `amenity=school`                        |
| `temple`    | Temple, Pagoda, Church, Mosque            | `amenity=place_of_worship`              |
| `market`    | Market, Street Market                     | `amenity=marketplace`                   |
| `bank`      | Bank, ATM                                 | `amenity=bank`                          |
| `fuel`      | Gas Station                               | `amenity=fuel`                          |
| `landmark`  | Museum, Attraction, Monument              | `tourism=attraction`                    |

Also store `group_name` in a synthetic `pixel:place` tag. The importer writes
`tag_key` and `tag_value`; the API does not need to know the full Foursquare
taxonomy.

OSM tags always win. A building that already has `shop`, `amenity`, `tourism`,
`office`, `healthcare`, `craft`, `historic`, `religion` or a specific building
type is not overwritten by a Foursquare POI.

## Import pipeline

New script: `scripts/import-places.py`.

1. Read a local OS Places Parquet directory or an authenticated Hugging Face
   or Places Portal export for the country bounds.
2. Filter by country bounding box.
3. Drop closed/duplicate/inappropriate rows.
4. Normalize category labels to group/tag columns.
5. Write `places.sqlite` into staging.
6. Publish a release revision:
   - hardlink the existing `.gol` file;
   - copy the new `places.sqlite`;
   - update `release.json`;
   - atomically switch `manifest.json`.
7. Clean old release bundles best effort.

Automation:

- Separate systemd timer, for example weekly or monthly.
- Same lock pattern as `import-country.sh`.
- `DRY_RUN=1` support.
- If the download or import fails, keep the previous manifest unchanged.
- If OS Places is unavailable, publish or keep an OSM-only release.

## Chunk API merge

In `ChunkBuilder.java`:

1. Run the GeoDesk query for the 1 km cell bounds.
2. Collect POI candidates:
   - OSM nodes with `amenity`, `shop`, `office`, `tourism`, `healthcare`,
     `craft` or `historic`;
   - rows from `places.sqlite` inside the bounds.
3. Build closed building footprints from OSM ways.
4. Match each candidate to a building:
   - prefer the smallest building or building part that contains the point;
   - otherwise match the nearest building edge within 25 m;
   - ignore candidates with no match.
5. Apply tags to the matched building:
   - first match OSM POI node tags;
   - then Foursquare tags fill missing place/name fields;
   - never overwrite existing OSM tags.
6. Return the normal `{nodes, ways, trees, turns}` format. The rendered
   building way carries the merged tags.

Failure handling:

- Missing `places.sqlite` or SQLite error: soft fallback to OSM-only chunks.
- Invalid SQLite schema: soft fallback and log once.
- Query timeout or oversized chunk: fail the request as today.
- OSM import failure: keep the live manifest unchanged.

## Frontend common designs

Add a `placeCategory(tags)` resolver in `geometry.js`:

```text
station, temple, hotel, food, shop, office, hospital, school,
market, bank, fuel, industrial, residential, generic
```

Use explicit OSM or merged tags first, then footprint heuristics:

| Category         | Style hints                                                          |
| ---------------- | -------------------------------------------------------------------- |
| `station`        | Teal roof, ribbon facade, station sign                               |
| `hotel`          | Mid/tall ribbon or glass, warm accent sign                           |
| `food`           | Low/mid facade, awning, red/orange sign band                         |
| `shop`           | Bright retail facade, awning, sign band                              |
| `hospital`       | Clean white facade, red sign/cross                                   |
| `school`         | Warm facade, sign over entrance                                      |
| `temple`         | Hipped/dome roof, temple palette                                     |
| `market`         | Low industrial roof, warm palette                                    |
| `bank`, `office` | Ribbon or glass, cool sign                                           |
| `generic`        | Deterministic variation from footprint size, aspect, frontage and ID |

Never break a tile when a tag is missing. Fall back to the current procedural
renderer.

## Attribution

Keep OSM attribution visible. Add Foursquare OS Places attribution and Apache
2.0 notice in `public/data/README.txt` or the site credits when the enrichment
layer ships. Document source snapshot dates and transformation in release
metadata.

## Later phases

1. **Phase 1:** expose more OSM tags and add category-based common designs.
2. **Phase 2:** add offline Foursquare OS Places `places.sqlite` enrichment.
3. **Phase 3:** optional Google Open Buildings heights and curated landmarks.

## Open questions for implementation session

- Which Foursquare access path will be used: Places Portal token, Hugging Face
  gated download or a local Parquet export?
- Where should the place import run: host script or a new import container
  profile?
- Initial matching radius: 25 m, tuned against a few dense Hanoi and Bangkok
  cells.
- Chunk size budget after adding merged tags.
