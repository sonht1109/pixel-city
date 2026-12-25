const env = import.meta.env || {}

import { overpassChunkQuery } from './map.js'

export const defaultEndpoints = [
  'https://maps.vk.com/osm/tools/overpass/api/interpreter',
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
  {
    urls = endpoints,
    base = globalThis.location?.href,
    signal,
    fetchImpl = fetch,
    timeoutMs,
    onTimeout,
    progress,
  } = {},
) {
  let lastError
  for (let i = 0; i < urls.length; i++) {
    signal?.throwIfAborted()
    if (i) progress?.('Trying another map provider…')
    const url = new URL(urls[i], base)
    url.searchParams.set('data', query)
    const timeout = AbortSignal.timeout(timeoutMs ?? (i < urls.length - 1 ? 9000 : 16000))
    const attemptSignal = signal ? AbortSignal.any([signal, timeout]) : timeout
    try {
      const response = await fetchImpl(url, { signal: attemptSignal })
      if ([408, 504].includes(response.status) && !response.headers?.has('Retry-After'))
        throw new DOMException('Map request timed out.', 'TimeoutError')
      if ([408, 429, 502, 503, 504].includes(response.status))
        throw Error('The map service is busy. Wait a moment and retry, or pick a sample.')
      if (!response.ok)
        throw Error('The map provider is unavailable. Please retry or choose a sample.')
      const json = await response.json()
      attemptSignal.throwIfAborted()
      if (/timed? ?out|out of memory/i.test(json.remark))
        throw new DOMException('Map query exceeded server limits.', 'TimeoutError')
      if (json.remark || !Array.isArray(json.elements))
        throw Error('The map provider returned incomplete data. Please retry.')
      return { elements: json.elements, url: urls[i] }
    } catch (error) {
      signal?.throwIfAborted()
      if (timeout.aborted || error.name === 'TimeoutError') onTimeout?.(urls[i])
      lastError = error
    }
  }
  throw lastError || Error('The map provider is unavailable. Please retry or choose a sample.')
}

// Split once along a chunk boundary. Yield complete batches so a successful
// half can be cached even when the next half fails or the user moves on.
export async function* fetchChunkBatches(region, chunks, options = {}) {
  const deadline = AbortSignal.timeout(options.budgetMs ?? 45000)
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline
  const request = (batch, extra) =>
    fetchOverpass(overpassChunkQuery(region, batch), { ...options, signal, ...extra })

  let retryUrl
  try {
    const result = await request(chunks, {
      onTimeout: (url) => {
        retryUrl ??= url
      },
    })
    yield { chunks, ...result }
    return
  } catch (error) {
    signal.throwIfAborted()
    if (!retryUrl || chunks.length < 2) throw error
  }

  const xs = chunks.map((c) => c.x),
    zs = chunks.map((c) => c.z)
  const axis = Math.max(...xs) - Math.min(...xs) >= Math.max(...zs) - Math.min(...zs) ? 'x' : 'z'
  const coords = axis === 'x' ? xs : zs
  const middle = (Math.min(...coords) + Math.max(...coords)) / 2
  const halves = [chunks.filter((c) => c[axis] <= middle), chunks.filter((c) => c[axis] > middle)]
  for (const [i, batch] of halves.entries()) {
    signal.throwIfAborted()
    options.progress?.(`Loading a smaller map area (${i + 1}/2)…`)
    const result = await request(batch, { urls: [retryUrl], timeoutMs: options.timeoutMs ?? 10000 })
    yield { chunks: batch, ...result }
  }
}
