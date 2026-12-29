// OSM coordinates are integer tenths of a microdegree. Store differences
// between consecutive nodes and between the node IDs along each way.
// Only the build and worker use this representation. Keep the source JSON
// and tile cache in their original formats.
const scale = 1e7

export function packSample({ nodes, ways, ...rest }) {
  let id = 0,
    lat = 0,
    lon = 0
  const deltas = Object.entries(nodes).map(([key, [x, y, ...tags]]) => {
    const a = Math.round(x * scale),
      b = Math.round(y * scale)
    if (a / scale !== x || b / scale !== y || !Number.isSafeInteger(+key))
      throw Error('Sample node cannot be encoded losslessly: ' + key)
    const row = [+key - id, a - lat, b - lon, ...tags]
    id = +key
    lat = a
    lon = b
    return row
  })
  return {
    ...rest,
    nodes: deltas,
    ways: ways.map(([way, refs, ...fields]) => [
      way,
      refs.map((ref, i) => (i ? ref - refs[i - 1] : ref)),
      ...fields,
    ]),
  }
}

export function unpackSample(data) {
  const nodes = {}
  let id = 0,
    lat = 0,
    lon = 0
  for (const [delta, x, y, ...tags] of data.nodes) {
    id += delta
    lat += x
    lon += y
    nodes[id] = [lat / scale, lon / scale, ...tags]
  }
  for (const [, refs] of data.ways) for (let i = 1; i < refs.length; i++) refs[i] += refs[i - 1]
  return { ...data, nodes }
}
