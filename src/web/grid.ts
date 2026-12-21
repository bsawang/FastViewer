import {
  GRID_GAP,
  GRID_PADDING,
  anchorScrollTop,
  clampColumns,
  computeMetrics,
  focusScrollTop,
  rowIndexAt,
  tilePosition,
  visibleRange,
  type GridMetrics,
} from './grid-math'
import { tileDisplayName } from './tile-name'

export interface GridItem {
  name: string
  path: string
  kind: 'dir' | 'image' | 'video'
  size: number
  mtimeMs: number
  ext?: string
}

export interface GridOptions {
  onOpen(index: number): void
  onDoubleClick?(index: number): void
  onContextMenu?(index: number, x: number, y: number): void
  onBlankContextMenu?(x: number, y: number): void
  onLoadMore?(): void
  getThumbnail?(item: GridItem, signal: AbortSignal): Promise<string | null>
}

const OVERSCAN_ROWS = 2
const LOAD_MORE_ROWS = 3

function fileUrl(path: string, mtimeMs: number): string {
  // 带上修改时间：文件被覆盖后 URL 变化，避免命中旧的 HTTP 缓存。
  return `/api/file?path=${encodeURIComponent(path)}&v=${mtimeMs}`
}

export class Grid {
  private el: HTMLElement | null = null
  private layer: HTMLDivElement | null = null
  private options: GridOptions = { onOpen: () => {} }
  private readonly tiles = new Map<number, HTMLElement>()
  private readonly pool: HTMLElement[] = []
  private readonly thumbAborts = new Map<HTMLElement, AbortController>()
  private items: GridItem[] = []
  private total = 0
  private columns = 4
  private metrics: GridMetrics = computeMetrics(0, this.columns, 0)
  private currentIndex = -1
  private readonly selected = new Set<number>()
  private frame = 0
  private observer: ResizeObserver | null = null

  mount(el: HTMLElement, options: GridOptions): void {
    this.el = el
    this.options = options
    this.layer = document.createElement('div')
    this.layer.className = 'fv-layer'
    el.append(this.layer)

    el.addEventListener('scroll', this.onScroll, { passive: true })
    el.addEventListener('contextmenu', (event) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('.fv-tile')) return
      event.preventDefault()
      this.clearSelection()
      this.options.onBlankContextMenu?.(event.clientX, event.clientY)
    })
    el.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('.fv-tile')) return
      this.clearSelection()
    })
    this.observer = new ResizeObserver(() => {
      if (!this.el || this.el.clientWidth === 0) return
      this.refreshLayout(true)
    })
    this.observer.observe(el)
    this.refreshLayout(false)
  }

  setEntries(entries: GridItem[], total: number, reset: boolean): void {
    if (reset) {
      this.items = entries.slice()
      this.currentIndex = -1
      this.selected.clear()
      if (this.el) this.el.scrollTop = 0
    } else {
      this.items = this.items.concat(entries)
    }
    this.total = total
    this.refreshLayout(false)
  }

  /**
   * 目录内容变化后原地刷新：按路径复用已有图块，尽量不重建缩略图，
   * 并保持滚动位置、当前项与多选状态。
   */
  refreshEntries(entries: GridItem[], total: number): void {
    if (!this.el || !this.layer) {
      this.items = entries.slice()
      this.total = total
      return
    }
    const scroller = this.el
    let anchorPath: string | null = null
    let anchorOffset = 0
    if (this.items.length > 0 && this.metrics.rows > 0) {
      const row = rowIndexAt(this.metrics.rowTops, scroller.scrollTop)
      const index = Math.min(this.items.length - 1, row * this.metrics.cols)
      anchorPath = this.items[index]?.path ?? null
      anchorOffset = scroller.scrollTop - (this.metrics.rowTops[row] ?? GRID_PADDING)
    }
    const currentPath = this.items[this.currentIndex]?.path ?? null
    const selectedPaths = new Set<string>()
    for (const index of this.selected) {
      const path = this.items[index]?.path
      if (path) selectedPaths.add(path)
    }

    const nodeByPath = new Map<string, HTMLElement>()
    for (const [index, node] of this.tiles) {
      const path = this.items[index]?.path
      if (path) nodeByPath.set(path, node)
    }
    this.tiles.clear()
    this.items = entries.slice()
    this.total = total

    const indexByPath = new Map<string, number>()
    for (const [index, item] of entries.entries()) {
      indexByPath.set(item.path, index)
      const node = nodeByPath.get(item.path)
      if (node) this.tiles.set(index, node)
    }
    for (const [path, node] of nodeByPath) {
      if (indexByPath.has(path)) continue
      this.cancelThumb(node)
      node.remove()
      this.pool.push(node)
    }

    this.currentIndex = currentPath ? indexByPath.get(currentPath) ?? -1 : -1
    this.selected.clear()
    for (const path of selectedPaths) {
      const index = indexByPath.get(path)
      if (index !== undefined) this.selected.add(index)
    }

    this.refreshLayout(false)
    if (anchorPath) {
      const index = indexByPath.get(anchorPath)
      if (index !== undefined) {
        scroller.scrollTop = anchorScrollTop(index, anchorOffset, this.metrics.cols, this.metrics)
        this.paint()
      }
    }
  }

  setColumns(columns: number): void {
    const next = clampColumns(columns)
    if (next === this.columns) return
    const anchor = this.captureAnchor()
    this.columns = next
    this.refreshLayout(false)
    if (anchor && this.el) {
      this.el.scrollTop = anchorScrollTop(anchor.index, anchor.offset, this.metrics.cols, this.metrics)
      this.paint()
    }
  }

  getColumns(): number {
    return this.columns
  }

  setCurrent(index: number): void {
    if (this.currentIndex !== index) {
      this.currentIndex = index
      for (const [tileIndex, node] of this.tiles) {
        node.classList.toggle('is-current', tileIndex === index)
      }
    }
    if (!this.el || index < 0) return
    const next = focusScrollTop(index, this.el.scrollTop, this.el.clientHeight, this.metrics)
    if (next === null) return
    this.el.scrollTop = next
    this.paint()
  }

  getSelectedIndices(): number[] {
    return [...this.selected].sort((a, b) => a - b)
  }

  selectOnly(index: number): void {
    if (this.selected.size === 1 && this.selected.has(index)) return
    this.selected.clear()
    if (index >= 0) this.selected.add(index)
    this.paintSelection()
  }

  clearSelection(): void {
    if (this.selected.size === 0) return
    this.selected.clear()
    this.paintSelection()
  }

  private toggleSelection(index: number): void {
    if (this.selected.has(index)) this.selected.delete(index)
    else this.selected.add(index)
    this.paintSelection()
  }

  private paintSelection(): void {
    for (const [index, node] of this.tiles) {
      node.classList.toggle('is-selected', this.selected.has(index))
    }
  }

  refreshLayout(preserveAnchor: boolean): void {
    if (!this.el || !this.layer) return
    const width = this.el.clientWidth
    if (width === 0) return

    const anchor = preserveAnchor ? this.captureAnchor() : null
    this.metrics = computeMetrics(width, this.columns, this.items.length)
    this.layer.style.height = `${this.metrics.totalH}px`

    if (anchor) {
      this.el.scrollTop = anchorScrollTop(anchor.index, anchor.offset, this.metrics.cols, this.metrics)
    }
    this.paint()
  }

  destroy(): void {
    this.observer?.disconnect()
    this.observer = null
    if (this.el) this.el.removeEventListener('scroll', this.onScroll)
    if (this.layer) this.layer.remove()
    for (const controller of this.thumbAborts.values()) controller.abort()
    this.thumbAborts.clear()
    this.tiles.clear()
    this.pool.length = 0
    this.el = null
    this.layer = null
  }

  private captureAnchor(): { index: number; offset: number } | null {
    if (!this.el || this.items.length === 0 || this.metrics.rows === 0) return null
    const scrollTop = this.el.scrollTop
    const row = rowIndexAt(this.metrics.rowTops, scrollTop)
    const index = Math.min(this.items.length - 1, row * this.metrics.cols)
    const offset = scrollTop - (this.metrics.rowTops[row] ?? GRID_PADDING)
    return { index, offset }
  }

  private readonly onScroll = (): void => {
    if (this.frame !== 0) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.paint()
    })
  }

  private paint(): void {
    if (!this.el || !this.layer) return
    const range = visibleRange(
      this.el.scrollTop,
      this.el.clientHeight,
      this.metrics,
      this.items.length,
      OVERSCAN_ROWS,
    )

    for (const [index, node] of this.tiles) {
      if (index < range.start || index >= range.end) {
        this.tiles.delete(index)
        this.cancelThumb(node)
        node.remove()
        this.pool.push(node)
      }
    }

    for (let index = range.start; index < range.end; index += 1) {
      const item = this.items[index]
      if (!item) continue
      let node = this.tiles.get(index)
      if (!node) {
        node = this.pool.pop() ?? this.createTile()
        this.tiles.set(index, node)
        this.layer.append(node)
      }
      this.updateTile(node, item, index)
    }

    const loadedRows = Math.ceil(this.items.length / this.metrics.cols)
    if (
      this.items.length < this.total &&
      range.end > (loadedRows - LOAD_MORE_ROWS) * this.metrics.cols
    ) {
      this.options.onLoadMore?.()
    }
  }

  private createTile(): HTMLElement {
    const node = document.createElement('div')
    node.className = 'fv-tile'

    const media = document.createElement('div')
    media.className = 'fv-media'

    const folder = document.createElement('div')
    folder.className = 'fv-folder'
    folder.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.2c.7 0 1.3.3 1.8.8l1.1 1.2h6.9A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" /></svg>'

    const img = document.createElement('img')
    img.className = 'fv-thumb'
    img.decoding = 'async'
    img.alt = ''
    img.addEventListener('error', () => {
      if (!img.getAttribute('src') || img.dataset.url !== img.src) return
      node.classList.add('fv-tile--error')
    })
    img.addEventListener('load', () => {
      if (img.dataset.url === img.src) {
        node.classList.remove('fv-tile--error')
        node.classList.add('fv-tile--loaded')
      }
    })

    const mark = document.createElement('div')
    mark.className = 'fv-video-mark'
    mark.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>'

    const name = document.createElement('span')
    name.className = 'fv-name'

    media.append(folder, img, mark)
    node.append(media, name)
    node.addEventListener('click', (event) => {
      const index = Number(node.dataset.index)
      if (!Number.isInteger(index)) return
      if (event.ctrlKey || event.metaKey) {
        this.toggleSelection(index)
        return
      }
      this.clearSelection()
      this.options.onOpen(index)
    })
    node.addEventListener('dblclick', () => {
      const index = Number(node.dataset.index)
      if (Number.isInteger(index)) this.options.onDoubleClick?.(index)
    })
    node.addEventListener('contextmenu', (event) => {
      event.preventDefault()
      const index = Number(node.dataset.index)
      if (Number.isInteger(index)) {
        this.options.onContextMenu?.(index, event.clientX, event.clientY)
      }
    })
    return node
  }

  private updateTile(node: HTMLElement, item: GridItem, index: number): void {
    const size = this.metrics.tileSize
    const { left, top } = tilePosition(index, this.metrics.cols, this.metrics)
    const row = Math.floor(index / this.metrics.cols)
    const height = (this.metrics.rowHeights[row] ?? size + GRID_GAP) - GRID_GAP
    node.dataset.index = String(index)
    node.dataset.kind = item.kind
    node.classList.toggle('is-current', index === this.currentIndex)
    node.classList.toggle('is-selected', this.selected.has(index))
    node.style.left = `${left}px`
    node.style.top = `${top}px`
    node.style.width = `${size}px`
    node.style.height = `${height}px`

    const img = node.querySelector<HTMLImageElement>('.fv-thumb')
    const name = node.querySelector<HTMLElement>('.fv-name')
    if (name) {
      name.textContent = tileDisplayName(item.name)
      name.title = item.name
    }
    if (!img) return

    if (item.kind === 'dir') {
      this.cancelThumb(node)
      img.removeAttribute('src')
      img.dataset.url = ''
      node.classList.remove('fv-tile--error', 'fv-tile--loaded')
      return
    }

    const key = `${item.kind}:${item.path}:${item.mtimeMs}`
    if (node.dataset.thumbKey === key) return
    this.cancelThumb(node)
    node.dataset.thumbKey = key
    node.classList.remove('fv-tile--error', 'fv-tile--loaded')
    img.removeAttribute('src')
    img.dataset.url = ''

    const provider = this.options.getThumbnail
    if (!provider) {
      this.setThumb(img, fileUrl(item.path, item.mtimeMs))
      return
    }

    const controller = new AbortController()
    this.thumbAborts.set(node, controller)
    void provider(item, controller.signal).then((url) => {
      if (controller.signal.aborted || node.dataset.thumbKey !== key) return
      if (url) {
        this.setThumb(img, url)
        return
      }
      // 缩略图生成失败：图片回退原图，视频保留下方占位与播放标记。
      if (item.kind === 'image') this.setThumb(img, fileUrl(item.path, item.mtimeMs))
    })
  }

  private setThumb(img: HTMLImageElement, url: string, attempt = 0): void {
    // 文件可能仍在写入：失败后短暂延时用带随机参数的地址重试，绕过可能缓存的坏响应。
    const absolute = new URL(url, location.href).href
    img.dataset.url = absolute
    img.onerror = () => {
      if (img.dataset.url !== absolute || attempt >= 2) return
      window.setTimeout(() => {
        if (img.dataset.url !== absolute) return
        this.setThumb(img, `${url}&r=${attempt + 1}`, attempt + 1)
      }, 600 * (attempt + 1))
    }
    img.src = url
  }

  private cancelThumb(node: HTMLElement): void {
    const controller = this.thumbAborts.get(node)
    if (controller) {
      controller.abort()
      this.thumbAborts.delete(node)
    }
    node.dataset.thumbKey = ''
  }
}
