export const endpoint =
  import.meta.env.VITE_MAP_ENDPOINT ||
  (import.meta.env.DEV || import.meta.env.MODE === 'demo'
    ? 'https://overpass-api.de/api/interpreter'
    : '')
