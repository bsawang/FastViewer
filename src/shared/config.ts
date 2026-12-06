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

export type ZoomBinding = 'wheel' | 'ctrl-wheel'
export type SwitchBinding = 'wheel' | 'arrows'

export interface InputBindings {
  zoom: ZoomBinding
  switch: SwitchBinding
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

/** 滚轮只能承担一种操作：缩放优先，切换自动改为上下键。 */
export function normalizeInput(input: InputBindings): InputBindings {
  if (input.zoom === 'wheel' && input.switch === 'wheel') {
    return { zoom: 'wheel', switch: 'arrows' }
  }
  return input
}
