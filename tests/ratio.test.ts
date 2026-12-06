import { describe, expect, it } from 'vitest'
import { RATIO_BUCKETS, RATIO_TOLERANCE, matchesRatio, ratioLabel } from '../src/web/ratio'

describe('matchesRatio', () => {
  it('未选择比例时全部通过', () => {
    expect(matchesRatio(1920, 1080, new Set())).toBe(true)
  })

  it('命中常见横向与竖向比例', () => {
    expect(matchesRatio(1920, 1080, new Set(['16:9']))).toBe(true)
    expect(matchesRatio(1080, 1920, new Set(['9:16']))).toBe(true)
    expect(matchesRatio(1000, 1000, new Set(['1:1']))).toBe(true)
    expect(matchesRatio(4000, 3000, new Set(['4:3']))).toBe(true)
    expect(matchesRatio(3000, 2000, new Set(['3:2']))).toBe(true)
    expect(matchesRatio(1080, 1440, new Set(['3:4']))).toBe(true)
    expect(matchesRatio(1200, 1800, new Set(['2:3']))).toBe(true)
  })

  it('容差内视为命中，容差外不命中', () => {
    const width = Math.round(1920 * (1 + RATIO_TOLERANCE * 0.9))
    expect(matchesRatio(width, 1080, new Set(['16:9']))).toBe(true)
    expect(matchesRatio(1920, 1080, new Set(['4:3']))).toBe(false)
    expect(matchesRatio(1000, 1000, new Set(['16:9']))).toBe(false)
    expect(matchesRatio(1000, 1000, new Set(['9:16']))).toBe(false)
  })

  it('多选时命中任一即可', () => {
    expect(matchesRatio(1600, 1200, new Set(['16:9', '4:3']))).toBe(true)
    expect(matchesRatio(1600, 1200, new Set(['16:9', '9:16']))).toBe(false)
  })

  it('尺寸未知时保留，避免误藏', () => {
    expect(matchesRatio(0, 0, new Set(['16:9']))).toBe(true)
    expect(matchesRatio(100, 0, new Set(['16:9']))).toBe(true)
  })

  it('比例桶之间互不重叠', () => {
    for (const bucket of RATIO_BUCKETS) {
      const hit = RATIO_BUCKETS.filter(
        (item) => Math.abs(item.ratio - bucket.ratio) / bucket.ratio <= RATIO_TOLERANCE,
      )
      expect(hit).toHaveLength(1)
    }
  })
})

describe('ratioLabel', () => {
  it('命中的比例给出中文标签', () => {
    expect(ratioLabel(1920, 1080)).toBe('16:9 宽屏')
    expect(ratioLabel(1080, 1920)).toBe('9:16 竖屏')
  })

  it('尺寸未知或无对应比例时返回 null', () => {
    expect(ratioLabel(0, 0)).toBeNull()
    expect(ratioLabel(1000, 800)).toBeNull()
  })
})
