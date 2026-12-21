import { describe, expect, it } from 'vitest'
import type { RangeSource } from '../src/web/file-reader'
import { readVdlMeta, vdlGroups } from '../src/web/vdl-meta'

function readerOf(bytes: Uint8Array): RangeSource {
  return {
    size: bytes.length,
    async read(offset: number, length: number): Promise<Uint8Array> {
      const start = Math.max(0, Math.min(offset, bytes.length))
      const end = Math.min(bytes.length, start + Math.max(0, length))
      return bytes.slice(start, end)
    },
  }
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let pos = 0
  for (const part of parts) {
    out.set(part, pos)
    pos += part.length
  }
  return out
}

function u32be(value: number): Uint8Array {
  return new Uint8Array([(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255])
}

function u32le(value: number): Uint8Array {
  return new Uint8Array([value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255])
}

function u16be(value: number): Uint8Array {
  return new Uint8Array([(value >>> 8) & 255, value & 255])
}

function ascii(value: string): Uint8Array {
  return new TextEncoder().encode(value)
}

function envelope(payload: unknown, version = 1): Uint8Array {
  const json = ascii(JSON.stringify(payload))
  return concat(ascii('VDLM'), new Uint8Array([version, 0]), u32be(json.length), json)
}

const PAYLOAD = {
  producer: 'video-downloader',
  schema: 'vdl.work/1',
  fields: [
    { key: 'title', label: '标题', type: 'text', group: '作品', value: '完整标题' },
    { key: 'tags', label: '标签', type: 'list', group: '作品', value: ['#a', '#b'] },
    { key: 'url', label: '来源地址', type: 'url', group: '作品', value: 'https://example.com/v/1' },
    { key: 'downloadedAt', label: '下载时间', type: 'datetime', group: '下载', value: '2026-12-21T02:30:00.000Z' },
    { key: 'quality', label: '清晰度', type: 'mystery', group: '下载', value: '1080p' },
    { label: '', value: '缺标签' },
    { label: '非法值', value: { nested: true } },
    'not-object',
  ],
}

function makeJpeg(env: Uint8Array): Uint8Array {
  const app0 = concat(new Uint8Array([0xff, 0xe0]), u16be(6), ascii('JFIF\x00'))
  const app15 = concat(new Uint8Array([0xff, 0xef]), u16be(env.length + 2), env)
  return concat(new Uint8Array([0xff, 0xd8]), app0, app15, new Uint8Array([0xff, 0xda, 0, 4, 0, 0]), new Uint8Array([1, 2, 3, 0xff, 0xd9]))
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  return concat(u32be(data.length), ascii(type), data, new Uint8Array([0, 0, 0, 0]))
}

function makePng(env: Uint8Array): Uint8Array {
  return concat(
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', new Uint8Array(13)),
    chunk('IDAT', new Uint8Array([1, 2, 3])),
    chunk('vdLm', env),
    chunk('IEND', new Uint8Array(0)),
  )
}

function makeWebp(env: Uint8Array): Uint8Array {
  const vp8 = concat(ascii('VP8 '), u32le(3), new Uint8Array([1, 2, 3, 0]))
  const vdlm = concat(ascii('VDLM'), u32le(env.length), env, env.length % 2 ? new Uint8Array([0]) : new Uint8Array(0))
  const body = concat(ascii('WEBP'), vp8, vdlm)
  return concat(ascii('RIFF'), u32le(body.length), body)
}

const VDLM_UUID = new Uint8Array([
  0x56, 0x44, 0x4c, 0x4d, 0x4d, 0x45, 0x40, 0x01, 0x80, 0x00, 0x56, 0x44, 0x4c, 0x4d, 0x00, 0x01,
])

function box(type: string, payload: Uint8Array): Uint8Array {
  return concat(u32be(8 + payload.length), ascii(type), payload)
}

function makeMp4(env: Uint8Array): Uint8Array {
  const uuidPayload = concat(VDLM_UUID, env)
  return concat(box('ftyp', ascii('isom\x00\x00\x02\x00')), box('moov', new Uint8Array([1, 2])), box('mdat', new Uint8Array(64)), box('uuid', uuidPayload))
}

describe('readVdlMeta：通用容器读取', () => {
  it('JPEG APP15 读出字段表，跳过非法字段', async () => {
    const info = await readVdlMeta(readerOf(makeJpeg(envelope(PAYLOAD))))
    expect(info).not.toBeNull()
    expect(info?.producer).toBe('video-downloader')
    expect(info?.schema).toBe('vdl.work/1')
    expect(info?.fields.map((f) => f.label)).toEqual(['标题', '标签', '来源地址', '下载时间', '清晰度'])
    expect(info?.fields[4].type).toBe('mystery')
  })

  it('PNG vdLm chunk 可读', async () => {
    const info = await readVdlMeta(readerOf(makePng(envelope(PAYLOAD))))
    expect(info?.fields[0].value).toBe('完整标题')
  })

  it('WebP VDLM chunk 可读', async () => {
    const info = await readVdlMeta(readerOf(makeWebp(envelope(PAYLOAD))))
    expect(info?.fields[2].value).toBe('https://example.com/v/1')
  })

  it('ISOBMFF（MP4/AVIF）尾部 uuid box 可读', async () => {
    const info = await readVdlMeta(readerOf(makeMp4(envelope(PAYLOAD))))
    expect(info?.fields.map((f) => f.key)).toEqual(['title', 'tags', 'url', 'downloadedAt', 'quality'])
  })

  it('未知信封版本、损坏载荷、无 VDLM 的文件返回 null', async () => {
    expect(await readVdlMeta(readerOf(makeJpeg(envelope(PAYLOAD, 2))))).toBeNull()
    expect(await readVdlMeta(readerOf(makeJpeg(new Uint8Array([1, 2, 3]))))).toBeNull()
    expect(await readVdlMeta(readerOf(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])))).toBeNull()
  })

  it('只有空字段表时视为无信息', async () => {
    const env = envelope({ producer: 'x', fields: [{ label: '', value: 1 }] })
    expect(await readVdlMeta(readerOf(makePng(env)))).toBeNull()
  })
})

describe('vdlGroups：按采集端字段表通用分组渲染', () => {
  it('按 group 分组，list 用顿号拼接，datetime 转本地时间，未知 type 按文本', async () => {
    const info = await readVdlMeta(readerOf(makeJpeg(envelope(PAYLOAD))))
    const groups = vdlGroups(info!)
    expect(groups.map((g) => g.title)).toEqual(['作品', '下载'])
    expect(groups[0].rows).toEqual([
      ['标题', '完整标题'],
      ['标签', '#a、#b'],
      ['来源地址', 'https://example.com/v/1'],
    ])
    expect(groups[1].rows[0][0]).toBe('下载时间')
    expect(groups[1].rows[0][1]).not.toBe('2026-12-21T02:30:00.000Z')
    expect(groups[1].rows[1]).toEqual(['清晰度', '1080p'])
  })

  it('group 为空时归入无标题组', async () => {
    const env = envelope({ fields: [{ label: '备注', value: 'x' }] })
    const info = await readVdlMeta(readerOf(makeWebp(env)))
    expect(vdlGroups(info!)).toEqual([{ title: '', rows: [['备注', 'x']] }])
  })
})
