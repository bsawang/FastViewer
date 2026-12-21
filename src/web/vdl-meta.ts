import type { RangeSource } from './file-reader'
import { normalizeFields, readMetaFromRange } from '../../vendor/media-meta/src/index.js'

// 通用 VDLM 读取：容器定位与信封解析由 media-meta submodule 提供，
// 这里只把自描述字段表按 label/value/type/group 通用还原，不识别任何采集端 schema。

export interface VdlField {
  key: string
  label: string
  type: string
  group: string
  value: string | number | boolean | Array<string | number | boolean>
}

export interface VdlInfo {
  producer: string
  schema: string
  fields: VdlField[]
}

export interface VdlGroup {
  title: string
  rows: Array<[string, string]>
}

export async function readVdlMeta(reader: RangeSource): Promise<VdlInfo | null> {
  const hit = await readMetaFromRange(reader)
  if (!hit) return null
  const fields = normalizeFields(hit.data) as VdlField[]
  if (!fields.length) return null
  return {
    producer: typeof hit.data.producer === 'string' ? hit.data.producer : '',
    schema: typeof hit.data.schema === 'string' ? hit.data.schema : '',
    fields,
  }
}

function formatValue(field: VdlField): string {
  const raw = Array.isArray(field.value) ? field.value.map(String).join('、') : String(field.value)
  if (field.type === 'datetime') {
    const time = new Date(raw)
    if (!Number.isNaN(time.getTime())) return time.toLocaleString('zh-CN')
  }
  return raw
}

export function vdlGroups(info: VdlInfo): VdlGroup[] {
  const groups: VdlGroup[] = []
  const byTitle = new Map<string, VdlGroup>()
  for (const field of info.fields) {
    let group = byTitle.get(field.group)
    if (!group) {
      group = { title: field.group, rows: [] }
      byTitle.set(field.group, group)
      groups.push(group)
    }
    group.rows.push([field.label, formatValue(field)])
  }
  return groups.filter((group) => group.rows.length > 0)
}
