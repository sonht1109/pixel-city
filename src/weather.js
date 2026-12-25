// Open-Meteo's WMO codes, grouped by the effects the city can render.
// https://open-meteo.com/en/docs#weathervariables
const codes = {
  clear: [0, 1],
  partlyCloudy: [2],
  cloudy: [3],
  fog: [45, 48],
  lightRain: [51, 53, 55, 56, 57, 61, 66, 80],
  rain: [63, 81],
  heavyRain: [65, 67, 82],
  snow: [71, 73, 75, 77, 85, 86],
  storm: [95, 96, 97, 99],
}

export function conditions(current) {
  const weather = Object.keys(codes).find((key) => codes[key].includes(current?.weather_code))
  const time = current?.is_day === 1 ? 'day' : current?.is_day === 0 ? 'night' : null
  if (!weather || !time) throw Error('Incomplete weather report')
  const report = { weather, time }
  if (Number.isFinite(current.temperature_2m)) report.temperature = current.temperature_2m
  return report
}

// Each subscription belongs to one displayed pin. Keep its last good report
// through a failed refresh, but never carry conditions over to a different city.
export function watchWeather({ lat, lon }, report) {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', lat.toFixed(3))
  url.searchParams.set('longitude', lon.toFixed(3))
  url.searchParams.set('current', 'weather_code,is_day,temperature_2m')
  url.searchParams.set('temperature_unit', 'celsius')
  const controller = new AbortController()
  let timer, last
  async function refresh() {
    let failed = false
    try {
      // The first scene can occupy the main thread while the response arrives.
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])
      const response = await fetch(url, { signal, referrerPolicy: 'no-referrer' })
      if (!response.ok) throw Error('Weather unavailable')
      last = conditions((await response.json()).current)
    } catch {
      failed = true
    }
    if (controller.signal.aborted) return
    timer = setTimeout(refresh, (failed ? 5 : 15) * 60_000)
    report(last, failed)
  }
  refresh()
  return () => {
    controller.abort()
    clearTimeout(timer)
  }
}
