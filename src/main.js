import '@fontsource/vt323/400.css'
import './style.css'
import {
  createIcons,
  MapPin,
  Search,
  Settings,
  Share2,
  Pause,
  Play,
  Plus,
  Minus,
  LocateFixed,
  Orbit,
  RotateCcw,
  RotateCw,
  Trash2,
  Truck,
  BusFront,
  SignpostBig,
  CarTaxiFront,
  Flag,
  Flame,
  Copy,
  ArrowRight,
  Clock,
  PartyPopper,
  Pencil,
  Check,
  X,
} from 'lucide'
import { baseGround } from './ground.js'
import { area, parsePin, samples, size } from './map.js'
import { isPlaceQuery, searchPlaces } from './geocoding.js'
import {
  clearSearches,
  displayLocation,
  findSearch,
  formatPlaceName,
  loadLastPin,
  loadSearches,
  locate,
  parseLocation,
  parseLocationName,
  playbackAt,
  removeSearch,
  renameSearch,
  saveLastPin,
  savePlayback,
  saveSearch,
  supported,
} from './locations.js'
import { checkedPreference, preference, remember } from './preferences.js'
import {
  frameLimiter,
  loadPerformance,
  pedestrianScale,
  presetName,
  presets,
  trafficScale,
} from './performance.js'
import { pinHeight } from './geometry.js'
import { Traffic, graph } from './traffic.js'
import { waitAt } from './buses.js'
import { taxiToFollow } from './taxis.js'
import { Metro } from './metro.js'
import { Walkers } from './walkers.js'
import { looks, pickLook } from './atmosphere.js'
import { watchWeather } from './weather.js'
import { venue, openingDate, releaseHour, yiPeng } from './yi-peng.js'
import { daNang, fireworksSchedule, river, showHour } from './da-nang.js'
import { clockText, liveDay, pickDay, resolveDay, timeZone } from './day.js'
import { View } from './view.js'
import { Bubbles } from './bubbles.js'
import { Horns } from './horns.js'
import { barrierPosition, signalPosition } from './models.js'
import {
  configuredEndpoint,
  defaultMapUrl,
  hostedCountry,
  mapServiceUrl,
  validateEndpoint,
} from './provider.js'

const $ = (id) => document.getElementById(id)
const icons = () =>
  createIcons({
    icons: {
      MapPin,
      Search,
      Settings,
      Share2,
      Pause,
      Play,
      Plus,
      Minus,
      LocateFixed,
      Orbit,
      RotateCcw,
      RotateCw,
      Trash2,
      Truck,
      BusFront,
      SignpostBig,
      CarTaxiFront,
      Flag,
      Flame,
      Copy,
      ArrowRight,
      Clock,
      PartyPopper,
      Pencil,
      Check,
      X,
    },
  })
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
let view,
  region,
  pin,
  simulation,
  walkers,
  metro,
  look,
  day = liveDay,
  now,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  paused = false,
  request = 0,
  tiles,
  timer,
  started,
  firstStreet,
  warning,
  activeCountry = '',
  activeCountryCode = '',
  recent = loadSearches(),
  editingId = null
const buildEndpoint = (() => {
  if (!configuredEndpoint) return ''
  const result = validateEndpoint(configuredEndpoint)
  return result.url || ''
})()
let activeEndpoint = buildEndpoint || defaultMapUrl
let endpointRequest = null
let hintToken = 0
const stats = (window.pixelCityStats = {})
const noRoutes = 'No drivable through-routes here. Showing mapped scenery.'
const sparseMap = 'Few buildings are mapped here. Showing available detail.'
const bubbles = new Bubbles($('bubbles'))
const horns = new Horns()
let settings = loadPerformance()
function notice(message, retry = false, timeout = 0) {
  clearTimeout(timer)
  $('notice').hidden = !message
  $('notice').querySelector('span').textContent = message
  $('retry').hidden = !retry
  if (timeout) timer = setTimeout(() => notice(''), timeout)
}
let pending, retry
$('dismiss').onclick = () => notice('')
$('retry').onclick = () => load(...retry)
function cancel() {
  request++
  worker.postMessage({ type: 'cancel' })
  pending = null
  $('cancel').hidden = true
  $('dismiss').hidden = false
  $('share').disabled = !pin
  stats.ready = !!simulation
  notice('')
}
$('cancel').onclick = cancel

function currentLabel(target, next, country) {
  if (next.name) return next.name
  const saved = findSearch(recent, next)
  if (saved?.name) return saved.name
  if (target.sample || target.pack) return displayLocation(target)
  return country || displayLocation(target)
}

function renderRecent() {
  const wrap = $('recent-wrap')
  const list = $('recent-list')
  wrap.hidden = !recent.length
  list.innerHTML = ''
  for (const item of recent) {
    const li = document.createElement('li')
    li.className = 'recent-item'
    if (editingId === item.id) {
      const form = document.createElement('form')
      form.className = 'recent-edit'
      const input = document.createElement('input')
      input.type = 'text'
      input.maxLength = 60
      input.value = item.name
      input.setAttribute('aria-label', 'Rename saved location')
      const saveBtn = document.createElement('button')
      saveBtn.type = 'submit'
      saveBtn.className = 'yellow'
      saveBtn.title = 'Save name'
      saveBtn.setAttribute('aria-label', 'Save name')
      saveBtn.innerHTML = '<i data-lucide="check"></i>'
      const cancelBtn = document.createElement('button')
      cancelBtn.type = 'button'
      cancelBtn.title = 'Cancel'
      cancelBtn.setAttribute('aria-label', 'Cancel rename')
      cancelBtn.innerHTML = '<i data-lucide="x"></i>'
      const commit = () => {
        editingId = null
        recent = renameSearch(recent, item.id, input.value)
        if (pin && findSearch(recent, pin)?.id === item.id) {
          const updated = findSearch(recent, pin)
          if (updated) $('place-name').textContent = updated.name
        }
        renderRecent()
      }
      form.onsubmit = (e) => {
        e.preventDefault()
        e.stopPropagation()
        commit()
      }
      cancelBtn.onclick = (e) => {
        e.stopPropagation()
        editingId = null
        renderRecent()
      }
      input.onkeydown = (e) => {
        if (e.code === 'Escape') {
          e.stopPropagation()
          editingId = null
          renderRecent()
        }
      }
      input.onclick = (e) => e.stopPropagation()
      form.append(input, saveBtn, cancelBtn)
      li.append(form)
      list.append(li)
      queueMicrotask(() => {
        input.focus()
        input.select()
      })
      continue
    }

    const pickBtn = document.createElement('button')
    pickBtn.type = 'button'
    pickBtn.className = 'recent-pick'
    const icon = document.createElement('i')
    icon.setAttribute('data-lucide', 'clock')
    const text = document.createElement('span')
    const strong = document.createElement('strong')
    strong.textContent = item.name
    const small = document.createElement('small')
    small.textContent = item.lat.toFixed(5) + ', ' + item.lon.toFixed(5)
    text.append(strong, small)
    pickBtn.append(icon, text)
    pickBtn.onclick = () =>
      load({ lat: item.lat, lon: item.lon, name: item.name, custom: item.custom }, undefined, true)

    const actions = document.createElement('div')
    actions.className = 'recent-actions'
    const editBtn = document.createElement('button')
    editBtn.type = 'button'
    editBtn.title = 'Rename'
    editBtn.setAttribute('aria-label', 'Rename ' + item.name)
    editBtn.innerHTML = '<i data-lucide="pencil"></i>'
    editBtn.onclick = (e) => {
      e.stopPropagation()
      editingId = item.id
      renderRecent()
    }
    const delBtn = document.createElement('button')
    delBtn.type = 'button'
    delBtn.title = 'Remove'
    delBtn.setAttribute('aria-label', 'Remove ' + item.name)
    delBtn.innerHTML = '<i data-lucide="x"></i>'
    delBtn.onclick = (e) => {
      e.stopPropagation()
      recent = removeSearch(recent, item.id)
      renderRecent()
    }
    actions.append(editBtn, delBtn)
    li.append(pickBtn, actions)
    list.append(li)
  }
  icons()
}

$('clear-recent').onclick = (e) => {
  e.stopPropagation()
  editingId = null
  recent = clearSearches()
  renderRecent()
}

function sourceFor(pending) {
  if (buildEndpoint && activeEndpoint === buildEndpoint)
    return { type: 'custom', url: activeEndpoint }
  const hosted = hostedCountry(pending.countryCode)
  if (hosted) return { type: 'hosted', service: mapServiceUrl, country: hosted }
  if (activeEndpoint) return { type: 'custom', url: activeEndpoint }
  return null
}

function requireEndpoint(next, camera, push) {
  endpointRequest = { next, camera, push }
  retry = [next, camera, push]
  pending = null
  $('cancel').hidden = true
  $('dismiss').hidden = false
  $('share').disabled = !pin
  stats.ready = !!simulation
  $('locations').hidden = false
  document.querySelector('[aria-controls="locations"]').setAttribute('aria-expanded', 'true')
  $('endpoint-section').hidden = false
  $('endpoint-error').hidden = true
  $('pin').value = next.lat + ', ' + next.lon
  notice('Enter an Overpass API URL to load this place.', true)
  updateHint()
  $('endpoint').focus()
}

async function load(next, camera, push = false) {
  const id = ++request
  worker.postMessage({ type: 'cancel' })
  document.querySelectorAll('.menu').forEach(close)
  const target = locate(next)
  const local = target.sample ?? target.pack
  pending = {
    next,
    camera,
    push,
    target,
    country: '',
    countryCode: '',
    left: next.left ?? local?.left ?? false,
    source: null,
  }
  retry = [next, camera, push]
  started = performance.now()
  stats.ready = false
  $('cancel').hidden = !simulation
  $('dismiss').hidden = !!simulation
  $('share').disabled = true
  if (!region && local) {
    view.reset(target, camera)
    $('place-name').textContent = currentLabel(target, next, '')
    $('coords').textContent = next.lat.toFixed(5) + ', ' + next.lon.toFixed(5)
    $('pin').value = next.lat + ', ' + next.lon
  }
  notice(local ? 'Loading streets…' : 'Looking up the neighborhood…')
  if (local?.regionCodes) {
    target.regionCodes = local.regionCodes
  } else {
    try {
      const { driveSide, feature, featuresContaining } = await import('@rapideditor/country-coder')
      if (id !== request) return
      const point = [next.lon, next.lat]
      if (next.left == null && local?.left == null) pending.left = driveSide(point) === 'left'
      const found = feature(point)
      pending.country = found?.properties?.nameEn || ''
      pending.countryCode = found?.properties?.id || ''
      target.regionCodes = featuresContaining(point).map((f) => f.properties.id)
    } catch {
      if (id !== request) return
      if (next.left == null) pending.warning = 'Driving side unavailable. Check it in map settings.'
    }
  }
  if (id !== request || !pending) return
  const localZone = await timeZone(next, target.regionCodes)
  if (id !== request || !pending) return
  pending.zone = localZone
  if (!local) {
    const source = sourceFor(pending)
    if (!source) {
      requireEndpoint(next, camera, push)
      return
    }
    pending.source = source
    notice(
      source.type === 'hosted'
        ? 'Loading streets from OpenStreetMap · Pixel City…'
        : 'Loading streets from the Overpass API server…',
    )
  }
  worker.postMessage({ region: target, id, source: pending.source })
}

// Keep the current map interactive until the replacement data arrives.
function showLocation() {
  const { next, camera, push, target, left, country, countryCode, source } = pending
  if (push) history.pushState({}, '', `?lat=${next.lat}&lon=${next.lon}`)
  pin = next
  region = target
  zone = pending.zone
  // A new place starts at its own local time.
  if (push) day = next.day ?? liveDay
  if (next.day) pause(false)
  activeCountry = country
  activeCountryCode =
    countryCode || (target.sample || target.pack ? target.regionCodes?.[0] || '' : '')
  tiles = new Map()
  simulation = walkers = metro = null
  $('bus-stops').replaceChildren()
  $('stop-toggle').hidden = true
  $('bus').hidden = $('pickup').hidden = $('race').hidden = $('taxi').hidden = true
  $('dragon').hidden = true
  bubbles.clear()
  warning = pending.warning || ''
  pending = null
  firstStreet = false
  Object.assign(stats, {
    streetMs: null,
    trafficMs: null,
    builds: null,
    source: target.sample ? 'sample' : target.pack ? 'pack' : 'remote',
    mapSource: source?.type || (target.sample ? 'sample' : target.pack ? 'pack' : 'custom'),
  })
  const label = currentLabel(region, pin, activeCountry)
  if (!region.sample || (pin.name && !pin.id)) {
    recent = saveSearch(recent, {
      lat: pin.lat,
      lon: pin.lon,
      name: label,
      custom: Boolean(pin.custom),
    })
    renderRecent()
  }
  $('place-name').textContent = findSearch(recent, pin)?.name || label
  $('coords').textContent = pin.lat.toFixed(5) + ', ' + pin.lon.toFixed(5)
  if ($('locations').hidden) $('pin').value = pin.lat + ', ' + pin.lon
  $('left').checked =
    next.left ?? (activeCountryCode ? checkedPreference('left-' + activeCountryCode, left) : left)
  $('share').disabled = false
  $('cancel').hidden = true
  $('dismiss').hidden = false
  $('marker').hidden = true
  $('marker').style.visibility = ''
  view.reset(region, camera)
  syncDay()
  syncWeather()
}

function advance(dt) {
  simulation.step(dt, now.traffic)
  walkers?.step(dt)
}

function startTraffic() {
  const data = [...tiles.values()]
  const roads = data.flatMap((t) => t.roads)
  view.setDragon(roads)
  const ground = baseGround(data, size)
  view.base.material.color.setHex(ground)
  // Trains are decoration. Without them, the level crossings stay open.
  try {
    metro = $('trains').checked
      ? new Metro({
          roads,
          stations: data.flatMap((t) => t.stations),
          cx: region.cx,
          cz: region.cz,
          left: $('left').checked,
        })
      : null
  } catch (error) {
    metro = null
    console.warn('Trains are unavailable here.', error)
  }
  const edges = graph(
    roads,
    data.flatMap((t) => t.turns),
    metro?.crossings,
  )
  const buildings = data.flatMap((t) => t.detail.buildings)
  simulation = new Traffic(
    edges,
    region.cx,
    region.cz,
    $('left').checked,
    undefined,
    region.regionCodes,
    {
      buildings,
      bins: data.flatMap((t) => t.detail.bins),
      busStops: data.flatMap((t) => t.busStops),
      hour: now.hour,
    },
  )
  stats.busStops = simulation.busStops.length
  simulation.density = trafficScale[settings.traffic]
  setupBusStops()
  view.signals = edges.filter((e) => e.signal).map((e) => signalPosition(e, simulation.side))
  // One barrier before a group of tracks is enough.
  view.barriers = edges
    .filter((e) => e.rail && !(e.length < 15 && metro.crossings.has(e.a.id)))
    .map((e) => barrierPosition(e, simulation.side))
  // Walkers are decoration. Traffic must still run if they cannot be built.
  try {
    walkers = new Walkers({
      roads,
      edges,
      sim: simulation,
      metro,
      regionCodes: region.regionCodes,
      buildings,
      cx: region.cx,
      cz: region.cz,
      plan: now,
      density: pedestrianScale[settings.pedestrians],
      pets: settings.pets,
    })
  } catch (error) {
    walkers = null
    console.warn('Walkers are unavailable here.', error)
  }
  settle()
  Object.assign(stats, {
    ground,
    buildings: buildings.length,
    bins: simulation.bins.length,
    segments: roads.length,
    routes: simulation.paths.length,
  })
  if (view.festival) return
  if (!simulation.paths.length) warning = noRoutes
  else if (buildings.length < 8) warning = sparseMap
}

// Start with the usual traffic of the hour, and give queues some time to form.
function settle() {
  simulation.fill(now.traffic)
  for (let i = 0; i < 240; i++) advance(0.125)
  if (view.dragon) view.dragon.day = null
  if (view.festival) view.festival.start = null
  if (now.hour === 0) simulation.midnight(true)
  syncActivities()
  view.traffic(simulation, walkers, metro)
  syncFestival()
  view.dirty = true
  Object.assign(stats, {
    vehicles: simulation.cars.length,
    walkers: walkers?.people.length ?? 0,
    trainLines: metro?.lines.length ?? 0,
  })
}

worker.onmessage = ({ data }) => {
  if (data.id && data.id !== request) return
  const { key: tileId } = data
  if (data.street) {
    if (pending) showLocation()
    view.add('street' + tileId, data.street)
    if (!firstStreet) {
      firstStreet = true
      notice('')
      view.draw()
      stats.streetMs = performance.now() - started
    }
  }
  if (data.type === 'tile') {
    tiles.set(tileId, data)
    view.add('scenery' + tileId, data.detail)
    view.pinY = pinHeight([data], region.x, region.z) || view.pinY
    $('marker').hidden = !$('show-pin').checked
    view.update()
  }
  if (data.type === 'progress') notice(data.message)
  if (data.type === 'warning') {
    warning = data.message
    notice(warning)
  }
  if (data.type === 'cleared') notice('Saved maps cleared', false, 2600)
  if (data.type === 'ready') {
    startTraffic()
    if (pin.dragon && view.dragon?.active && view.dragon.mouth) view.follow(view.dragon)
    saveLastPin(pin)
    if (pin.day) savePlayback(pin, { date: day.date, day: day.type, hour: day.hour, paused })
    view.render.shadowMap.needsUpdate = true
    view.draw()
    if (data.placeName && pin && !pin.name && !region.sample) {
      const existing = findSearch(recent, pin)
      if (!pin.custom && !existing?.custom) {
        const contextName = region.pack ? displayLocation(region).split(',')[0] : activeCountry
        const resolved = formatPlaceName(data.placeName, contextName)
        recent = saveSearch(recent, {
          lat: pin.lat,
          lon: pin.lon,
          name: resolved,
          custom: false,
          forceName: true,
        })
        $('place-name').textContent = resolved
        renderRecent()
      }
    }
    Object.assign(stats, {
      ready: true,
      trafficMs: performance.now() - started,
      builds: data.built,
      persistent: data.persistent,
    })
    notice(warning)
  }
  if (data.type === 'error') loadFailed(data.message)
}
function loadFailed(message) {
  pending = null
  $('cancel').hidden = true
  $('dismiss').hidden = false
  $('share').disabled = !pin
  stats.ready = !!simulation
  notice(message, true)
}
worker.onerror = () => loadFailed('Map generation failed. Please try again.')

function followButton(id, label) {
  const button = $(id)
  let run
  button.onclick = () => {
    if (view.following) view.stopFollowing()
    else if (run) view.follow(run)
  }
  return (current) => {
    run = current
    const active = !!run && view.following?.run === run
    const hidden = !run || (!!view.following && !active)
    if (button.hidden !== hidden) button.hidden = hidden
    if (button.getAttribute('aria-pressed') !== String(active)) {
      button.setAttribute('aria-pressed', String(active))
      button.setAttribute('aria-label', active ? 'Stop following' : label)
    }
  }
}
const syncPickup = followButton('pickup', 'Follow trash truck')
const syncRace = followButton('race', 'View race')
const syncDragon = followButton('dragon', 'View dragon show')
const syncTaxi = followButton('taxi', 'Follow taxi')

const stopToggle = $('stop-toggle')
let showStops = checkedPreference('show-bus-stops', false)
function updateStopToggle() {
  stopToggle.setAttribute('aria-pressed', String(showStops))
  stopToggle.setAttribute('aria-label', showStops ? 'Hide bus stops' : 'Show bus stops')
}
updateStopToggle()
stopToggle.onclick = () => {
  showStops = !showStops
  remember('show-bus-stops', showStops)
  updateStopToggle()
  view.dirty = true
}

const busButtons = new Map()
let servedStops, markersClosed
$('bus').onclick = () => {
  if (simulation.ride) return view.stopFollowing()
  const distance = (stop) => Math.hypot(stop.x - view.focus.x, stop.z - view.focus.z)
  servedStops.sort((a, b) => distance(a) - distance(b))
  for (const stop of servedStops) {
    const ride = waitAt(simulation, stop)
    if (ride) return view.follow(ride)
  }
  notice('No walkers near a reachable bus stop', false, 4000)
}

function setupBusStops() {
  $('bus-stops').replaceChildren()
  view.shelterAtPin = simulation.busStops.some(
    (stop) => Math.hypot(stop.x - region.x, stop.z - region.z) < 5,
  )
  view.update()
  busButtons.clear()
  servedStops = simulation.busStops.filter((stop) => stop.route)
  markersClosed = undefined
  for (const stop of simulation.busStops) {
    const button = document.createElement('button')
    button.innerHTML = '<i data-lucide="bus-front"></i>'
    button.onclick = () => joinBus(stop)
    $('bus-stops').append(button)
    busButtons.set(stop, button)
  }
  icons()
}

function joinBus(stop) {
  if (!stop.route) {
    notice((stop.name || 'Bus stop') + ' · No simulated bus route here', false, 4000)
    return
  }
  if (!simulation.busOpen) {
    notice((stop.name || 'Bus stop') + ' · Buses run from 5 AM to 10 PM', false, 4000)
    return
  }
  const ride = waitAt(simulation, stop)
  if (ride) view.follow(ride)
  else notice((stop.name || 'Bus stop') + ' · No nearby walker can reach this stop', false, 4000)
}

function syncBus() {
  const { ride, busOpen } = simulation
  const button = $('bus')
  const available = !view.following
  if (view.dirty) $('marker').style.visibility = ride ? 'hidden' : ''
  stopToggle.hidden = !available || !busButtons.size
  button.hidden = !ride && !(available && busOpen && servedStops.length)
  const markers = $('bus-stops')
  markers.hidden = !showStops || !available
  if (!busButtons.size) return
  const closed = !busOpen
  if (markersClosed !== closed) {
    markersClosed = closed
    markers.toggleAttribute('data-closed', closed)
    for (const [stop, marker] of busButtons) {
      const name = stop.name || 'bus stop'
      marker.toggleAttribute('data-unserved', !stop.route)
      marker.title = !stop.route
        ? name + ' · No simulated route'
        : busOpen
          ? 'Wait at ' + name
          : name + ' · Closed · 5 AM–10 PM'
      marker.setAttribute('aria-label', marker.title)
    }
  }
  if (available && showStops && view.dirty) {
    const pinAt = view.project({ x: region.x, y: view.pinY, z: region.z }, 1)
    for (const [stop, marker] of busButtons) {
      const { x, y, visible } = view.project(stop, 5)
      marker.hidden = !visible
      if (!visible) continue
      // Keep signs clear of the pin and its dotted line down to the roof.
      const overlap =
        !$('marker').hidden &&
        Math.abs(x - pinAt.x) < 40 &&
        y > pinAt.y - view.pinLift - 58 &&
        y < pinAt.y + 32
      let center = x
      if (overlap) {
        const left = pinAt.x - 42,
          right = pinAt.x + 42
        center = (x < pinAt.x && left >= 16) || right > view.canvas.clientWidth - 16 ? left : right
      }
      marker.style.transform = `translate(${center - 14}px, ${y - 28}px)`
    }
  }
  if (button.hidden) return
  const label = !ride
    ? 'Wait for bus'
    : ride.bus
      ? 'Riding bus · Stop following'
      : 'Cancel wait · ' + (ride.platform.name || 'bus stop')
  if (button.getAttribute('aria-label') !== label) {
    button.setAttribute('aria-label', label)
    button.setAttribute('aria-pressed', String(!!ride))
  }
}

function syncActivities() {
  // Wait for the first live report before starting a race. Use the same
  // clear fallback as the scene if the weather service is unavailable.
  if (look.weather !== 'auto' || current || weatherFailed)
    simulation.raceNight(now.hour, view.look.clothing.rain)
  const { collection, race } = simulation
  view.dragon?.play(day, simulation.time, paused, Date.now() + now.dateShift)
  const dragon = view.dragon?.active && view.dragon.mouth ? view.dragon : null
  if (simulation.ride && view.following?.run !== simulation.ride) {
    if (simulation.ride.platform.waiting === simulation.ride.passenger)
      simulation.ride.platform.waiting = null
    simulation.ride = null
  }
  const taxi = taxiToFollow(simulation.cars, view.following?.run)
  stats.pickups = collection?.stops.length ?? 0
  if (view.following) {
    const { run } = view.following
    if (run === simulation.ride)
      view.trackVehicle(run.bus ? simulation.position(run.bus) : run.passenger)
    else if (run === dragon) view.trackVehicle(run.focus)
    else if (run !== collection && run !== race && run !== taxi) view.stopFollowing()
    else {
      const target = run === taxi ? taxi : (run.truck ?? run.focus)
      if (target) view.trackVehicle(simulation.position(target))
    }
  }
  syncBus()
  syncPickup(collection)
  syncRace(race)
  syncDragon(dragon)
  syncTaxi(taxi)
}

let last = 0
const due = frameLimiter()
function frame(timestamp) {
  requestAnimationFrame(frame)
  const running = simulation && !paused
  if (!due(timestamp, running ? Number(settings.fps) : 0)) return
  view.fadeLook(timestamp)
  let elapsed = Math.min(0.25, (timestamp - last) / 1000)
  last = timestamp
  if (running) {
    while (elapsed > 0) {
      const dt = Math.min(0.05, elapsed)
      advance(dt)
      elapsed -= dt
    }
  }
  // Camera moves change which models are visible even while paused.
  if (view.dirty || running) {
    if (simulation) {
      syncActivities()
      view.traffic(simulation, walkers, metro)
      if (view.festival) syncFestival()
      if (settings['show-bubbles']) bubbles.update(view, simulation, walkers)
      horns.update(view, simulation)
    }
    view.draw()
  }
}

let placeLookup
function clearMatches() {
  placeLookup?.abort()
  placeLookup = null
  $('matches').replaceChildren()
  $('matches').hidden = true
}

function close(menu) {
  menu.hidden = true
  if (menu.id === 'locations') clearMatches()
  if (menu.id === 'locations' && editingId) {
    editingId = null
    renderRecent()
  }
  document.querySelector(`[aria-controls="${menu.id}"]`).setAttribute('aria-expanded', 'false')
}
for (const menu of document.querySelectorAll('.menu')) {
  const button = document.querySelector(`[aria-controls="${menu.id}"]`)
  button.onclick = () => {
    if (!menu.hidden) return close(menu)
    menu.hidden = false
    button.setAttribute('aria-expanded', 'true')
    if (menu.id === 'locations') {
      $('pin').focus()
      $('pin').select()
      updateHint()
    }
  }
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target) && !button.contains(e.target)) close(menu)
  })
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') close(menu)
  })
}
function invalid(message) {
  $('invalid').hidden = false
  $('invalid').textContent = message
  $('pin').setAttribute('aria-invalid', 'true')
  $('pin').focus()
}
function showEndpoint(show) {
  $('endpoint-section').hidden = !show
  if (!show) return
  $('endpoint-save').textContent = 'Change'
  $('endpoint-clear').disabled = activeEndpoint === defaultMapUrl
  if (document.activeElement !== $('endpoint')) $('endpoint').value = activeEndpoint
}

async function updateHint() {
  const token = ++hintToken
  clearMatches()
  $('invalid').hidden = true
  $('pin').removeAttribute('aria-invalid')
  const p = parseLocation($('pin').value)
  const target = p && supported(p) && locate(p)
  let hint
  if (!target) {
    hint =
      'Go sends place names and addresses to Photon. Coordinates and full map links are read locally.'
    showEndpoint(false)
  } else if (target.sample || target.pack) {
    hint = 'Local map available for ' + displayLocation(target) + '.'
    showEndpoint(false)
  } else {
    let code = ''
    try {
      const { feature } = await import('@rapideditor/country-coder')
      code = feature([p.lon, p.lat])?.properties?.id || ''
    } catch {}
    if (token !== hintToken) return
    const hosted = hostedCountry(code)
    const forced = Boolean(buildEndpoint && activeEndpoint === buildEndpoint)
    showEndpoint(!hosted)
    if (hosted && !forced) {
      hint =
        'Map source: OpenStreetMap · Pixel City. The map service receives a bounding box around this pin.'
    } else if (activeEndpoint === defaultMapUrl) {
      hint =
        'Map source: OpenStreetMap · default Overpass server. Enter another HTTPS map URL below to use a different server.'
    } else {
      hint =
        'Map source: OpenStreetMap · ' +
        (forced && activeEndpoint === buildEndpoint ? 'Pixel City' : 'custom server') +
        '. The chosen server receives the neighborhood bounds.'
    }
  }
  $('hint').textContent =
    target && usesLiveData()
      ? hint + ' Open-Meteo receives the approximate pin for live conditions.'
      : hint
}
$('pin').oninput = updateHint
$('endpoint-form').onsubmit = (e) => {
  e.preventDefault()
  const result = validateEndpoint($('endpoint').value)
  const error = $('endpoint-error')
  if (result.error) {
    error.hidden = false
    error.textContent = result.error
    $('endpoint').focus()
    return
  }
  error.hidden = true
  activeEndpoint = result.url
  $('endpoint').value = activeEndpoint
  updateHint()
  const request = endpointRequest
  endpointRequest = null
  if (request) load(request.next, request.camera, request.push)
  else if (pin && region && !region.sample && !region.pack && !hostedCountry(activeCountryCode))
    load(pin)
}
$('endpoint-clear').onclick = () => {
  activeEndpoint = defaultMapUrl
  endpointRequest = null
  $('endpoint').value = defaultMapUrl
  $('endpoint-error').hidden = true
  updateHint()
}
// Use the sample's driving side only as a fallback for saved preferences.
function samplePin({ lat, lon }) {
  return { lat, lon }
}
window.onpopstate = () => restore()
document
  .querySelectorAll('[data-city]')
  .forEach((el) => (el.onclick = () => load(samplePin(samples[el.dataset.city]), undefined, true)))
$('search').onsubmit = (e) => {
  e.preventDefault()
  const raw = $('pin').value.trim().normalize()
  const p = parseLocation(raw)
  if (p) return selectLocation(p, parseLocationName(raw))
  if (!isPlaceQuery(raw))
    return invalid(
      'Enter an address, place, latitude and longitude, or a full map link with coordinates.',
    )
  if (placeLookup) return
  if (!$('matches').hidden) return $('matches').firstElementChild.focus()
  findPlaces(raw)
}

async function findPlaces(query) {
  const controller = new AbortController()
  placeLookup = controller
  $('invalid').hidden = true
  $('pin').removeAttribute('aria-invalid')
  $('hint').textContent = 'Searching for places…'
  let results
  try {
    results = await searchPlaces(query, controller.signal)
  } catch {
    if (controller.signal.aborted) return
    $('hint').textContent =
      'Place search is unavailable. Try again or paste coordinates or a full map link.'
    return
  } finally {
    if (placeLookup === controller) placeLookup = null
  }
  if (controller.signal.aborted) return
  if (!results.length) {
    $('hint').textContent = 'No matches. Check the spelling or add a city or country.'
    return
  }
  const matches = $('matches')
  for (const { name, detail, lat, lon } of results) {
    const button = document.createElement('button')
    button.type = 'button'
    const title = document.createElement('strong')
    title.dir = 'auto'
    title.textContent = name
    const subtitle = document.createElement('small')
    subtitle.dir = 'auto'
    subtitle.textContent = detail || lat.toFixed(5) + ', ' + lon.toFixed(5)
    button.append(title, subtitle)
    button.onclick = () => selectLocation({ lat, lon }, name)
    matches.append(button)
  }
  $('hint').textContent = 'Choose a place to load its map.'
  matches.hidden = false
  if (document.activeElement !== $('pin-name')) matches.firstElementChild.focus()
}

function selectLocation(p, name) {
  if (!supported(p))
    return invalid('Choose a point between 85° S and 85° N, away from the international date line.')
  const customName = $('pin-name').value.trim()
  if (customName) {
    p.name = customName
    p.custom = true
  } else if (name) {
    p.name = name
  }
  $('pin-name').value = ''
  load(p, undefined, true)
}
$('clear').onclick = () => {
  close($('settings'))
  worker.postMessage({ type: 'clear' })
}
$('show-pin').onchange = () => {
  remember('show-pin', $('show-pin').checked)
  $('marker').hidden = !$('show-pin').checked || !tiles.size
  view.dirty = true
}
$('sounds').onchange = () => {
  remember('sounds', $('sounds').checked)
  horns.set($('sounds').checked)
}
$('left').onchange = () => {
  if (activeCountryCode) remember('left-' + activeCountryCode, $('left').checked)
  if (simulation) startTraffic()
}
$('trains').onchange = () => {
  remember('trains', $('trains').checked)
  if (simulation) startTraffic()
}

function applyPerformance(next) {
  const previous = settings
  settings = next
  $('preset').value = presetName(next)
  for (const [key, value] of Object.entries(next)) {
    if (typeof value === 'boolean') $(key).checked = value
    else $(key).value = value
    if (previous[key] !== value) remember(key, value)
  }
  $('pets').disabled = next.pedestrians === 'off'
  $('bubbles').hidden = !next['show-bubbles']
  if ($('bubbles').hidden) bubbles.clear()
  if (view.quality !== next.quality) view.setQuality(next.quality)
  if (view.render.shadowMap.enabled !== next.shadows) {
    view.render.shadowMap.enabled = next.shadows
    view.render.shadowMap.needsUpdate = true
  }
  view.detailedVehicles = next['detailed-vehicles']
  if (
    previous['weather-effects'] !== next['weather-effects'] ||
    previous['lighting-effects'] !== next['lighting-effects']
  )
    displayWeather()
  if (previous.pedestrians !== next.pedestrians || previous.traffic !== next.traffic) syncDay()
  view.dirty = true
  if (simulation && ['traffic', 'pedestrians', 'pets'].some((key) => previous[key] !== next[key])) {
    simulation.density = trafficScale[next.traffic]
    if (walkers) {
      walkers.density = pedestrianScale[next.pedestrians]
      walkers.pets = next.pets
    }
    restart()
  }
}
$('preset').onchange = () => applyPerformance(presets[$('preset').value])
for (const key of Object.keys(settings)) {
  const control = $(key)
  control.onchange = () =>
    applyPerformance({
      ...settings,
      [key]: control.type === 'checkbox' ? control.checked : control.value,
    })
}
let weatherPin, stopWeather, current, weatherFailed
function usesLiveData() {
  return look.time === 'auto' || look.weather === 'auto'
}

function syncWeather() {
  const target = usesLiveData() ? pin : undefined
  if (weatherPin !== target) {
    stopWeather?.()
    weatherPin = target
    current = undefined
    weatherFailed = false
    stopWeather =
      target &&
      watchWeather(target, (report, failed) => {
        current = report
        weatherFailed = failed
        displayWeather()
      })
  }
  displayWeather()
}

function displayWeather() {
  // Keep the chosen modes in storage and share links, even as conditions change.
  view.setLook(
    look,
    { ...current, time: now.light, hour: now.hour, sunHeight: now.sunHeight, holiday: now.holiday },
    settings,
  )
  $('weather-info').hidden = !usesLiveData()
  const status = $('weather-status')
  status.hidden = !weatherPin
  const option = (key, value) => $(key).querySelector(`[value="${value}"]`)
  option('theme', 'auto').textContent = 'Auto · ' + option('theme', now.holiday).textContent
  if (document.documentElement.dataset.theme !== view.look.theme) {
    document.documentElement.dataset.theme = view.look.theme
    const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper')
    document.querySelector('meta[name="theme-color"]').content = paper.trim()
  }
  option('time', 'auto').textContent = 'Follow the hour · ' + option('time', now.light).textContent
  const label = current && option('weather', current.weather).textContent
  option('weather', 'auto').textContent = label
    ? (weatherFailed ? 'Last' : 'Live') + ' · ' + label
    : 'Live'
  if (!weatherPin) return
  const report = [
    weatherFailed && 'Last',
    current?.temperature != null && current.temperature + '°C',
    look.weather === 'auto' && label,
    'Open-Meteo',
  ]
  status.textContent = current
    ? report.filter(Boolean).join(' · ')
    : weatherFailed
      ? 'Live data unavailable'
      : 'Checking conditions…'
}

function applyLook(next) {
  look = next
  for (const key of Object.keys(looks)) $(key).value = look[key]
  syncWeather()
}
for (const key of Object.keys(looks))
  $(key).onchange = () => {
    applyLook({ ...look, [key]: $(key).value })
    remember(key, look[key])
  }
function pause(value) {
  paused = value
  $('pause').setAttribute('aria-label', paused ? 'Play traffic' : 'Pause traffic')
  $('pause').innerHTML = paused ? '<i data-lucide="play"></i>' : '<i data-lucide="pause"></i>'
  $('status').classList.toggle('off', paused)
  icons()
  renderRecent()
}
$('pause').onclick = () => {
  pause(!paused)
  savePlayback(pin, { paused })
}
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
    if (panel === events && toggle.matches(':focus-visible')) $('diff').focus()
  }
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || panel.hidden || dialog.open) return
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

// Both festivals use UTC+7, even when the current pin is still in December.
function festivalYear() {
  return new Date(Date.now() + 7 * 3600000).getUTCFullYear()
}
const monthDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})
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
  $('night-picker').hidden = !festival
  if (!festival) return
  const nights =
    festival.kind === 'diff' ? dates : [start, end].map((d) => d.toISOString().slice(0, 10))
  const picker = $('festival-night')
  if (picker.options[0]?.value !== nights[0]) {
    picker.replaceChildren(
      ...nights.map((date, i) => {
        const name = i === 0 ? 'Opening' : i === nights.length - 1 ? 'Final' : 'Night ' + (i + 1)
        return new Option(name + ' · ' + monthDay.format(new Date(date)), date)
      }),
    )
  }
  picker.value = festival.date
}
$('festival-night').onchange = () => changeDay({ date: $('festival-night').value, type: 'auto' })
function syncFestival() {
  const event = view.festival
  stats.festivalGuests = event?.guests ?? 0
  stats.festivalWalkers = event?.trips.walkers.length ?? 0
  stats.festivalVehicles = event?.trips.vehicles.length ?? 0
  stats.festivalStage = !!event?.group.visible
  stats.lanterns = event?.phase.release ? event.lanterns.count : 0
  stats.fireworksSet = event?.phase.set ?? 0
  const label = stats.festivalStage ? event.phase.label : now.name
  if ($('activity').textContent !== label) $('activity').textContent = label
}
function syncDay() {
  now = resolveDay(day, { zone, pin: pin ?? samples[0], codes: region?.regionCodes }, Date.now())
  const date = $('date')
  const year = now.date.slice(0, 4)
  date.min = year + '-01-01'
  date.max = year + '-12-31'
  date.value = now.date
  const festival = daNang(region, now) ?? yiPeng(region, now)
  syncEvents(festival)
  view.setFestival(festival, pedestrianScale[settings.pedestrians], trafficScale[settings.traffic])
  syncFestival()
  if (festival) {
    if ([noRoutes, sparseMap].includes($('notice').querySelector('span').textContent)) notice('')
  }
  if (walkers) walkers.plan = now
  simulation?.busHours(now.hour)
  const slider = $('hour')
  slider.value = now.hour
  slider.setAttribute('aria-valuetext', now.clock)
  slider.style.setProperty('--fill', (slider.value / slider.max) * 100 + '%')
  $('clock').textContent = now.clock
  $('now').setAttribute('aria-pressed', !now.picked && day.hour === 'auto' && day.type === 'auto')
  for (const button of document.querySelectorAll('[data-day]'))
    button.setAttribute('aria-pressed', (button.dataset.day === 'weekend') === now.weekend)
  displayWeather()
}
// Start the streets again, so the new hour shows at once.
function restart() {
  if (!simulation) return
  simulation.reset()
  walkers?.reset()
  settle()
}
function changeDay(change) {
  day = { ...day, ...change }
  savePlayback(pin, {
    date: day.date,
    day: day.type,
    ...(change.hour != null ? { hour: day.hour } : {}),
  })
  syncDay()
  restart()
}
$('hour').oninput = () => {
  day = { ...day, hour: +$('hour').value }
  syncDay()
}
$('hour').onchange = () => {
  savePlayback(pin, { hour: day.hour })
  restart()
}
$('date').onchange = () => {
  const input = $('date')
  if (input.validity.valid) changeDay({ date: input.value, type: 'auto' })
}
$('date').onblur = () => {
  $('date').value = now.date
}
function visit(place, preview, camera) {
  if (events.querySelector(':focus-visible')) $('events-toggle').focus()
  close(events)
  load({ ...place, day: { type: 'auto', ...preview } }, camera, true)
}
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
$('dragon-show').onclick = () =>
  visit(
    { lat: 16.0611, lon: 108.227, name: 'Dragon Bridge, Đà Nẵng', dragon: true },
    { type: 'weekend', hour: 21 },
  )
$('now').onclick = () => changeDay({ ...liveDay, date: undefined })
for (const button of document.querySelectorAll('[data-day]'))
  button.onclick = () => changeDay({ type: button.dataset.day })
// Align clock updates to the minute so a live run leaves at local midnight.
function tick() {
  if (day.hour === 'auto' || look.theme === 'auto' || day.date) {
    const previous = now.hour
    syncDay()
    if (previous >= 23 && now.hour < 1) simulation?.midnight()
  }
  setTimeout(tick, 60_000 - (Date.now() % 60_000))
}
const dialog = document.querySelector('dialog')
$('share').onclick = () => {
  const url = new URL(location.pathname, location.origin)
  const params = {
    lat: pin.lat,
    lon: pin.lon,
    paused: +paused,
    left: +$('left').checked,
    ...view.cam,
  }
  for (const [k, v] of Object.entries(params))
    url.searchParams.set(k, String(+Number(v).toFixed(8)))
  url.searchParams.set('hour', day.hour)
  url.searchParams.set('day', day.type)
  for (const [k, v] of Object.entries(look)) url.searchParams.set(k, v)
  url.searchParams.set('date', now.picked ? now.date : 'auto')
  $('link').value = url.href
  $('copy').querySelector('span').textContent = 'Copy link'
  dialog.showModal()
}
$('copy').onclick = async () => {
  $('link').select()
  try {
    await navigator.clipboard.writeText($('link').value)
    $('copy').querySelector('span').textContent = 'Copied!'
  } catch {
    $('copy').querySelector('span').textContent = document.execCommand('copy')
      ? 'Copied!'
      : 'Select and copy above'
  }
}
$('close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog && e.clientY < dialog.getBoundingClientRect().top) dialog.close()
}

function restore(revisit = false) {
  const q = new URLSearchParams(location.search)
  const explicit = q.has('lat') || q.has('lon')
  const saved = revisit && !explicit && loadLastPin()
  if (saved) {
    q.set('lat', saved.lat)
    q.set('lon', saved.lon)
    history.replaceState({}, '', '?' + q + location.hash)
  }
  const p = explicit ? parsePin(q.get('lat') + ',' + q.get('lon')) : saved || samplePin(samples[0])
  const camera = {}
  for (const key of ['x', 'z', 'rotation', 'pitch', 'zoom'])
    if (q.has(key) && Number.isFinite(+q.get(key))) camera[key] = +q.get(key)
  // A shared look applies to this visit and does not replace the saved one.
  look = pickLook((key) => q.get(key), pickLook(preference))
  const playback = playbackAt(p) ?? {}
  day = pickDay((key) => q.get(key) ?? String(playback[key] ?? ''))
  syncDay()
  applyLook(look)
  pause(q.has('paused') ? q.get('paused') === '1' : playback.paused === true)
  if (p && q.has('left')) p.left = q.get('left') === '1'
  if (p && supported(p)) load(p, camera)
  else {
    cancel()
    if (!region) {
      region = area(samples[0])
      tiles = new Map()
      view.reset(region)
      $('place-name').textContent = 'Choose a location'
      $('share').disabled = true
    }
    if (!$('locations').hidden) close($('locations'))
    $('place').click()
    $('pin').value = ''
    updateHint()
    invalid('This link has missing or unsupported coordinates. Enter a new location.')
  }
}
icons()
renderRecent()
try {
  view = new View($('city'))
  for (const key of ['show-pin', 'sounds', 'trains'])
    $(key).checked = checkedPreference(key, $(key).checked)
  applyPerformance(settings)
  // A saved audio preference still needs a gesture in the new tab.
  if ($('sounds').checked) {
    const enable = () => {
      window.removeEventListener('click', enable)
      window.removeEventListener('keydown', enable)
      if ($('sounds').checked) horns.set(true)
    }
    window.addEventListener('click', enable)
    window.addEventListener('keydown', enable)
  }
} catch (error) {
  notice('WebGL 2 is unavailable. Enable hardware acceleration and reload Pixel City.')
  throw error
}
restore(true)
setTimeout(tick, 60_000 - (Date.now() % 60_000))
requestAnimationFrame(frame)
