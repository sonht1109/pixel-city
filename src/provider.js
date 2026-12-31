import { overpassChunkQuery } from './map.js'

export const mapServiceUrl = (
  import.meta.env?.VITE_MAP_SERVICE_URL || 'https://pixel-city-map.sonht.top'
).replace(/\/+$/, '')

// Build-time endpoint for local development and tests. Public mirrors are not defaults.
export const configuredEndpoint = (import.meta.env?.VITE_MAP_ENDPOINT || '').trim()

export const defaultMapUrl = 'https://overpass-api.de/api/interpreter'

export const hostedCountries = { VN: 'vn', TH: 'th' }

export function hostedCountry(code) {
  return hostedCountries[code] || null
}

export function validateEndpoint(input) {
  const value = (input || '').trim()
  if (!value) return { error: 'Enter an Overpass API URL.' }
  let url
  try {
    url = new URL(value)
  } catch {
    return {
      error: 'Enter a full HTTPS URL, for example https://maps.example.org/api/interpreter.',
    }
  }
  if (url.protocol !== 'https:') return { error: 'Use an HTTPS Overpass API URL.' }
  if (!url.hostname) return { error: 'Enter a full HTTPS URL.' }
  if (url.username || url.password)
    return { error: 'Remove the username and password from the URL.' }
  if (url.hash) return { error: 'Remove the fragment from the URL.' }
  return { url: url.href }
}

// A short cache fingerprint keeps custom endpoint URLs out of storage keys.
export function endpointScope(url) {
  let hash = 2166136261
  for (let i = 0; i < url.length; i++) {
    hash ^= url.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return 'custom-' + (hash >>> 0).toString(16).padStart(8, '0')
}

export async function decodeGzip(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return JSON.parse(new TextDecoder().decode(bytes))
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}

export async function fetchMapManifest(service, { signal, fetchImpl = fetch } = {}) {
  const response = await fetchImpl(`${service}/maps/v1/manifest.json`, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  })
  if ([408, 429, 502, 503, 504].includes(response.status))
    throw Error('The map service is busy. Wait a moment and retry, or pick a sample.')
  if (!response.ok) throw Error('The map service is unavailable. Please retry or choose a sample.')
  const json = await response.json()
  if (!json || typeof json.countries !== 'object' || Array.isArray(json.countries))
    throw Error('The map service returned incomplete data. Please retry.')
  return json
}

export function hostedChunkUrl(service, country, revision, zone, chunk) {
  const [zi, zj] = String(zone).split(',')
  return `${service}/maps/v1/${country}/${revision}/${zi}/${zj}/${chunk.x}/${chunk.z}.json.gz`
}

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort)
      resolve()
    }, ms)
    if (signal?.aborted) abort()
    else signal?.addEventListener('abort', abort, { once: true })
  })
}

// One busy chunk would fail the whole scene. Wait a random time before each retry,
// so that many browsers do not ask again at the same moment.
export async function fetchHostedChunk(url, { signal, fetchImpl = fetch, retryMs = 1000 } = {}) {
  let response
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await pause(retryMs * 2 ** (attempt - 1) * (1 + Math.random()), signal)
    response = await fetchImpl(url, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    })
    if (![429, 502, 503, 504].includes(response.status)) break
  }
  if (response.status === 404) return null
  if ([408, 429, 502, 503, 504].includes(response.status))
    throw Error('The map service is busy. Wait a moment and retry, or pick a sample.')
  if (!response.ok) throw Error('The map service is unavailable. Please retry or choose a sample.')
  const data = await decodeGzip(new Uint8Array(await response.arrayBuffer()))
  if (
    !data ||
    typeof data.nodes !== 'object' ||
    Array.isArray(data.nodes) ||
    !Array.isArray(data.ways) ||
    !Array.isArray(data.turns)
  )
    throw Error('The map service returned incomplete data. Please retry.')
  return {
    nodes: data.nodes,
    ways: data.ways,
    trees: Array.isArray(data.trees) ? data.trees : [],
    turns: data.turns,
  }
}

export async function fetchOverpass(
  query,
  {
    urls = configuredEndpoint ? [configuredEndpoint] : [],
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
      const response = await fetchImpl(url, {
        signal: attemptSignal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        mode: 'cors',
      })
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
  throw lastError || Error('Enter an Overpass API URL to load this place.')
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
