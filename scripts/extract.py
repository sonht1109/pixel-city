"""python3 scripts/extract.py hoan-kiem vietnam.osm.pbf (requires osmium 4.4)"""
import json
import math
import sys
from pathlib import Path

import osmium as osm

from bus_stops import is_bus_stop

city, source, *options = sys.argv[1:]
if options and options != ['--pack']:
    raise SystemExit('Usage: extract.py CITY SOURCE [--pack]')
pack = bool(options)
radius = 12
extent = radius * 1000 + 200 if pack else 920
centers = ({'hanoi': (21.0409775, 105.7901997), 'bangkok': (13.7246073, 100.5386843)}
           if pack else {'hoan-kiem': (21.027843412445435, 105.85230032633304)})
if city not in centers:
    raise SystemExit('Choose ' + ' or '.join(centers) + (' for --pack' if pack else ' for the sample'))
lat, lon = centers[city]
dx = 111320 * math.cos(math.radians(lat))
node_bounds = (extent / 111320, extent / dx) if pack else (.009, .009)
first_bounds = ((extent + 5500) / 111320, (extent + 5500) / dx) if pack else (.06, .06)
fields = set('highway name name:en lanes lanes:forward lanes:backward turn:lanes turn:lanes:forward turn:lanes:backward maxspeed maxspeed:forward maxspeed:backward width oneway junction motor_vehicle vehicle access motorcar motorcycle bridge layer tunnel building building:part building:levels building:min_level building:colour building:material height min_height roof:shape roof:height roof:levels roof:colour roof:material roof:orientation natural leisure landuse landcover place waterway amenity surface area railway public_transport station subway tracks service usage'.split())
fields.update(('artwork_type', 'colour', 'bridge:support', 'bridge:structure'))
building_fields = set('shop office tourism healthcare craft historic religion'.split())
nodes, ways, turns = {}, [], []
reader = (osm.FileProcessor(source)
          .with_locations('sparse_file_array' if pack else 'flex_mem')
          .with_areas(osm.filter.TagFilter(('natural', 'water')))
          .with_filter(osm.filter.KeyFilter('artwork_type','highway','railway','public_transport','building','building:part','leisure','natural','landuse','landcover','place','surface','waterway','restriction','amenity')))
date = reader.header.get('osmosis_replication_timestamp')
for item in reader:
    if item.is_node():
        if abs(item.lat-lat) >= node_bounds[0] or abs(item.lon-lon) >= node_bounds[1]:
            continue
        highway = item.tags.get('highway')
        if is_bus_stop(item.tags):
            nodes[item.id] = [item.lat, item.lon, 'bus_stop', item.tags.get('name', '')]
        elif highway in ('traffic_signals','crossing','stop','give_way') or item.tags.get('natural') == 'tree':
            nodes[item.id] = [item.lat, item.lon, item.tags.get('highway','tree')]
    elif item.is_way():
        if len(item.nodes) < 2:
            continue
        first = item.nodes[0]
        if abs(first.lat-lat) > first_bounds[0] or abs(first.lon-lon) > first_bounds[1]:
            continue
        if not any(abs(n.lat-lat)*111320 < extent and abs(n.lon-lon)*dx < extent for n in item.nodes):
            continue
        tags = {k:v for k,v in item.tags if k in fields}
        if ('building' in tags or 'building:part' in tags) and 'location' in item.tags:
            tags['location'] = item.tags['location']
        if 'building' in tags or 'building:part' in tags:
            tags.update((k, v) for k, v in item.tags if k in building_fields)
        if not any(k in tags for k in ('highway','railway','building','building:part','leisure','natural','landuse','landcover','waterway')) and not (
                (tags.get('artwork_type') in ('sculpture', 'statue') and 'height' in tags) or
                tags.get('amenity') in ('parking','school','college','university','kindergarten','hospital') or tags.get('place') == 'square' or
                (tags.get('area') == 'yes' and 'surface' in tags)):
            continue
        ways.append([item.id, [n.ref for n in item.nodes], tags])
        for n in item.nodes:
            nodes.setdefault(n.ref, [n.lat, n.lon])
    elif item.is_area():
        # The shoreline can be untagged. Osmium assembles it and its islands
        # from the water relation. Closed standalone ways are handled above.
        if item.from_way() or item.tags.get('natural') != 'water':
            continue
        for index, outer in enumerate(item.outer_rings()):
            if not any(abs(n.lat-lat)*111320 < extent and abs(n.lon-lon)*dx < extent for n in outer):
                continue
            rings = [outer, *item.inner_rings(outer)]
            for ring in rings:
                for n in ring:
                    nodes.setdefault(n.ref, [n.lat, n.lon])
            refs, *holes = [[n.ref for n in ring] for ring in rings]
            tags = {k:v for k,v in item.tags if k in fields}
            ways.append([f'r{item.orig_id()}/{index}', refs, tags, holes])
    elif item.tags.get('type') == 'restriction':
        refs = {m.role:m.ref for m in item.members}
        vias = [m.ref for m in item.members if m.role == 'via' and m.type == 'w']
        if 'from' in refs and 'to' in refs and (vias or refs.get('via') in nodes):
            turns.append([refs['from'], vias or refs['via'], refs['to'], item.tags['restriction']])
way_ids = {way[0] for way in ways}
turns = [t for t in turns if not isinstance(t[1], list) or t[0] in way_ids]
data = dict(date=date, lat=lat, lon=lon, nodes=nodes, ways=ways, turns=turns)
print(city, date, len(nodes), len(ways), len(turns))
if pack:
    from packs import write_pack
    write_pack(city, date, lat, lon, nodes, ways, turns, radius)
else:
    Path(f'public/data/{city}.json').write_text(json.dumps(data, separators=(',',':'), ensure_ascii=False))
