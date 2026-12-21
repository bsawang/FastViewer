/** 图块名称显示上限：除扩展名外最多保留的字数。 */
export const TILE_NAME_LIMIT = 40

/**
 * 图墙里的文件名缩写：名字（不含扩展名）超过上限时截断并补「…」，
 * 扩展名始终保留在末尾，避免长名字把图块挤满。
 */
export function tileDisplayName(name: string, limit = TILE_NAME_LIMIT): string {
  if (name.length <= limit) return name
  const dot = name.lastIndexOf('.')
  const hasExt = dot > 0 && dot < name.length - 1
  const base = hasExt ? name.slice(0, dot) : name
  const ext = hasExt ? name.slice(dot) : ''
  if (base.length <= limit) return name
  return `${base.slice(0, limit)}…${ext}`
}
