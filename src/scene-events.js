// Imports may finish after a different date, density or map was selected.
// Only the latest selection can attach meshes to the scene.
export class SceneEvents {
  constructor(view) {
    this.view = view
  }

  reset() {
    this.setFestival(null)
    this.dragon?.dispose()
    this.dragon = null
    this.bridge = null
  }

  async setBridge(roads) {
    if (!roads.some((road) => road.dragonStart != null)) return
    this.bridge = roads
    try {
      const { DragonShow } = await import('./dragon-show.js')
      if (this.bridge !== roads) return
      this.dragon = new DragonShow(roads)
      this.dragon.setStreetlights(this.view.look.streetlights)
      this.view.scene.add(this.dragon.mesh)
      this.view.dirty = true
    } catch (error) {
      console.warn('Dragon show unavailable.', error)
    }
  }

  setFestival(state, density, traffic) {
    const key =
      state &&
      [
        state.kind,
        state.x,
        state.z,
        state.date,
        state.midnight,
        density,
        traffic,
        state.candles,
      ].join()
    if (key === this.festivalKey) {
      if (state) {
        this.selection.state = state
        if (this.festival && this.festival.hour !== state.hour) {
          this.festival.seek(state.hour)
          this.view.dirty = true
        }
      }
      return
    }
    this.festivalKey = key
    this.festival?.dispose()
    this.festival = null
    this.view.dirty = true
    this.selection = state && { state, density, traffic }
    this.pending = state && this.loadFestival(this.selection)
  }

  async loadFestival(selection) {
    const { density, traffic } = selection
    try {
      const { kind } = selection.state
      const renderer = await {
        hanoi: () => import('./lake-show.js'),
        diff: () => import('./grandstand.js'),
        'yi-peng': () => import('./lanterns.js'),
        songkran: () => import('./water-fight.js'),
      }[kind]()
      if (this.selection !== selection) return
      const { state } = selection
      if (kind === 'hanoi') this.festival = new renderer.LakeShow(state, density, traffic)
      else if (kind === 'songkran') this.festival = new renderer.WaterFight(state, density)
      else if (kind === 'diff')
        this.festival = new renderer.FireworksFestival(state, density, traffic)
      else
        this.festival = new renderer.LanternFestival(
          state,
          density,
          this.view.pools.material.map,
          traffic,
        )
      this.view.scene.add(this.festival.group, this.festival.people)
      this.view.dirty = true
    } catch (error) {
      if (this.selection === selection) this.festivalKey = undefined
      console.warn('Festival unavailable.', error)
    }
  }
}
