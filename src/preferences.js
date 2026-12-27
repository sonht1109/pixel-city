// A blocked storage API should leave the controls usable for this visit.
export function preference(key, storage) {
  try {
    return (storage ?? globalThis.localStorage).getItem('pixel-city-' + key)
  } catch {}
}

export function remember(key, value, storage) {
  try {
    const target = storage ?? globalThis.localStorage
    target.setItem('pixel-city-' + key, String(value))
  } catch {}
}

export function checkedPreference(key, fallback, storage) {
  const value = preference(key, storage)
  return value === 'true' ? true : value === 'false' ? false : fallback
}
