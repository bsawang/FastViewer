import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  CONFIG_DEFAULTS,
  FAVORITES_MAX,
  GRID_COLUMNS_MAX,
  GRID_COLUMNS_MIN,
  INPUT_DEFAULTS,
  assignInput,
  isCloseAction,
  isThumbFit,
  normalizeInput,
  type AppConfig,
  type ConfigPatch,
  type InputBindings,
  type SwitchBinding,
  type WindowPlacement,
  type ZoomBinding,
} from '../shared/config'
import { SPLIT_MAX, SPLIT_MIN } from '../shared/split'
import { DEFAULT_THEME, isThemeName } from '../shared/theme'
import { checkAbsolutePath } from './path-guard'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cleanZoom(value: unknown): ZoomBinding {
  return value === 'wheel' ? 'wheel' : 'ctrl-wheel'
}

function cleanSwitch(value: unknown): SwitchBinding {
  if (value === 'wheel' || value === 'ctrl-wheel' || value === 'arrows') return value
  return 'wheel'
}

function cleanInput(value: unknown): InputBindings {
  if (!isRecord(value)) return { ...INPUT_DEFAULTS }
  return normalizeInput({ zoom: cleanZoom(value.zoom), switch: cleanSwitch(value.switch) })
}

function copy(config: AppConfig): AppConfig {
  return {
    ...config,
    sort: { ...config.sort },
    favorites: [...config.favorites],
    viewerInput: { ...config.viewerInput },
    fullscreenInput: { ...config.fullscreenInput },
    window: config.window ? { ...config.window } : null,
  }
}

function cleanColumns(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return CONFIG_DEFAULTS.gridColumns
  return Math.min(GRID_COLUMNS_MAX, Math.max(GRID_COLUMNS_MIN, Math.round(value)))
}

function cleanSplitRatio(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return CONFIG_DEFAULTS.splitRatio
  return Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, value))
}

function cleanFolder(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const checked = checkAbsolutePath(value)
  return checked.ok ? checked.path : null
}

/** 收藏夹只保留合法的盘符绝对路径，按 Windows 大小写不敏感去重并限制数量。 */
function cleanFavorites(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const paths: string[] = []
  for (const item of value) {
    const path = cleanFolder(item)
    if (!path) continue
    const key = path.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    paths.push(path)
  }
  return paths.slice(-FAVORITES_MAX)
}

function cleanWindow(value: unknown): WindowPlacement | null {
  if (!isRecord(value)) return null
  const { x, y, width, height } = value
  const numbers = [x, y, width, height]
  if (!numbers.every((field) => typeof field === 'number' && Number.isFinite(field))) return null
  if ((width as number) <= 0 || (height as number) <= 0) return null
  return {
    x: Math.round(x as number),
    y: Math.round(y as number),
    width: Math.round(width as number),
    height: Math.round(height as number),
    maximized: typeof value.maximized === 'boolean' ? value.maximized : false,
  }
}

export function sanitizeConfig(raw: unknown): AppConfig {
  if (!isRecord(raw) || raw.version !== 1) return copy(CONFIG_DEFAULTS)

  const sort = isRecord(raw.sort) ? raw.sort : {}
  const key = sort.key === 'mtime' || sort.key === 'size' ? sort.key : 'name'
  const order = sort.order === 'desc' ? 'desc' : 'asc'

  return {
    version: 1,
    lastFolder: cleanFolder(raw.lastFolder),
    sort: { key, order },
    gridColumns: cleanColumns(raw.gridColumns),
    detailOpen: typeof raw.detailOpen === 'boolean' ? raw.detailOpen : true,
    splitRatio: cleanSplitRatio(raw.splitRatio),
    thumbFit: isThumbFit(raw.thumbFit) ? raw.thumbFit : CONFIG_DEFAULTS.thumbFit,
    closeAction: isCloseAction(raw.closeAction) ? raw.closeAction : CONFIG_DEFAULTS.closeAction,
    theme: isThemeName(raw.theme) ? raw.theme : DEFAULT_THEME,
    favorites: cleanFavorites(raw.favorites),
    viewerInput: cleanInput(raw.viewerInput),
    fullscreenInput: cleanInput(raw.fullscreenInput),
    window: cleanWindow(raw.window),
  }
}

export class ConfigStore {
  private readonly filePath: string
  private cache: AppConfig | null = null

  constructor(
    filePath: string,
    private readonly warn: (message: string) => void = () => {},
  ) {
    this.filePath = filePath
  }

  get(): AppConfig {
    if (!this.cache) this.cache = this.read()
    return copy(this.cache)
  }

  patch(patch: ConfigPatch): AppConfig {
    if (typeof patch !== 'object' || patch === null) return this.get()
    const current = this.get()
    const merged = {
      ...current,
      lastFolder: patch.lastFolder === undefined ? current.lastFolder : patch.lastFolder,
      sort: patch.sort ? { ...current.sort, ...patch.sort } : current.sort,
      gridColumns: patch.gridColumns === undefined ? current.gridColumns : patch.gridColumns,
      detailOpen: patch.detailOpen === undefined ? current.detailOpen : patch.detailOpen,
      splitRatio: patch.splitRatio === undefined ? current.splitRatio : patch.splitRatio,
      thumbFit: patch.thumbFit === undefined ? current.thumbFit : patch.thumbFit,
      closeAction: patch.closeAction === undefined ? current.closeAction : patch.closeAction,
      theme: patch.theme === undefined ? current.theme : patch.theme,
      favorites: patch.favorites === undefined ? current.favorites : patch.favorites,
      viewerInput:
        patch.viewerInput === undefined
          ? current.viewerInput
          : assignInput(current.viewerInput, patch.viewerInput),
      fullscreenInput:
        patch.fullscreenInput === undefined
          ? current.fullscreenInput
          : assignInput(current.fullscreenInput, patch.fullscreenInput),
      window: patch.window === undefined ? current.window : patch.window,
    }
    const next = sanitizeConfig(merged)
    this.write(next)
    this.cache = next
    return copy(next)
  }

  private read(): AppConfig {
    try {
      return sanitizeConfig(JSON.parse(readFileSync(this.filePath, 'utf8')))
    } catch {
      return copy(CONFIG_DEFAULTS)
    }
  }

  private write(config: AppConfig): void {
    try {
      mkdirSync(dirname(this.filePath), { recursive: true })
      const temporary = `${this.filePath}.${process.pid}.tmp`
      writeFileSync(temporary, `${JSON.stringify(config, null, 2)}\n`)
      renameSync(temporary, this.filePath)
    } catch (error) {
      this.warn(`config write failed: ${String(error)}`)
    }
  }
}
