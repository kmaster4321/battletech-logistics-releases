import fs from 'fs'
import os from 'os'
import path from 'path'
import zlib from 'zlib'
import { afterEach, describe, expect, it } from 'vitest'
import { emblemPathForScheme, importEmblemSources, readEmblemDataUrl } from '../src/shared/emblems'

const dirs: string[] = []
function tempRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btlog-emblem-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function tinyPng(): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdrData = Buffer.alloc(13)
  ihdrData.writeUInt32BE(1, 0)
  ihdrData.writeUInt32BE(1, 4)
  ihdrData[8] = 8
  ihdrData[9] = 6
  const ihdr = pngChunk('IHDR', ihdrData)
  const idat = pngChunk('IDAT', zlib.deflateSync(Buffer.from([0, 255, 0, 0, 255])))
  const iend = pngChunk('IEND', Buffer.alloc(0))
  return Buffer.concat([signature, ihdr, idat, iend])
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type)
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([typeBuf, data])) >>> 0, 0)
  return Buffer.concat([length, typeBuf, data, crc])
}

describe('clan emblem lookup and import', () => {
  it('uses a private PNG when present and falls back when missing', () => {
    const root = tempRoot()
    expect(emblemPathForScheme(root, 'wolf')).toBeNull()
    expect(readEmblemDataUrl(root, 'wolf')).toBeNull()
    const dir = path.join(root, 'emblems')
    fs.mkdirSync(dir)
    fs.writeFileSync(path.join(dir, 'wolf.png'), tinyPng())
    expect(emblemPathForScheme(root, 'wolf')).toBe(path.join(dir, 'wolf.png'))
    expect(readEmblemDataUrl(root, 'wolf')?.startsWith('data:image/png;base64,')).toBe(true)
    expect(readEmblemDataUrl(root, 'ghostBear')).toBeNull()
  })

  it('imports valid PNGs and rejects bad files', () => {
    const root = tempRoot()
    const source = tempRoot()
    fs.writeFileSync(path.join(source, 'wolf.png'), tinyPng())
    fs.writeFileSync(path.join(source, 'notes.txt'), 'nope')
    fs.writeFileSync(path.join(source, 'fake.png'), 'not a png')
    const result = importEmblemSources(root, [source])
    expect(result.imported).toEqual(['wolf.png'])
    expect(result.errors.some((error) => error.includes('fake.png'))).toBe(true)
    expect(fs.existsSync(path.join(root, 'emblems', 'wolf.png'))).toBe(true)
    expect(readEmblemDataUrl(root, 'wolf')).toBeTruthy()
  })
})
