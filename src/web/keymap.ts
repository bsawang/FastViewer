export interface KeyContext {
  fullscreen: boolean
  editing: boolean
  viewerOpen: boolean
  video: boolean
  shift: boolean
  /** 图片模式下上下键是否用于切换上一张 / 下一张。 */
  arrowSwitch?: boolean
}
export type KeyAction =
  | 'none'
  | 'exit-fullscreen'
  | 'toggle-fullscreen'
  | 'toggle-detail'
  | 'prev'
  | 'next'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-fit'
  | 'zoom-actual'
  | 'toggle-play'
  | 'seek-backward'
  | 'seek-forward'
  | 'volume-up'
  | 'volume-down'
  | 'toggle-mute'

export function resolveKeyAction(key: string, context: KeyContext): KeyAction {
  if (context.editing || !context.viewerOpen) return 'none'
  switch (key) {
    case ' ':
      return context.video ? 'toggle-play' : 'none'
    case 'Escape':
      return context.fullscreen ? 'exit-fullscreen' : 'none'
    case 'f':
    case 'F':
      return context.video ? 'none' : 'toggle-fullscreen'
    case 'i':
    case 'I':
      return 'toggle-detail'
    case 'ArrowLeft':
      return context.video && context.shift ? 'seek-backward' : 'prev'
    case 'ArrowRight':
      return context.video && context.shift ? 'seek-forward' : 'next'
    case 'ArrowUp':
      if (context.video) return 'volume-up'
      return context.arrowSwitch ? 'prev' : 'none'
    case 'ArrowDown':
      if (context.video) return 'volume-down'
      return context.arrowSwitch ? 'next' : 'none'
    case 'm':
    case 'M':
      return context.video ? 'toggle-mute' : 'none'
    case '+':
    case '=':
      return 'zoom-in'
    case '-':
    case '_':
      return 'zoom-out'
    case '0':
      return 'zoom-fit'
    case '1':
      return 'zoom-actual'
    default:
      return 'none'
  }
}
