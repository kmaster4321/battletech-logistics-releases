import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import type { ColorSchemeId } from './types'

export const EMBLEM_FILE_BY_SCHEME: Record<Exclude<ColorSchemeId, 'default'>, string> = {
  diamondShark: 'diamond-shark.png',
  ghostBear: 'ghost-bear.png',
  jadeFalcon: 'jade-falcon.png',
  novaCat: 'nova-cat.png',
  seafox: 'seafox.png',
  widowmaker: 'widowmaker.png',
  wolf: 'wolf.png'
}

export const EMBLEM_FILENAMES = Object.values(EMBLEM_FILE_BY_SCHEME)
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const MAX_EMBLEM_BYTES = 5 * 1024 * 1024

export function emblemsDir(root: string): string {
  return path.join(root, 'emblems')
}

export function emblemPathForScheme(root: string, scheme: ColorSchemeId): string | null {
  if (scheme === 'default') return null
  const file = path.join(emblemsDir(root), EMBLEM_FILE_BY_SCHEME[scheme])
  return fs.existsSync(file) ? file : null
}

export function readEmblemDataUrl(root: string, scheme: ColorSchemeId): string | null {
  const file = emblemPathForScheme(root, scheme)
  if (!file) return null
  const bytes = fs.readFileSync(file)
  if (!isPng(bytes)) return null
  return `data:image/png;base64,${bytes.toString('base64')}`
}

export function isPng(bytes: Buffer): boolean {
  return bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)
}

export interface EmblemImportResult {
  ok: boolean
  imported: string[]
  errors: string[]
}

export function importEmblemSources(root: string, sources: string[]): EmblemImportResult {
  const found = new Map<string, Buffer>()
  const errors: string[] = []
  for (const source of sources) {
    try {
      collectFromPath(source, found, errors)
    } catch (error) {
      errors.push(`${path.basename(source)}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (found.size === 0) {
    return { ok: false, imported: [], errors: errors.length ? errors : ['No valid clan emblem PNGs were found.'] }
  }
  writeEmblemsAtomically(root, found)
  return { ok: errors.length === 0, imported: [...found.keys()], errors }
}

export function removeCustomEmblems(root: string): void {
  const dir = emblemsDir(root)
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true })
}

function collectFromPath(source: string, found: Map<string, Buffer>, errors: string[]): void {
  const stat = fs.statSync(source)
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(source)) collectFromPath(path.join(source, name), found, errors)
    return
  }
  const base = path.basename(source).toLowerCase()
  if (base.endsWith('.zip')) {
    for (const entry of readZipEntries(fs.readFileSync(source))) {
      acceptEmblem(path.basename(entry.name), entry.data, found, errors)
    }
    return
  }
  if (base.endsWith('.png')) {
    acceptEmblem(base, fs.readFileSync(source), found, errors)
    return
  }
  errors.push(`${path.basename(source)} is not a PNG, ZIP, or folder.`)
}

function acceptEmblem(filename: string, data: Buffer, found: Map<string, Buffer>, errors: string[]): void {
  const name = filename.toLowerCase()
  if (!EMBLEM_FILENAMES.includes(name)) {
    if (name.endsWith('.png')) errors.push(`${filename} is not a recognized clan emblem filename.`)
    return
  }
  if (data.length > MAX_EMBLEM_BYTES) {
    errors.push(`${filename} is larger than 5 MB.`)
    return
  }
  if (!isPng(data)) {
    errors.push(`${filename} is not a valid PNG.`)
    return
  }
  found.set(name, data)
}

function writeEmblemsAtomically(root: string, files: Map<string, Buffer>): void {
  const dir = emblemsDir(root)
  fs.mkdirSync(dir, { recursive: true })
  const tempDir = path.join(dir, `.import-${Date.now()}`)
  fs.mkdirSync(tempDir, { recursive: true })
  try {
    for (const [name, data] of files) {
      const tempFile = path.join(tempDir, name)
      fs.writeFileSync(tempFile, data)
      fs.renameSync(tempFile, path.join(dir, name))
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

function readZipEntries(buffer: Buffer): Array<{ name: string; data: Buffer }> {
  const entries: Array<{ name: string; data: Buffer }> = []
  let offset = 0
  while (offset + 30 <= buffer.length) {
    const signature = buffer.readUInt32LE(offset)
    if (signature !== 0x04034b50) break
    const method = buffer.readUInt16LE(offset + 8)
    const compressedSize = buffer.readUInt32LE(offset + 18)
    const nameLength = buffer.readUInt16LE(offset + 26)
    const extraLength = buffer.readUInt16LE(offset + 28)
    const name = buffer.subarray(offset + 30, offset + 30 + nameLength).toString('utf8')
    const dataStart = offset + 30 + nameLength + extraLength
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize)
    let data: Buffer
    if (method === 0) data = Buffer.from(compressed)
    else if (method === 8) data = zlib.inflateRawSync(compressed)
    else throw new Error(`Unsupported ZIP compression in ${name}.`)
    if (!name.endsWith('/')) entries.push({ name, data })
    offset = dataStart + compressedSize
  }
  return entries
}
