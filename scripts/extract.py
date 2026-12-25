"""python3 scripts/extract.py hanoi vietnam.osm.pbf (requires osmium 4.4)"""
import json
import math
import sys
from pathlib import Path

import osmium as osm

city, source, *options = sys.argv[1:]
if options and options != ['--pack']:
    raise SystemExit('Usage: extract.py CITY SOURCE [--pack]')
pack = bool(options)
radius = 12
extent = radius * 1000 + 200 if pack else 920
lat, lon = {'hanoi': (21.0409775, 105.7901997), 'bangkok': (13.7246073, 100.5386843)}[city]
dx = 111320 * math.cos(math.radians(lat))
node_bounds = (extent / 111320, extent / dx) if pack else (.009, .009)
first_bounds = ((extent + 5500) / 111320, (extent + 5500) / dx) if pack else (.06, .06)
fields = set('highway name name:en lanes lanes:forward lanes:backward turn:lanes turn:lanes:forward turn:lanes:backward maxspeed maxspeed:forward maxspeed:backward width oneway junction motor_vehicle vehicle access motorcar motorcycle bridge layer tunnel building building:part building:levels building:min_level building:colour building:material height min_height roof:shape roof:height roof:levels roof:colour roof:material roof:orientation natural leisure landuse waterway amenity surface area'.split())
nodes, ways, turns = {}, [], []
reader = osm.FileProcessor(source).with_locations().with_filter(osm.filter.KeyFilter('highway','building','building:part','leisure','natural','landuse','waterway','restriction','amenity'))
date = reader.header.get('osmosis_replication_timestamp')
for item in reader:
    if item.is_node():
        if abs(item.lat-lat) < node_bounds[0] and abs(item.lon-lon) < node_bounds[1] and (
                item.tags.get('highway') in ('traffic_signals','crossing','stop','give_way') or item.tags.get('natural') == 'tree'):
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
        if not any(k in tags for k in ('highway','building','building:part','leisure','natural','landuse','waterway')) and tags.get('amenity') != 'parking':
            continue
        ways.append([item.id, [n.ref for n in item.nodes], tags])
        for n in item.nodes:
            nodes.setdefault(n.ref, [n.lat, n.lon])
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
