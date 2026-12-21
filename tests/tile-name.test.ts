import { describe, expect, it } from 'vitest'
import { TILE_NAME_LIMIT, tileDisplayName } from '../src/web/tile-name'

describe('图块文件名缩写', () => {
  it('短名字原样显示', () => {
    expect(tileDisplayName('照片.jpg')).toBe('照片.jpg')
  })

  it('除扩展名外超过 40 字时截断并保留扩展名', () => {
    const base = 'a'.repeat(TILE_NAME_LIMIT + 15)
    const shown = tileDisplayName(`${base}.jpeg`)
    expect(shown).toBe(`${base.slice(0, TILE_NAME_LIMIT)}….jpeg`)
    expect(shown.endsWith('.jpeg')).toBe(true)
    expect(shown.slice(0, -'.jpeg'.length - 1).length).toBe(TILE_NAME_LIMIT)
  })

  it('名字部分未超限、只因扩展名变长时不缩写', () => {
    const name = `${'b'.repeat(TILE_NAME_LIMIT)}.webp`
    expect(tileDisplayName(name)).toBe(name)
  })

  it('没有扩展名的长名字直接截断', () => {
    const name = 'c'.repeat(TILE_NAME_LIMIT + 5)
    expect(tileDisplayName(name)).toBe(`${'c'.repeat(TILE_NAME_LIMIT)}…`)
  })

  it('隐藏文件（点开头）不把点当作扩展名分隔', () => {
    const name = `.${'d'.repeat(TILE_NAME_LIMIT + 3)}`
    expect(tileDisplayName(name)).toBe(`${`.${'d'.repeat(TILE_NAME_LIMIT - 1)}`}…`)
  })
})
