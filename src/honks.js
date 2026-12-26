import { rng } from './map.js'
import { BIKE, BUS } from './vehicles.js'

// Each character is one pixel. A dot is empty, and k uses the text color.
const colors = {
  k: 'currentColor',
  w: '#fffef9',
  r: '#e5483f',
  o: '#c9803a',
  g: '#8fcf6a',
  b: '#3a7bd5',
}
export const drawings = {
  angry: [
    '...kkkkk...',
    '..krrrrrk..',
    '.krrrrrrrk.',
    'krkkrrrkkrk',
    'krrkkrkkrrk',
    'krrwkrkwrrk',
    'krrrrrrrrrk',
    'krrrkkkrrrk',
    '.krkwwwkrk.',
    '..krrrrrk..',
    '...kkkkk...',
  ],
  horn: [
    '......kk...r.',
    '.....kwk..r..',
    '.kkkkwwk.....',
    'krrwwwwk.rrrr',
    'krrwwwwk.....',
    'krrwwwwk.rrrr',
    '.kkkkwwk.....',
    '..kk.kwk..r..',
    '..kk..kk...r.',
  ],
  snail: [
    'k..k..........',
    'k..k..kkkkk...',
    '.kkk.kooooook.',
    'kgggkookkkkook',
    'kkggkokoookook',
    'kgggkokokkkook',
    '.kggkookooook.',
    '.kgggkkkkkkkk.',
    '..kggggggggggk',
    '...kkkkkkkkkkk',
  ],
  hourglass: [
    'kkkkkkkkk',
    '.kwwwwwk.',
    '.koooook.',
    '..koook..',
    '...kok...',
    '...kok...',
    '..kwowk..',
    '.kwwowwk.',
    '.kwooowk.',
    '.koooook.',
    'kkkkkkkkk',
  ],
  skull: [
    '..kkkkkkk..',
    '.kwwwwwwwk.',
    'kwwwwwwwwwk',
    'kwkkwwwkkwk',
    'kwkkwwwkkwk',
    'kwwwwkwwwwk',
    '.kwwwwwwwk.',
    '..kwkwkwk..',
    '..kwkwkwk..',
    '...kkkkk...',
  ],
  sleep: [
    '.....bbbbbb',
    '.........b.',
    '.......bb..',
    '......b....',
    'bbbb.bbbbbb',
    '..b........',
    '.b.........',
    'bbbb.......',
  ],
  steam: [
    '...rr.rr...',
    '...rr.rr...',
    '...rr.rr...',
    'rrrr...rrrr',
    'rrr.....rrr',
    '...........',
    'rrr.....rrr',
    'rrrr...rrrr',
    '...rr.rr...',
    '...rr.rr...',
    '...rr.rr...',
  ],
}

// A line can name the drawing that goes with it.
const anyone = [
  ['Beep, is this a parking lot?', 'sleep'],
  ['Did everyone fall asleep?', 'sleep'],
  ['A snail just passed me!', 'snail'],
  ['My GPS says: just give up.', 'skull'],
  ['I was young when I left home.', 'skull'],
  ['I live here now.', 'skull'],
  ['5 more minutes, they said.', 'hourglass'],
  ['Any day now, folks!', 'hourglass'],
  ['Beep! My ice cream is melting!', 'angry'],
  ['Who parked the whole street?', 'angry'],
  ['Honk if you love honking!', 'horn'],
  ['Are we there yet?'],
  ['Is there free pizza up ahead?'],
  ['Boss, I swear I’m on my way!'],
  ['Should have walked, huh?'],
  ['My plants miss me.'],
]
export const honks = {
  bike: [
    ...anyone,
    ['Meep meep! Tiny bike, big hurry!', 'horn'],
    ['Beep! My noodles are getting cold!', 'angry'],
    ['Psst, can I squeeze through?'],
    ['Two wheels, zero progress.', 'snail'],
  ],
  car: [
    ...anyone,
    ['Honk! I have more gears, you know!', 'horn'],
    ['Nice bumper. Seen it for an hour.', 'hourglass'],
    ['Fast car, they said. Buy it, they said.', 'steam'],
    ['I know this song by heart now.'],
  ],
  bus: [
    ...anyone,
    ['HOOONK! Big bus, small patience!', 'steam'],
    ['Next stop: right here. Again.', 'snail'],
    ['HOOONK! 40 people need a toilet!', 'angry'],
    ['This bus is now a hotel.', 'sleep'],
  ],
}

/** What one honk shows: a drawing, some words or both. It stays the same for that honk. */
export function honkLine({ kind, style, honk }) {
  const random = rng(style ^ Math.round(honk * 20))
  const pick = (list) => list[Math.floor(random() * list.length)]
  const share = random()
  if (share < 0.45) return { drawing: pick(Object.keys(drawings)) }
  const [text, drawing] = pick(kind === BIKE ? honks.bike : kind === BUS ? honks.bus : honks.car)
  return share < 0.75 && drawing ? { text, drawing } : { text }
}

export function drawingSvg(name) {
  const rows = drawings[name]
  const width = rows[0].length
  const pixels = rows.flatMap((row, y) =>
    [...row].map((c, x) => (c === '.' ? '' : `<path fill="${colors[c]}" d="M${x} ${y}h1v1h-1z"/>`)),
  )
  const size = `width="${width * 3}" height="${rows.length * 3}"`
  return `<svg viewBox="0 0 ${width} ${rows.length}" ${size} shape-rendering="crispEdges">${pixels.join('')}</svg>`
}
