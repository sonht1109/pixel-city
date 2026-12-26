import { supported } from './locations.js'

const endpoint = import.meta.env?.VITE_PHOTON_URL || 'https://photon.komoot.io/api/'

// A broken map link or out-of-range coordinate pair should stay in the browser.
export function isPlaceQuery(value) {
  const text = value.trim()
  return (
    /\p{L}/u.test(text) &&
    !/^[a-z][\w+.-]*:|\/\/|\b[\w.-]+\.[a-z]{2,}[/?#]|www\.|@/i.test(text) &&
    !/^[\d\s.,;()+−°'"′″-]+[NSEW][\d\s.,;()+−°'"′″NSEW-]*$/i.test(text)
  )
}

export async function searchPlaces(query, signal) {
  const url = new URL(endpoint)
  url.searchParams.set('q', query)
  url.searchParams.set('limit', '5')
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (!response.ok) throw Error('Place search unavailable')
  const { features } = await response.json()
  if (!Array.isArray(features)) throw Error('Invalid place search response')
  const results = []
  for (const feature of features) {
    const point = feature?.geometry
    if (point?.type !== 'Point' || !Array.isArray(point.coordinates)) continue
    const [lon, lat] = point.coordinates
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !supported({ lat, lon })) continue
    const p = feature.properties
    if (!p) continue
    const street = [p.housenumber, p.street].filter(Boolean).join(' ')
    const parts = [p.name, street, p.district, p.city, p.state, p.country]
    const labels = [...new Set(parts.filter((s) => typeof s === 'string' && s.trim()))]
    if (!labels.length) continue
    const [name, ...rest] = labels
    results.push({ lat, lon, name, detail: rest.join(', ') })
  }
  return results
}
