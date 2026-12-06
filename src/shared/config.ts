import { SPLIT_DEFAULT } from './split'
import { DEFAULT_THEME, type ThemeName } from './theme'

export type SortKey = 'name' | 'mtime' | 'size'
export type SortOrder = 'asc' | 'desc'

export interface WindowPlacement {
  x: number
  y: number
  width: number
  height: number
  maximized: boolean
}

export type InputBinding = 'wheel' | 'ctrl-wheel' | 'arrows'

export interface InputBindings {
  zoom: InputBinding
  switch: InputBinding
}

export interface AppConfig {
  version: 1
  lastFolder: string | null
  sort: { key: SortKey; order: SortOrder }
  gridColumns: number
  detailOpen: boolean
  splitRatio: number
  theme: ThemeName
  viewerInput: InputBindings
  fullscreenInput: InputBindings
  window: WindowPlacement | null
}

export interface ConfigPatch {
  lastFolder?: string | null
  sort?: { key?: SortKey; order?: SortOrder }
  gridColumns?: number
  detailOpen?: boolean
  splitRatio?: number
  theme?: ThemeName
  viewerInput?: Partial<InputBindings>
  fullscreenInput?: Partial<InputBindings>
  window?: WindowPlacement | null
}

export const GRID_COLUMNS_MIN = 2
export const GRID_COLUMNS_MAX = 10

export const INPUT_DEFAULTS: InputBindings = { zoom: 'ctrl-wheel', switch: 'wheel' }

/** 三种输入按优先级排列，冲突时让出靠后的。 */
export const INPUT_ORDER: InputBinding[] = ['ctrl-wheel', 'wheel', 'arrows']

export const CONFIG_DEFAULTS: AppConfig = {
  version: 1,
  lastFolder: null,
  sort: { key: 'name', order: 'asc' },
  gridColumns: 4,
  detailOpen: true,
  splitRatio: SPLIT_DEFAULT,
  theme: DEFAULT_THEME,
  viewerInput: { ...INPUT_DEFAULTS },
  fullscreenInput: { ...INPUT_DEFAULTS },
  window: null,
}

/** 缩放与切换不能共用同一种输入：保留缩放，切换顺延到未占用的输入。 */
export function normalizeInput(input: InputBindings): InputBindings {
  if (input.zoom !== input.switch) return input
  const fallback = INPUT_ORDER.find((item) => item !== input.zoom) ?? 'arrows'
  return { zoom: input.zoom, switch: fallback }
}

/** 按“谁刚被修改”解决冲突：改动的保留，另一项顺延到其他输入。 */
export function assignInput(current: InputBindings, change: Partial<InputBindings>): InputBindings {
  if (change.zoom !== undefined) {
    const zoom = change.zoom
    const swap =
      current.switch === zoom
        ? (INPUT_ORDER.find((item) => item !== zoom) ?? 'arrows')
        : current.switch
    return { zoom, switch: swap }
  }
  if (change.switch !== undefined) {
    const swap = change.switch
    const zoom =
      current.zoom === swap
        ? (INPUT_ORDER.find((item) => item !== swap) ?? 'arrows')
        : current.zoom
    return { zoom, switch: swap }
  }
  return current
}
