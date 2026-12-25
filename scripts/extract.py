"""python3 scripts/extract.py hanoi vietnam.osm.pbf (requires osmium 4.4)"""
import json
import math
import sys
from pathlib import Path

import osmium as osm

city, source = sys.argv[1:]
lat, lon = {'hanoi': (21.0409775, 105.7901997), 'bangkok': (13.7246073, 100.5386843)}[city]
dx = 111320 * math.cos(math.radians(lat))
fields = set('highway name name:en lanes lanes:forward lanes:backward turn:lanes turn:lanes:forward turn:lanes:backward maxspeed maxspeed:forward maxspeed:backward width oneway junction motor_vehicle vehicle access motorcar motorcycle bridge layer tunnel building building:levels height natural leisure landuse waterway amenity surface area'.split())
nodes, ways, turns = {}, [], []
reader = osm.FileProcessor(source).with_locations().with_filter(osm.filter.KeyFilter('highway','building','leisure','natural','landuse','waterway','restriction','amenity'))
date = reader.header.get('osmosis_replication_timestamp')
for item in reader:
    if item.is_node():
        if abs(item.lat-lat) < .009 and abs(item.lon-lon) < .009 and (
                item.tags.get('highway') in ('traffic_signals','crossing','stop','give_way') or item.tags.get('natural') == 'tree'):
            nodes[item.id] = [item.lat, item.lon, item.tags.get('highway','tree')]
    elif item.is_way():
        if len(item.nodes) < 2:
            continue
        first = item.nodes[0]
        if abs(first.lat-lat) > .06 or abs(first.lon-lon) > .06:
            continue
        if not any(abs(n.lat-lat)*111320 < 920 and abs(n.lon-lon)*dx < 920 for n in item.nodes):
            continue
        tags = {k:v for k,v in item.tags if k in fields}
        if not any(k in tags for k in ('highway','building','leisure','natural','landuse','waterway')) and tags.get('amenity') != 'parking':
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
Path(f'public/data/{city}.json').write_text(json.dumps(data, separators=(',',':'), ensure_ascii=False))
