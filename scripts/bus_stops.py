"""Build a compact stop layer for map releases that omit platform nodes."""
import gzip
import json
import sys
from pathlib import Path

import osmium as osm


def is_bus_stop(tags):
    return tags.get('highway') == 'bus_stop' or (
        tags.get('public_transport') == 'platform' and tags.get('bus') == 'yes')


if __name__ == '__main__':
    country, source = sys.argv[1:]
    if country not in ('vn', 'th'):
        raise SystemExit('Usage: bus_stops.py vn|th SOURCE.osm.pbf')
    reader = osm.FileProcessor(source, osm.osm.NODE).with_filter(
        osm.filter.KeyFilter('highway', 'public_transport'))
    stops = [[n.id, n.lat, n.lon, n.tags.get('name', '')] for n in reader if is_bus_stop(n.tags)]
    payload = json.dumps(stops, separators=(',', ':'), ensure_ascii=False).encode()
    Path(f'public/data/bus-stops-{country}.json.gz').write_bytes(
        gzip.compress(payload, compresslevel=9, mtime=0))
    print(country, reader.header.get('osmosis_replication_timestamp'), len(stops))
