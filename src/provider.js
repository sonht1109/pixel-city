const env = import.meta.env || {}

export const defaultEndpoints = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
]

export const endpoints = env.VITE_MAP_ENDPOINT
  ? env.VITE_MAP_ENDPOINT.split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  : env.DEV || env.MODE === 'demo'
    ? defaultEndpoints
    : []

export const endpoint = endpoints[0] || ''
export const cacheScope = env.VITE_MAP_ENDPOINT ? endpoint : 'osm'

export async function fetchOverpass(
  query,
  { urls = endpoints, base = globalThis.location?.href, signal, fetchImpl = fetch, timeoutMs } = {},
) {
  let lastError
  for (let i = 0; i < urls.length; i++) {
    if (signal?.aborted) throw signal.reason
    const url = new URL(urls[i], base)
    url.searchParams.set('data', query)
    // Use a shorter timeout while fallback mirrors remain.
    const limit = timeoutMs ?? (i < urls.length - 1 ? 15000 : 32000)
    const attemptSignal = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(limit)])
      : AbortSignal.timeout(limit)
    try {
      const response = await fetchImpl(url, { signal: attemptSignal })
      if ([429, 502, 503, 504].includes(response.status))
        throw Error('The map service is busy. Wait a moment and retry, or pick a sample.')
      if (!response.ok)
        throw Error('The map provider is unavailable. Please retry or choose a sample.')
      const json = await response.json()
      if (json.remark || !Array.isArray(json.elements))
        throw Error('The map provider returned incomplete data. Please retry.')
      return { elements: json.elements, url: urls[i] }
    } catch (error) {
      if (signal?.aborted) throw error
      lastError = error
    }
  }
  throw lastError || Error('The map provider is unavailable. Please retry or choose a sample.')
}
