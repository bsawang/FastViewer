import type { ConfigPatch } from './config'
import { CONFIG_DEFAULTS } from './config'

export type ResetKind = 'layout' | 'prefs'

export function resetLayoutPatch(): ConfigPatch {
  return {
    gridColumns: CONFIG_DEFAULTS.gridColumns,
    detailOpen: CONFIG_DEFAULTS.detailOpen,
    splitRatio: CONFIG_DEFAULTS.splitRatio,
    thumbFit: CONFIG_DEFAULTS.thumbFit,
  }
}

export function resetPrefsPatch(): ConfigPatch {
  return {
    lastFolder: null,
    sort: { ...CONFIG_DEFAULTS.sort },
    gridColumns: CONFIG_DEFAULTS.gridColumns,
    detailOpen: CONFIG_DEFAULTS.detailOpen,
    splitRatio: CONFIG_DEFAULTS.splitRatio,
    thumbFit: CONFIG_DEFAULTS.thumbFit,
    closeAction: CONFIG_DEFAULTS.closeAction,
    theme: CONFIG_DEFAULTS.theme,
    favorites: [],
    viewerInput: { ...CONFIG_DEFAULTS.viewerInput },
    fullscreenInput: { ...CONFIG_DEFAULTS.fullscreenInput },
    window: null,
  }
}

export function resetPatch(kind: ResetKind): ConfigPatch {
  return kind === 'layout' ? resetLayoutPatch() : resetPrefsPatch()
}
