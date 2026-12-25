import './style.css'
import {
  createIcons,
  MapPin,
  ChevronDown,
  Settings,
  Share2,
  Pause,
  Play,
  Plus,
  Minus,
  LocateFixed,
  Trash2,
  Copy,
  ArrowRight,
  X,
} from 'lucide'
import { area, parsePin, samples } from './map.js'
import { pinHeight } from './geometry.js'
import { Traffic, graph } from './traffic.js'
import { View } from './view.js'

const $ = (id) => document.getElementById(id)
const icons = () =>
  createIcons({
    icons: {
      MapPin,
      ChevronDown,
      Settings,
      Share2,
      Pause,
      Play,
      Plus,
      Minus,
      LocateFixed,
      Trash2,
      Copy,
      ArrowRight,
      X,
    },
  })
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
let view,
  region,
  pin,
  simulation,
  paused = false,
  request = 0,
  tiles,
  timer,
  started,
  firstStreet,
  warning
const stats = (window.pixelCityStats = {})
function notice(message, retry = false, timeout = 0) {
  clearTimeout(timer)
  $('notice').hidden = !message
  $('notice').querySelector('span').textContent = message
  $('retry').hidden = !retry
  if (timeout) timer = setTimeout(() => notice(''), timeout)
}
$('dismiss').onclick = () => notice('')
$('retry').onclick = () => load(pin, view.cam)
async function load(next, camera) {
  const id = ++request
  document.querySelectorAll('.menu').forEach(close)
  $('share').disabled = false
  pin = next
  region = area(pin)
  tiles = new Map()
  simulation = null
  warning = ''
  firstStreet = false
  started = performance.now()
  Object.assign(stats, { ready: false, streetMs: null, trafficMs: null, builds: null })
  $('place-name').textContent = region.sample?.name || 'Custom location'
  $('coords').textContent = pin.lat.toFixed(5) + ', ' + pin.lon.toFixed(5)
  $('pin').value = pin.lat + ', ' + pin.lon
  $('marker').hidden = true
  $('left').checked = next.left ?? region.sample?.left ?? false
  view.reset(region, camera)
  notice('Loading streets…')
  $('left').disabled = false
  if (
    next.left == null &&
    !region.sample &&
    (import.meta.env.DEV || import.meta.env.VITE_MAP_ENDPOINT)
  ) {
    $('left').disabled = true
    try {
      const { driveSide } = await import('@rapideditor/country-coder')
      if (id !== request) return
      $('left').checked = driveSide([pin.lon, pin.lat]) === 'left'
    } catch {
      if (id !== request) return
      warning = 'Driving side unavailable. Check it in map settings.'
    }
    $('left').disabled = false
  }
  worker.postMessage({ region, id })
}

function startTraffic() {
  const data = [...tiles.values()]
  const roads = data.flatMap((t) => t.roads)
  const edges = graph(
    roads,
    data.flatMap((t) => t.turns),
  )
  view.signals = edges.filter((e) => e.b.tag === 'traffic_signals')
  simulation = new Traffic(edges, region.cx, region.cz, $('left').checked)
  for (let i = 0; i < 520; i++) simulation.step(0.125, +$('demand').value)
  view.traffic(simulation)
  view.dirty = true
  const buildings = data.reduce((n, t) => n + t.detail.buildings.length, 0)
  Object.assign(stats, {
    buildings,
    segments: roads.length,
    routes: simulation.paths.length,
    vehicles: simulation.cars.length,
  })
  if (!simulation.paths.length) warning = 'No drivable through-routes here. Showing mapped scenery.'
  else if (buildings < 8) warning = 'Few buildings are mapped here. Showing available detail.'
}

worker.onmessage = ({ data }) => {
  if (data.id && data.id !== request) return
  const { key: tileId } = data
  if (data.street) {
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
  if (data.type === 'warning') {
    warning = data.message
    notice(warning)
  }
  if (data.type === 'cleared') notice('Saved maps cleared', false, 2600)
  if (data.type === 'ready') {
    startTraffic()
    view.render.shadowMap.needsUpdate = true
    view.draw()
    Object.assign(stats, {
      ready: true,
      trafficMs: performance.now() - started,
      builds: data.built,
      persistent: data.persistent,
    })
    notice(warning)
  }
  if (data.type === 'error') notice(data.message, true)
}
worker.onerror = () => notice('Map generation failed. Please try again.', true)
let last = 0
function frame(now) {
  requestAnimationFrame(frame)
  if (now - last < 30 && !view.dirty) return
  let elapsed = Math.min(0.25, (now - last) / 1000)
  last = now
  if (simulation && !paused) {
    while (elapsed > 0) {
      const dt = Math.min(0.05, elapsed)
      simulation.step(dt, +$('demand').value)
      elapsed -= dt
    }
    view.traffic(simulation)
    view.draw()
  } else if (view.dirty) view.draw()
}

function close(menu) {
  menu.hidden = true
  document.querySelector(`[aria-controls="${menu.id}"]`).setAttribute('aria-expanded', 'false')
}
for (const menu of document.querySelectorAll('.menu')) {
  const button = document.querySelector(`[aria-controls="${menu.id}"]`)
  button.onclick = () => {
    if (!menu.hidden) return close(menu)
    menu.hidden = false
    button.setAttribute('aria-expanded', 'true')
    if (menu.id === 'locations') {
      $('pin').select()
      $('invalid').hidden = true
    }
  }
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target) && !button.contains(e.target)) close(menu)
  })
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') close(menu)
  })
}
function go(next) {
  history.pushState({}, '', `?lat=${next.lat}&lon=${next.lon}`)
  load(next)
}
window.onpopstate = () => restore()
document
  .querySelectorAll('[data-city]')
  .forEach((el) => (el.onclick = () => go(samples[el.dataset.city])))
$('search').onsubmit = (e) => {
  e.preventDefault()
  const p = parsePin($('pin').value)
  if (!p) $('invalid').hidden = false
  else go(p)
}
$('clear').onclick = () => {
  close($('settings'))
  worker.postMessage({ type: 'clear' })
}
$('show-pin').onchange = () => {
  $('marker').hidden = !$('show-pin').checked || !tiles.size
}
$('left').onchange = () => {
  if (simulation) startTraffic()
}
$('shadows').onchange = () => {
  view.render.shadowMap.enabled = $('shadows').checked
  view.render.shadowMap.needsUpdate = view.dirty = true
}
function pause(value) {
  paused = value
  $('pause').setAttribute('aria-label', paused ? 'Play traffic' : 'Pause traffic')
  $('pause').innerHTML = paused ? '<i data-lucide="play"></i>' : '<i data-lucide="pause"></i>'
  $('status').classList.toggle('off', paused)
  icons()
}
$('pause').onclick = () => pause(!paused)
$('demand').oninput = () => {
  $('percent').textContent = $('demand').value + '%'
  $('demand').style.setProperty('--fill', $('demand').value + '%')
}
const dialog = document.querySelector('dialog')
$('share').onclick = () => {
  const url = new URL(location.pathname, location.origin)
  const params = {
    lat: pin.lat,
    lon: pin.lon,
    traffic: $('demand').value,
    paused: +paused,
    left: +$('left').checked,
    ...view.cam,
  }
  for (const [k, v] of Object.entries(params))
    url.searchParams.set(k, String(+Number(v).toFixed(8)))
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

function restore() {
  const q = new URLSearchParams(location.search)
  const p =
    q.has('lat') || q.has('lon') ? parsePin(q.get('lat') + ',' + q.get('lon')) : { ...samples[0] }
  const camera = {}
  for (const key of ['x', 'z', 'rotation', 'zoom'])
    if (q.has(key) && Number.isFinite(+q.get(key))) camera[key] = +q.get(key)
  pause(q.get('paused') === '1')
  $('demand').value = q.get('traffic') ?? 55
  $('demand').oninput()
  if (p && q.has('left')) p.left = q.get('left') === '1'
  if (p) load(p, camera)
  else {
    if (!region) {
      region = area(samples[0])
      tiles = new Map()
      view.reset(region)
      $('place-name').textContent = 'Choose a location'
      $('share').disabled = true
    }
    $('place').click()
    $('pin').value = ''
    $('invalid').hidden = false
  }
}
icons()
try {
  view = new View($('city'))
} catch (error) {
  notice('WebGL 2 is unavailable. Enable hardware acceleration and reload Pixel City.')
  throw error
}
restore()
requestAnimationFrame(frame)
