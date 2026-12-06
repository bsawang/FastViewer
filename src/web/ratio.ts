export interface RatioBucket {
  key: string
  label: string
  ratio: number
}

/** 常见画面比例，容差 4%（例如 16:9 允许接近 1.71~1.85 的截图）。 */
export const RATIO_TOLERANCE = 0.04

export const RATIO_BUCKETS: RatioBucket[] = [
  { key: '1:1', label: '1:1 方形', ratio: 1 },
  { key: '4:3', label: '4:3 横向', ratio: 4 / 3 },
  { key: '3:2', label: '3:2 横向', ratio: 3 / 2 },
  { key: '16:9', label: '16:9 宽屏', ratio: 16 / 9 },
  { key: '3:4', label: '3:4 竖向', ratio: 3 / 4 },
  { key: '2:3', label: '2:3 竖向', ratio: 2 / 3 },
  { key: '9:16', label: '9:16 竖屏', ratio: 9 / 16 },
]

/**
 * 尺寸命中所选比例之一即通过；未选择任何比例时全部通过。
 * 宽高未知（读取失败、格式不受支持）时同样通过，避免把文件误藏起来。
 */
export function matchesRatio(
  width: number,
  height: number,
  keys: ReadonlySet<string>,
): boolean {
  if (keys.size === 0) return true
  if (!(width > 0) || !(height > 0)) return true
  const ratio = width / height
  return RATIO_BUCKETS.some(
    (bucket) =>
      keys.has(bucket.key) && Math.abs(ratio - bucket.ratio) / bucket.ratio <= RATIO_TOLERANCE,
  )
}

/** 用于提示当前命中的比例名，尺寸未知或未命中时返回 null。 */
export function ratioLabel(width: number, height: number): string | null {
  if (!(width > 0) || !(height > 0)) return null
  const ratio = width / height
  const bucket = RATIO_BUCKETS.find(
    (item) => Math.abs(ratio - item.ratio) / item.ratio <= RATIO_TOLERANCE,
  )
  return bucket?.label ?? null
}
