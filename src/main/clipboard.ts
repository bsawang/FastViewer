import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const TIMEOUT = 15000

export type ClipboardMode = 'copy' | 'cut'

export interface FileClipboard {
  paths: string[]
  mode: ClipboardMode
}

export interface ClipboardAdapter {
  write(paths: string[], mode: ClipboardMode): Promise<void>
  read(): Promise<FileClipboard>
  clear(): Promise<void>
}

async function powershell(script: string): Promise<string> {
  const { stdout } = await run(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-STA', '-Command', script],
    { windowsHide: true, timeout: TIMEOUT },
  )
  return stdout.trim()
}

function normalize(raw: unknown): FileClipboard {
  if (typeof raw !== 'object' || raw === null) return { paths: [], mode: 'copy' }
  const record = raw as { paths?: unknown; mode?: unknown }
  const list = Array.isArray(record.paths)
    ? record.paths
    : typeof record.paths === 'string'
      ? [record.paths]
      : []
  return {
    paths: list.filter((item): item is string => typeof item === 'string' && item.length > 0),
    mode: record.mode === 'cut' ? 'cut' : 'copy',
  }
}

/** 用 Windows 文件剪贴板（CF_HDROP + Preferred DropEffect），可与资源管理器互通。 */
const systemAdapter: ClipboardAdapter = {
  async write(paths, mode) {
    const payload = Buffer.from(JSON.stringify(paths), 'utf8').toString('base64')
    const effect = mode === 'cut' ? 2 : 1
    await powershell(`
Add-Type -AssemblyName System.Windows.Forms
$paths = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${payload}')) | ConvertFrom-Json
$data = New-Object System.Windows.Forms.DataObject
$data.SetData([System.Windows.Forms.DataFormats]::FileDrop, [string[]]$paths)
$stream = New-Object System.IO.MemoryStream
$bytes = [System.BitConverter]::GetBytes([int]${effect})
$stream.Write($bytes, 0, 4)
$stream.Position = 0
$data.SetData('Preferred DropEffect', $stream)
[System.Windows.Forms.Clipboard]::SetDataObject($data, $true)
`)
  },

  async read() {
    try {
      const output = await powershell(`
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$result = @{ paths = @(); mode = 'copy' }
$data = [System.Windows.Forms.Clipboard]::GetDataObject()
if ($null -ne $data -and $data.GetDataPresent([System.Windows.Forms.DataFormats]::FileDrop)) {
  $result.paths = [string[]]$data.GetData([System.Windows.Forms.DataFormats]::FileDrop)
  $stream = $null
  if ($data.GetDataPresent('Preferred DropEffect')) { $stream = $data.GetData('Preferred DropEffect') }
  if ($stream -is [System.IO.MemoryStream]) {
    $buffer = New-Object byte[] 4
    $stream.Position = 0
    if ($stream.Read($buffer, 0, 4) -eq 4 -and (([System.BitConverter]::ToInt32($buffer, 0) -band 2) -eq 2)) {
      $result.mode = 'cut'
    }
  }
}
$result | ConvertTo-Json -Compress
`)
      return normalize(JSON.parse(output || '{}'))
    } catch {
      return { paths: [], mode: 'copy' }
    }
  },

  async clear() {
    try {
      await powershell(`
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Clipboard]::Clear()
`)
    } catch {
      // 清空失败不影响粘贴结果。
    }
  },
}

let adapter: ClipboardAdapter = systemAdapter

/** 测试注入内存剪贴板，避免碰系统剪贴板。 */
export function setClipboardAdapter(next: ClipboardAdapter): void {
  adapter = next
}

export function writeClipboardFiles(paths: string[], mode: ClipboardMode): Promise<void> {
  return adapter.write(paths, mode)
}

export function readClipboardFiles(): Promise<FileClipboard> {
  return adapter.read()
}

export function clearClipboardFiles(): Promise<void> {
  return adapter.clear()
}
