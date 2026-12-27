"""Generate optional one-kilometre static map chunks for the browser worker."""
import gzip
import json
import math
from pathlib import Path


def write_pack(city, date, lat, lon, nodes, ways, turns, radius):
    target = Path('public/packs.local') / city
    target.mkdir(parents=True, exist_ok=True)
    dx = 111320 * math.cos(math.radians(lat))
    scale = 1000
    meta = dict(id=city, date=date, version=3, lat=lat, lon=lon, radius=radius, scale=scale)

    def cell(n):
        y, x = nodes[n][:2]
        return math.floor((x-lon)*dx/scale), math.floor((lat-y)*111320/scale)

    cells = {(x, z): dict(ways=[], points=[], turns=[])
             for x in range(-radius, radius) for z in range(-radius, radius)}
    for n, p in nodes.items():
        if len(p) > 2 and p[2] in ('tree', 'bus_stop') and cell(n) in cells:
            cells[cell(n)]['points'].append(n)

    # Keep entire ways for stable OSM node IDs and complete building footprints.
    # Cover long segments even when neither endpoint falls inside the chunk.
    for way in ways:
        refs = way[1]
        covered = set()
        a, b = cell(refs[0])
        for n in refs[1:]:
            c, d = cell(n)
            if a == c and b == d:
                covered.add((a,b))
            else:
                for x in range(max(-radius, min(a,c)), min(radius, max(a,c)+1)):
                    for z in range(max(-radius, min(b,d)), min(radius, max(b,d)+1)):
                        covered.add((x,z))
            a, b = c, d
        if refs[0] == refs[-1] and len(covered) > 1:
            count = len(refs)-1
            x = sum(nodes[n][1]-lon for n in refs[:-1])*dx/count
            z = sum(lat-nodes[n][0] for n in refs[:-1])*111320/count
            covered.add((math.floor(x/scale),math.floor(z/scale)))
        # Water can fill an entire chunk without a shoreline in that chunk.
        if way[2].get('natural') == 'water' and covered:
            xs, zs = zip(*covered)
            covered.update((x, z) for x in range(max(-radius, min(xs)), min(radius, max(xs)+1))
                           for z in range(max(-radius, min(zs)), min(radius, max(zs)+1)))
        for key in covered:
            if key in cells:
                cells[key]['ways'].append(way)

    incoming = {t[0] for t in turns if isinstance(t[1], list)}
    way_cells = {}
    for key, chunk in cells.items():
        for way, *_ in chunk['ways']:
            if way in incoming:
                way_cells.setdefault(way, []).append(key)
    for turn in turns:
        keys = way_cells.get(turn[0], []) if isinstance(turn[1], list) else [cell(turn[1])]
        for key in keys:
            if key in cells:
                cells[key]['turns'].append(turn)

    for (x,z), chunk in cells.items():
        ids = set(chunk.pop('points'))
        for way in chunk['ways']:
            ids.update(way[1])
            if len(way) > 3:
                for ring in way[3]:
                    ids.update(ring)
        chunk['nodes'] = {n:nodes[n] for n in ids}
        payload = json.dumps(chunk, separators=(',',':'), ensure_ascii=False).encode()
        (target / f'{x}_{z}.json.gz').write_bytes(gzip.compress(payload, compresslevel=4, mtime=0))
    (target / 'index.json').write_text(json.dumps(meta))
