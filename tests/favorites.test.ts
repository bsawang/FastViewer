import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ConfigStore, sanitizeConfig } from '../src/main/config'
import { CONFIG_DEFAULTS, FAVORITES_MAX } from '../src/shared/config'

const root = join(__dirname, '..')
const html = readFileSync(join(root, 'src/web/index.html'), 'utf8')
const css = readFileSync(join(root, 'src/web/app.css'), 'utf8')
const app = readFileSync(join(root, 'src/web/app.ts'), 'utf8')

function tempFile(): string {
  return join(mkdtempSync(join(tmpdir(), 'fv-fav-')), 'fastviewer-config.json')
}

describe('收藏文件夹配置', () => {
  it('默认无收藏', () => {
    expect(CONFIG_DEFAULTS.favorites).toEqual([])
    expect(sanitizeConfig({ version: 1 }).favorites).toEqual([])
  })

  it('丢弃非法路径并按大小写不敏感去重', () => {
    const config = sanitizeConfig({
      version: 1,
      favorites: ['E:\\pics', 'e:\\PICS', 'work\\pics', '', '\\\\server\\share', 42, 'E:\\work'],
    })
    expect(config.favorites).toEqual(['E:\\pics', 'E:\\work'])
  })

  it('超出上限时保留最近的收藏', () => {
    const many = Array.from({ length: FAVORITES_MAX + 10 }, (_, index) => `E:\\fav${index}`)
    const favorites = sanitizeConfig({ version: 1, favorites: many }).favorites
    expect(favorites).toHaveLength(FAVORITES_MAX)
    expect(favorites[favorites.length - 1]).toBe(`E:\\fav${FAVORITES_MAX + 9}`)
    expect(favorites).not.toContain('E:\\fav0')
  })

  it('patch 落盘并可重新加载，未传时保留原值', () => {
    const file = tempFile()
    const store = new ConfigStore(file)
    store.patch({ favorites: ['E:\\pics', 'E:\\work'] })
    store.patch({ gridColumns: 6 })

    expect(store.get().favorites).toEqual(['E:\\pics', 'E:\\work'])
    expect(JSON.parse(readFileSync(file, 'utf8')).favorites).toEqual(['E:\\pics', 'E:\\work'])

    store.patch({ favorites: [] })
    expect(new ConfigStore(file).get().favorites).toEqual([])
  })

  it('坏数据不影响其他字段', () => {
    const file = tempFile()
    writeFileSync(file, JSON.stringify({ version: 1, favorites: 'E:\\pics', gridColumns: 5 }))
    const config = new ConfigStore(file).get()
    expect(config.favorites).toEqual([])
    expect(config.gridColumns).toBe(5)
  })
})

describe('收藏界面', () => {
  it('面包屑右侧提供收藏下拉框', () => {
    const bar = html.slice(html.indexOf('<header id="crumbs"'), html.indexOf('<div id="toolbar"'))
    expect(bar).toContain('id="fav-button"')
    expect(bar).toContain('id="fav-menu"')
    expect(bar).toContain('aria-haspopup="true"')
    expect(css).toContain('.fv-fav-menu')
    expect(css).toContain('right: var(--gap-4)')
  })

  it('下拉框不被筛选栏遮挡', () => {
    const pick = (selector: string): string => {
      const start = css.indexOf(`${selector} {`)
      return start < 0 ? '' : css.slice(start, css.indexOf('}', start))
    }
    const z = (selector: string): number => Number(/z-index:\s*(\d+)/.exec(pick(selector))?.[1] ?? 0)
    expect(z('.fv-crumbs')).toBeGreaterThan(z('.fv-toolbar'))
  })

  it('文件夹右键可添加或移除收藏', () => {
    expect(app).toContain('添加到收藏')
    expect(app).toContain('从收藏移除')
    expect(app).toContain('toggleFavorites')
    expect(app).toContain("entry.kind === 'dir'")
  })

  it('下拉框列出收藏并可跳转', () => {
    expect(app).toContain('function renderFavorites')
    expect(app).toContain('function bindFavorites')
    expect(app).toContain('applyFavorites')
    expect(app).toContain("closeFavorites()")
  })
})
