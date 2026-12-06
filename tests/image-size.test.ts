import { describe, expect, it } from 'vitest'
import { parseImageHead } from '../src/main/image-size'

function png(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(24)
  buffer.writeUInt32BE(0x89504e47, 0)
  buffer.writeUInt32BE(0x0d0a1a0a, 4)
  buffer.write('IHDR', 12, 'latin1')
  buffer.writeUInt32BE(width, 16)
  buffer.writeUInt32BE(height, 20)
  return buffer
}

function gif(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(13)
  buffer.write('GIF89a', 0, 'latin1')
  buffer.writeUInt16LE(width, 6)
  buffer.writeUInt16LE(height, 8)
  return buffer
}

function bmp(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(30)
  buffer.write('BM', 0, 'latin1')
  buffer.writeInt32LE(width, 18)
  buffer.writeInt32LE(height, 22)
  return buffer
}

function jpeg(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(24)
  buffer[0] = 0xff
  buffer[1] = 0xd8
  buffer[2] = 0xff
  buffer[3] = 0xe0
  buffer.writeUInt16BE(4, 4)
  buffer[8] = 0xff
  buffer[9] = 0xc0
  buffer.writeUInt16BE(0x11, 10)
  buffer[12] = 0x08
  buffer.writeUInt16BE(height, 13)
  buffer.writeUInt16BE(width, 15)
  return buffer
}

function webp(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(30)
  buffer.write('RIFF', 0, 'latin1')
  buffer.write('WEBP', 8, 'latin1')
  buffer.write('VP8X', 12, 'latin1')
  buffer.writeUIntLE(width - 1, 24, 3)
  buffer.writeUIntLE(height - 1, 27, 3)
  return buffer
}

function ico(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(22)
  buffer.writeUInt16LE(1, 2)
  buffer.writeUInt16LE(1, 4)
  buffer[6] = width
  buffer[7] = height
  return buffer
}

function avif(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(40)
  buffer.write('ftyp', 4, 'latin1')
  buffer.write('ispe', 20, 'latin1')
  buffer.writeUInt32BE(width, 28)
  buffer.writeUInt32BE(height, 32)
  return buffer
}

describe('parseImageHead', () => {
  it('解析常见位图格式的头信息', () => {
    expect(parseImageHead(png(1920, 1080))).toEqual({ width: 1920, height: 1080 })
    expect(parseImageHead(gif(320, 240))).toEqual({ width: 320, height: 240 })
    expect(parseImageHead(bmp(800, 600))).toEqual({ width: 800, height: 600 })
    expect(parseImageHead(jpeg(4032, 3024))).toEqual({ width: 4032, height: 3024 })
    expect(parseImageHead(webp(1280, 720))).toEqual({ width: 1280, height: 720 })
    expect(parseImageHead(ico(32, 32))).toEqual({ width: 32, height: 32 })
    expect(parseImageHead(avif(1080, 1350))).toEqual({ width: 1080, height: 1350 })
  })

  it('ICO 尺寸 0 按 256 处理', () => {
    expect(parseImageHead(ico(0, 0))).toEqual({ width: 256, height: 256 })
  })

  it('解析 SVG 的 width/height 或 viewBox', () => {
    const sized = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="240px" height="120px"></svg>')
    expect(parseImageHead(sized)).toEqual({ width: 240, height: 120 })
    const viewBox = Buffer.from('<svg viewBox="0 0 48 96"><rect /></svg>')
    expect(parseImageHead(viewBox)).toEqual({ width: 48, height: 96 })
  })

  it('无法识别或尺寸为 0 时返回 null', () => {
    expect(parseImageHead(Buffer.from('not an image'))).toBeNull()
    expect(parseImageHead(png(0, 1080))).toBeNull()
    expect(parseImageHead(Buffer.alloc(0))).toBeNull()
  })
})
