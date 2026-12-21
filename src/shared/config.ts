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
export type SwitchBinding = 'wheel' | 'ctrl-wheel' | 'arrows'
/** 缩略图填充方式：填充铺满容器，自适应保持比例完整显示。 */
export type ThumbFit = 'cover' | 'contain'
/** 点击窗口关闭按钮的动作：退出程序或最小化。 */
export type CloseAction = 'quit' | 'minimize'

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
  thumbFit: ThumbFit
  closeAction: CloseAction
  theme: ThemeName
  favorites: string[]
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
  thumbFit?: ThumbFit
  closeAction?: CloseAction
  theme?: ThemeName
  favorites?: string[]
  viewerInput?: Partial<InputBindings>
  fullscreenInput?: Partial<InputBindings>
  window?: WindowPlacement | null
}

export const GRID_COLUMNS_MIN = 2
export const GRID_COLUMNS_MAX = 10
/** 收藏文件夹数量上限，超出后丢弃最早的记录。 */
export const FAVORITES_MAX = 50

export const INPUT_DEFAULTS: InputBindings = { zoom: 'ctrl-wheel', switch: 'wheel' }

export const CONFIG_DEFAULTS: AppConfig = {
  version: 1,
  lastFolder: null,
  sort: { key: 'name', order: 'asc' },
  gridColumns: 4,
  detailOpen: true,
  splitRatio: SPLIT_DEFAULT,
  thumbFit: 'cover',
  closeAction: 'quit',
  theme: DEFAULT_THEME,
  favorites: [],
  viewerInput: { ...INPUT_DEFAULTS },
  fullscreenInput: { ...INPUT_DEFAULTS },
  window: null,
}

const WHEEL_BINDINGS: ZoomBinding[] = ['ctrl-wheel', 'wheel']
const SWITCH_BINDINGS: SwitchBinding[] = ['ctrl-wheel', 'wheel', 'arrows']

export function isThumbFit(value: unknown): value is ThumbFit {
  return value === 'cover' || value === 'contain'
}

export function isCloseAction(value: unknown): value is CloseAction {
  return value === 'quit' || value === 'minimize'
}

/** 缩放只有两种滚轮方式，切换可再选上下键；滚轮不能同时被两者占用。 */
export function normalizeInput(input: InputBindings): InputBindings {
  if (input.zoom !== input.switch) return input
  const fallback = SWITCH_BINDINGS.find((item) => item !== input.zoom) ?? 'arrows'
  return { zoom: input.zoom, switch: fallback }
}

/** 按“谁刚被修改”解决冲突：改动的保留，另一项顺延到其他输入。 */
export function assignInput(current: InputBindings, change: Partial<InputBindings>): InputBindings {
  if (change.zoom !== undefined) {
    const zoom = change.zoom
    const swap =
      current.switch === zoom
        ? (SWITCH_BINDINGS.find((item) => item !== zoom) ?? 'arrows')
        : current.switch
    return { zoom, switch: swap }
  }
  if (change.switch !== undefined) {
    const swap = change.switch
    const zoom: ZoomBinding =
      current.zoom === swap ? (WHEEL_BINDINGS.find((item) => item !== swap) ?? 'wheel') : current.zoom
    return { zoom, switch: swap }
  }
  return current
}
