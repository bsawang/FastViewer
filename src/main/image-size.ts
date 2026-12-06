import { closeSync, openSync, readSync, statSync } from 'node:fs'

export interface ImageSize {
  width: number
  height: number
}

const HEAD_BYTES = 128 * 1024
const CACHE_LIMIT = 4000
const cache = new Map<string, { mtimeMs: number; size: ImageSize | null }>()

function head(path: string): Buffer {
  const fd = openSync(path, 'r')
  try {
    const buffer = Buffer.alloc(HEAD_BYTES)
    const read = readSync(fd, buffer, 0, HEAD_BYTES, 0)
    return buffer.subarray(0, read)
  } finally {
    closeSync(fd)
  }
}

function png(buf: Buffer): ImageSize | null {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

function gif(buf: Buffer): ImageSize | null {
  if (buf.length < 10 || buf.toString('latin1', 0, 3) !== 'GIF') return null
  return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) }
}

function jpeg(buf: Buffer): ImageSize | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let offset = 2
  while (offset + 9 <= buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1
      continue
    }
    const marker = buf[offset + 1] ?? 0
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) {
      offset += marker === 0xff ? 1 : 2
      continue
    }
    if (marker === 0xda || marker === 0xd9) return null
    const length = buf.readUInt16BE(offset + 2)
    if (length < 2) return null
    const isSof =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isSof) {
      return { width: buf.readUInt16BE(offset + 7), height: buf.readUInt16BE(offset + 5) }
    }
    offset += 2 + length
  }
  return null
}

function webp(buf: Buffer): ImageSize | null {
  if (buf.length < 30) return null
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP') return null
  const chunk = buf.toString('latin1', 12, 16)
  if (chunk === 'VP8X') {
    return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) }
  }
  if (chunk === 'VP8 ') {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff }
  }
  if (chunk === 'VP8L' && buf[20] === 0x2f) {
    const bits = buf.readUInt32LE(21)
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
  }
  return null
}

function bmp(buf: Buffer): ImageSize | null {
  if (buf.length < 26 || buf.toString('latin1', 0, 2) !== 'BM') return null
  return { width: Math.abs(buf.readInt32LE(18)), height: Math.abs(buf.readInt32LE(22)) }
}

function ico(buf: Buffer): ImageSize | null {
  if (buf.length < 8 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null
  return { width: buf[6] || 256, height: buf[7] || 256 }
}

function avif(buf: Buffer): ImageSize | null {
  if (buf.length < 8 || buf.toString('latin1', 4, 8) !== 'ftyp') return null
  const index = buf.indexOf('ispe', 0, 'latin1')
  if (index < 0 || index + 16 > buf.length) return null
  return { width: buf.readUInt32BE(index + 8), height: buf.readUInt32BE(index + 12) }
}

function svg(buf: Buffer): ImageSize | null {
  const text = buf.toString('utf8', 0, Math.min(buf.length, 16 * 1024))
  const tag = /<svg[^>]*>/i.exec(text)?.[0]
  if (!tag) return null
  const width = /\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(tag)
  const height = /\bheight\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(tag)
  if (width && height) {
    const w = Number(width[1])
    const h = Number(height[1])
    if (w > 0 && h > 0) return { width: Math.round(w), height: Math.round(h) }
  }
  const viewBox = /\bviewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag)
  if (!viewBox) return null
  const w = Number(viewBox[1])
  const h = Number(viewBox[2])
  return w > 0 && h > 0 ? { width: Math.round(w), height: Math.round(h) } : null
}

/** 只解析文件头，不整图解码，用于筛选时快速取尺寸。 */
export function parseImageHead(buf: Buffer): ImageSize | null {
  const size =
    png(buf) ?? gif(buf) ?? jpeg(buf) ?? webp(buf) ?? bmp(buf) ?? ico(buf) ?? avif(buf) ?? svg(buf)
  if (!size) return null
  if (size.width <= 0 || size.height <= 0) return null
  return size
}

export function imageSize(path: string): ImageSize | null {
  let mtimeMs = 0
  try {
    mtimeMs = statSync(path).mtimeMs
  } catch {
    return null
  }
  const cached = cache.get(path)
  if (cached && cached.mtimeMs === mtimeMs) return cached.size
  let size: ImageSize | null = null
  try {
    size = parseImageHead(head(path))
  } catch {
    size = null
  }
  cache.delete(path)
  cache.set(path, { mtimeMs, size })
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next()
    if (oldest.done) break
    cache.delete(oldest.value)
  }
  return size
}

export function imageSizes(paths: string[]): Array<ImageSize & { path: string }> {
  const result: Array<ImageSize & { path: string }> = []
  for (const path of paths) {
    const size = imageSize(path)
    if (size) result.push({ path, ...size })
  }
  return result
}
