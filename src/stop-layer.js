import { metres, size } from './map.js'

// The country manifest identifies the export format independently of
// daily map refreshes. Only the older exporter needs a separate stop layer.
const preBusFormat = 'e2d32ca765f21492b54bad177c9eb6389b3dbbd23f98263860d628ff1d29fcaa'

export function stopLayer(region, source) {
  if (region.pack && (region.pack.version ?? 1) < 3) {
    if (region.pack.id === 'hanoi') return 'vn'
    if (region.pack.id === 'bangkok') return 'th'
  }
  if (source.type === 'hosted' && source.format === preBusFormat) return source.country
}

// Keep a margin for roadside trees across tile boundaries. Native tagged
// nodes always win, including any more recent name or corrected position.
export function addStopLayer(data, region, stops) {
  const limit = size * 2 + 10
  for (const [id, lat, lon, name] of stops) {
    if (
      Math.abs((region.lat - lat) * metres - region.cz) > limit ||
      Math.abs((lon - region.lon) * region.dx - region.cx) > limit
    )
      continue
    const existing = data.nodes[id]
    if (!existing?.[2]) data.nodes[id] = [lat, lon, 'bus_stop', name]
  }
}
