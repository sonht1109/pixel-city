import { venue, openingDate, releaseHour, yiPeng } from './yi-peng.js'
import { daNang, fireworksSchedule, river, showHour } from './da-nang.js'
import { khaoSan, songkran, songkranDates, splashHour } from './songkran.js'
import { clockText, liveDay } from './day.js'
import {
  hanoi,
  lake,
  countdownHour,
  crowdHour,
  lateCrowdHour,
  hanoiMoments,
  lakeAngle,
} from './hanoi.js'

const $ = (id) => document.getElementById(id)

export function playbackControls({ close, load, changeDay: applyDay, togglePause }) {
  let selectedDate
  function pause(paused) {
    $('pause').setAttribute('aria-label', paused ? 'Play traffic' : 'Pause traffic')
    $('pause').innerHTML = paused ? '<i data-lucide="play"></i>' : '<i data-lucide="pause"></i>'
    $('status').classList.toggle('off', paused)
  }
  $('pause').onclick = togglePause
  const timeControls = $('time-controls')
  const events = $('special-events')
  for (const panel of [timeControls, events]) {
    const toggle = document.querySelector(`[aria-controls="${panel.id}"]`)
    toggle.onclick = () => {
      const other = panel === events ? timeControls : events
      if (!other.hidden) close(other)
      if (!panel.hidden) return close(panel)
      panel.hidden = false
      toggle.setAttribute('aria-expanded', 'true')
      if (panel === events && toggle.matches(':focus-visible'))
        events.querySelector('button').focus()
    }
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || panel.hidden || document.querySelector('dialog').open) return
      if (panel.contains(document.activeElement)) toggle.focus()
      close(panel)
    })
  }
  document.addEventListener('click', (event) => {
    if (
      !events.hidden &&
      !events.contains(event.target) &&
      !$('events-toggle').contains(event.target)
    )
      close(events)
  })

  // All festivals use UTC+7, even when the current pin is still in December.
  function festivalYear() {
    return new Date(Date.now() + 7 * 3600000).getUTCFullYear()
  }
  const monthDay = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  const picker = $('festival-night')
  let moments
  function syncEvents(festival) {
    const year = festivalYear()
    const start = new Date(openingDate(year))
    const end = new Date(+start + 86400000)
    const { dates, estimated } = fireworksSchedule(year)
    $('release-time').textContent =
      'Yi Peng · ' + monthDay.formatRange(start, end) + ' · ' + clockText(releaseHour)
    $('diff-time').textContent =
      (estimated ? 'Estimated' : 'DIFF') +
      ' · ' +
      monthDay.formatRange(new Date(dates[0]), new Date(dates.at(-1))) +
      ' · ' +
      clockText(showHour)
    const days = songkranDates(year)
    $('songkran-time').textContent =
      'Bangkok · ' +
      monthDay.formatRange(new Date(days[0]), new Date(days[2])) +
      ' · ' +
      clockText(splashHour)
    $('night-picker').hidden = !festival
    moments = null
    if (!festival) return
    if (festival.kind === 'hanoi') {
      $('festival-label').textContent = 'Festival time'
      moments = hanoiMoments(festival.year)
      if (picker.options[0]?.value !== '') {
        const prompt = new Option('Jump to…', '')
        prompt.disabled = true
        picker.replaceChildren(prompt, ...moments.map(({ label }, i) => new Option(label, i)))
      }
      picker.selectedIndex = 0
      return
    }
    const daytime = festival.kind === 'songkran'
    $('festival-label').textContent = daytime ? 'Festival day' : 'Festival night'
    const options = {
      songkran: days,
      diff: dates,
      'yi-peng': [start, end].map((d) => d.toISOString().slice(0, 10)),
    }[festival.kind]
    if (picker.options[0]?.value !== options[0]) {
      picker.replaceChildren(
        ...options.map((date, i) => {
          const name = daytime
            ? 'Day ' + (i + 1)
            : i === 0
              ? 'Opening'
              : i === options.length - 1
                ? 'Final'
                : 'Night ' + (i + 1)
          return new Option(name + ' · ' + monthDay.format(new Date(date)), date)
        }),
      )
    }
    picker.value = festival.date
  }
  // Frame the boarding lanes for attendance jumps and the lake for the midnight show.
  function lakeCamera(hour) {
    const portrait = innerWidth < innerHeight
    if (hour === crowdHour || hour === lateCrowdHour)
      return portrait
        ? { zoom: 1.75, pitch: 0.6, rotation: lakeAngle, x: -30, z: -4 }
        : {
            zoom: Math.min(4, (2.4 * innerWidth) / innerHeight),
            pitch: 0.6,
            rotation: 1.18,
            x: -8,
            z: -16,
          }
    if (hour === countdownHour || hour === 0)
      return { zoom: portrait ? 0.82 : 1.24, pitch: 0.7, rotation: lakeAngle, x: -73, z: -10 }
    return {
      zoom: portrait ? 1 : 1.85,
      pitch: 1.14,
      rotation: portrait ? 0.05 : lakeAngle,
      x: 12,
      z: 15,
    }
  }
  picker.onchange = () => {
    if (!moments) return changeDay({ date: picker.value, type: 'auto' })
    const { date, hour } = moments[picker.value]
    if (picker.matches(':focus-visible')) $('time-toggle').focus()
    close(timeControls)
    changeDay({ date, hour, type: 'auto' }, lakeCamera(hour))
  }

  // Use whole minutes in the range control, fractional hours in the simulation.
  const slider = $('hour')
  let pendingHour, timer, currentDay, currentRegion
  function cancelHour() {
    clearTimeout(timer)
    pendingHour = undefined
    $('activity').removeAttribute('aria-busy')
  }
  function changeDay(change, camera) {
    // A running countdown can cross midnight after the original date was picked.
    if (pendingHour != null)
      change = { date: currentDay.date && selectedDate, hour: pendingHour, ...change }
    cancelHour()
    applyDay(change, camera)
  }
  function commitHour() {
    if (pendingHour != null) changeDay({})
  }
  function showClock(clock) {
    slider.setAttribute('aria-valuetext', clock)
    slider.style.setProperty('--fill', (slider.value / slider.max) * 100 + '%')
    $('clock').textContent = clock
  }
  slider.oninput = () => {
    clearTimeout(timer)
    pendingHour = slider.valueAsNumber / 60
    $('activity').setAttribute('aria-busy', 'true')
    const weekday =
      currentDay.date && currentDay.type === 'auto'
        ? new Date(selectedDate).toUTCString().slice(0, 3) + ' '
        : ''
    showClock(weekday + clockText(pendingHour))
    timer = setTimeout(commitHour, 200)
  }
  $('date').onchange = () => {
    const input = $('date')
    if (input.validity.valid) changeDay({ date: input.value, type: 'auto' })
  }
  $('date').onblur = () => {
    $('date').value = selectedDate
  }
  function visit(place, preview, camera) {
    if (events.querySelector(':focus-visible')) $('events-toggle').focus()
    close(events)
    load({ ...place, day: { type: 'auto', ...preview } }, camera, true)
  }
  $('hanoi').onclick = () =>
    visit(lake, { date: festivalYear() + '-12-31', hour: countdownHour }, lakeCamera(countdownHour))
  $('yi-peng').onclick = () =>
    visit(
      venue,
      { date: openingDate(festivalYear()), hour: releaseHour },
      { zoom: innerWidth < innerHeight ? 1.7 : 2, pitch: 0.48, rotation: -0.28, z: -51, x: 9 },
    )
  $('diff').onclick = () =>
    visit(
      river,
      { date: fireworksSchedule(festivalYear()).dates[0], hour: showHour },
      {
        x: 186,
        z: 0,
        zoom: innerWidth < innerHeight ? 0.72 : 0.8,
        pitch: 0.5,
        rotation: innerWidth < innerHeight ? -1.53 : -1.04,
      },
    )
  $('songkran').onclick = () =>
    visit(
      khaoSan,
      { date: songkranDates(festivalYear())[0], hour: splashHour },
      { zoom: innerWidth < innerHeight ? 6.5 : 8, pitch: 0.85, rotation: 1.18, x: 72, z: 35.5 },
    )
  $('dragon-show').onclick = () =>
    visit(
      { lat: 16.0611, lon: 108.227, name: 'Dragon Bridge, Đà Nẵng', dragon: true },
      { type: 'weekend', hour: 21 },
    )
  $('now').onclick = () => changeDay({ ...liveDay, date: undefined })
  for (const button of document.querySelectorAll('[data-day]'))
    button.onclick = () => changeDay({ type: button.dataset.day })

  function displayTime(now) {
    selectedDate = now.date
    const date = $('date')
    const year = now.date.slice(0, 4)
    date.min = year + '-01-01'
    date.max = year + '-12-31'
    date.value = now.date
    slider.value = Math.floor(now.hour * 60 + 1e-6)
    showClock(now.clock)
  }

  const banner = $('countdown')
  let lastSecond
  function countdown(phase) {
    if (lastSecond === phase?.seconds) return
    lastSecond = phase?.seconds
    banner.hidden = !phase?.countdown && !phase?.greeting
    if (!banner.hidden) {
      banner.classList.toggle('greeting', phase.greeting)
      banner.querySelector('span').textContent = phase.greeting
        ? 'Happy New Year!'
        : 'Hanoi · ' + phase.year
      banner.querySelector('strong').textContent = phase.countdown ?? phase.year
    }
    if (lastSecond == null || pendingHour != null) return
    // The preview runs into January even though its starting point stays in December.
    const instant = new Date(Date.UTC(phase.year, 0, 1) + lastSecond * 1000)
    const date = instant.toISOString().slice(0, 10)
    const hour = instant.getUTCHours() + instant.getUTCMinutes() / 60
    const clock = instant.toUTCString().slice(0, 3) + ' ' + clockText(hour)
    if (selectedDate !== date || $('clock').textContent !== clock)
      displayTime({ date, hour, clock })
  }

  function update(day, now, region) {
    if (day !== currentDay || region !== currentRegion) cancelHour()
    currentDay = day
    currentRegion = region
    if (pendingHour == null) displayTime(now)
    lastSecond = null
    const festival =
      hanoi(region, now, day.hour === 'auto') ??
      daNang(region, now) ??
      yiPeng(region, now) ??
      songkran(region, now)
    $('marker').classList.toggle(
      'on-stage',
      festival?.kind === 'hanoi' && Math.hypot(festival.x - region.x, festival.z - region.z) < 25,
    )
    syncEvents(festival)
    $('now').setAttribute('aria-pressed', !now.picked && day.hour === 'auto' && day.type === 'auto')
    for (const button of document.querySelectorAll('[data-day]'))
      button.setAttribute('aria-pressed', (button.dataset.day === 'weekend') === now.weekend)

    return festival
  }
  return { pause, update, countdown, commitHour }
}
