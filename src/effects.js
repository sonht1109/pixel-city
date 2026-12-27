import * as T from 'three'
import { waterGround } from './ground.js'

export function surfaceUniforms() {
  return {
    cityWet: { value: 0 },
    citySnow: { value: 0 },
    cityPetals: { value: 0 },
    cityGrade: { value: 0 },
    cityShade: { value: new T.Color() },
    cityLight: { value: new T.Color() },
    citySky: { value: new T.Color() },
  }
}

const vertexHead = `
varying vec3 vCityPosition;
varying float vCityUp;
`
// Shift the lit window pattern per wall, so that buildings do not look alike.
const vertexWindows = `
#ifdef USE_EMISSIVEMAP
  vec3 cityWall = floor(normal * 5.3 + 0.5) + color * 7.0;
  float citySeed = fract(sin(dot(cityWall, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  vEmissiveMapUv += floor(vec2(citySeed, fract(citySeed * 57.0)) * 16.0) / 16.0;
#endif
`
const vertexPlace = `
vec4 cityPosition = vec4(transformed, 1.0);
vec3 cityNormal = normal;
#ifdef USE_INSTANCING
  cityPosition = instanceMatrix * cityPosition;
  cityNormal = mat3(instanceMatrix) * cityNormal;
#endif
vCityPosition = (modelMatrix * cityPosition).xyz;
vCityUp = normalize(mat3(modelMatrix) * cityNormal).y;
`
const fragmentHead = `
varying vec3 vCityPosition;
varying float vCityUp;
uniform float cityWet;
uniform float citySnow;
uniform float cityPetals;
uniform float cityGrade;
uniform vec3 cityShade;
uniform vec3 cityLight;
uniform vec3 citySky;
float cityHash(vec2 p) {
  return fract(sin(dot(mod(p, 512.0), vec2(127.1, 311.7))) * 43758.5453);
}
float cityNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(cityHash(i), cityHash(i + vec2(1.0, 0.0)), f.x),
    mix(cityHash(i + vec2(0.0, 1.0)), cityHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
`
// Puddles need gray paved ground. A coarse grid keeps hard pixel edges.
const fragmentColor = `
float cityChroma = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))
  - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
float cityLuma = sqrt(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
diffuseColor.rgb = mix(diffuseColor.rgb, mix(cityShade, cityLight, cityLuma), cityGrade);
float cityFlat = smoothstep(0.7, 0.95, vCityUp);
vec2 cityPixel = floor(vCityPosition.xz * 2.0) * 0.5;
float cityPuddle = 0.0;
if (cityWet > 0.0) {
  cityPuddle = cityWet * cityFlat * step(vCityPosition.y, 0.6) * step(cityChroma, 0.16)
    * step(0.63, cityNoise(cityPixel * 0.17) * 0.75 + cityNoise(cityPixel * 0.6) * 0.25);
  diffuseColor.rgb *= 1.0 - cityWet * (0.1 + 0.2 * cityFlat) - 0.18 * cityPuddle;
}
bool cityLand = abs(vCityPosition.y - ${waterGround.y}) > 0.001;
if (citySnow > 0.0 && cityLand) {
  float coverage = cityNoise(cityPixel * 0.3);
  float dusting = 0.3 + 1.65 * step(0.62, coverage * 0.72 + cityHash(cityPixel) * 0.28);
  float cityDrift = mix(dusting, 0.8 + 0.2 * step(0.45, coverage), smoothstep(0.21, 0.85, citySnow));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 1.0), citySnow * cityFlat * cityDrift);
}
// Scatter small clusters on pavement and grass, clear of the water plane.
if (cityPetals > 0.0 && cityFlat > 0.0 && vCityPosition.y < 0.6 && cityLand) {
  vec2 cell = floor(vCityPosition.xz * 3.0);
  float petalDensity = cityNoise(cell * 0.12);
  float petal = step(0.98 - 0.19 * smoothstep(0.5, 0.85, petalDensity), cityHash(cell));
  vec3 blossom = mix(vec3(1.0, 0.24, 0.44), vec3(1.0, 0.72, 0.35), step(0.65, cityHash(cell.yx)));
  diffuseColor.rgb = mix(diffuseColor.rgb, blossom, cityPetals * cityFlat * petal);
}
`
const fragmentRough = `
roughnessFactor = mix(roughnessFactor, mix(0.34, 0.1, cityPuddle), cityWet * (0.35 + 0.65 * cityFlat));
`
const fragmentShine = `
totalEmissiveRadiance += citySky * (0.2 * cityPuddle + 0.05 * cityWet * cityFlat);
`

// Weather and theme colors change through shared uniforms. Tiles stay as built.
export function weatherproof(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    const after = (stage, chunk, code) => {
      const line = '#include <' + chunk + '>'
      shader[stage] = shader[stage].replace(line, () => line + '\n' + code)
    }
    after('vertexShader', 'common', vertexHead)
    after('vertexShader', 'uv_vertex', vertexWindows)
    after('vertexShader', 'project_vertex', vertexPlace)
    after('fragmentShader', 'common', fragmentHead)
    after('fragmentShader', 'color_fragment', fragmentColor)
    after('fragmentShader', 'roughnessmap_fragment', fragmentRough)
    after('fragmentShader', 'emissivemap_fragment', fragmentShine)
  }
  return material
}

const maxDrops = 1100
const drift = new T.Vector3(0.14, -1, 0.06).normalize()

// Each layer uses one instanced box. The volume follows the camera and
// wraps at its edges, so a small count fills every zoom level.
export class Precipitation {
  constructor(capacity = maxDrops) {
    const box = new T.BoxGeometry()
    const geometry = new T.InstancedBufferGeometry()
    geometry.index = box.index
    geometry.setAttribute('position', box.attributes.position)
    const seeds = Float32Array.from({ length: capacity * 3 }, () => Math.random())
    geometry.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 3))
    this.uniforms = {
      right: { value: new T.Vector3() },
      up: { value: new T.Vector3() },
      back: { value: new T.Vector3() },
      center: { value: new T.Vector3() },
      span: { value: new T.Vector3(1, 1, 1) },
      shift: { value: new T.Vector3() },
      drift: { value: drift },
      size: { value: new T.Vector2() },
      sway: { value: 0 },
      phase: { value: 0 },
      tint: { value: new T.Color() },
      accent: { value: new T.Color() },
      flutter: { value: false },
      opacity: { value: 1 },
    }
    const material = new T.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec3 seed;
        uniform vec3 right, up, back, center, span, shift, drift;
        uniform vec2 size;
        uniform float sway, phase;
        uniform vec3 tint, accent;
        uniform bool flutter;
        varying vec3 vTint;
        void main() {
          vTint = mix(tint, accent, step(0.65, seed.x));
          vec3 p = (fract(seed + shift) - 0.5) * span;
          p.x += sway * sin(phase + seed.z * 40.0);
          p.z += span.z * 0.35;
          vec3 side = normalize(cross(drift, back));
          float s = 0.7 + 0.6 * fract(seed.y * 91.0);
          vec3 offset = (side * position.x + back * position.z) * size.x
            + drift * position.y * size.y;
          if (flutter) {
            float turn = phase * 2.0 + seed.y * 40.0;
            vec2 petal = position.xy * size;
            petal.y *= 0.7 + 0.3 * cos(turn * 2.0);
            petal = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * petal;
            offset = right * petal.x + up * petal.y + back * position.z * size.y * 0.2;
          }
          vec3 world = center + right * p.x + up * p.y + back * p.z + offset * s;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vTint;
        uniform float opacity;
        void main() {
          gl_FragColor = vec4(vTint, opacity);
          #include <colorspace_fragment>
        }`,
    })
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.time = 0
    this.last = new T.Vector3()
    this.step = new T.Vector3()
  }

  set(fall) {
    this.fall = fall
    this.mesh.visible = !!fall
    if (!fall) return
    const geometry = this.mesh.geometry
    geometry.instanceCount = Math.min(geometry.attributes.seed.count, fall.count)
    this.uniforms.tint.value.setHex(fall.color)
    this.uniforms.accent.value.setHex(fall.accent ?? fall.color)
    this.uniforms.flutter.value = !!fall.flutter
    this.uniforms.opacity.value = fall.opacity
  }

  // Sizes and speeds are in screen pixels. The scale is pixels per metre.
  update(camera, center, width, height, scale, time) {
    const elapsed = Math.min(0.25, Math.max(0, time - this.time))
    this.time = time
    if (!this.fall) return
    const u = this.uniforms
    camera.matrixWorld.extractBasis(u.right.value, u.up.value, u.back.value)
    u.center.value.copy(center)
    u.span.value.set((width / scale) * 1.1, (height / scale) * 1.1, 420)
    u.size.value.set(this.fall.size[0] / scale, this.fall.size[1] / scale)
    u.sway.value = this.fall.sway / scale
    u.phase.value = time % (2 * Math.PI)
    // Move against the camera, so that drops stay in the world during a pan.
    this.step
      .copy(drift)
      .multiplyScalar((this.fall.speed * elapsed) / scale)
      .sub(center)
      .add(this.last)
    this.last.copy(center)
    const { shift, span } = u
    for (const [axis, basis] of [
      ['x', u.right],
      ['y', u.up],
      ['z', u.back],
    ]) {
      const next = shift.value[axis] + this.step.dot(basis.value) / span.value[axis]
      shift.value[axis] = next - Math.floor(next)
    }
  }
}
