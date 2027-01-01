import fs from 'fs'
import path from 'path'
import { migrateDatabase, looksLikeRealData, needsMigration } from './migrations'
import { DEFAULT_SETTINGS, normalizeSettings } from './settings'
import type { AppSettings } from './types'
import { createEmptyDatabase, createSeededDatabase, isDatabaseEmpty } from './sampleData'
import { assertSafeToSave } from './validation'
import type { AppDatabase, BackupInfo, LoadResult, SaveResult } from './types'

const DATA_FILE = 'database.json'
const BACKUP_DIR = 'backups'
const ATTACH_DIR = 'attachments'
const SETTINGS_FILE = 'settings.json'
const WINDOW_FILE = 'window.json'

export interface StoragePaths {
  root: string
  dataFile: string
  backupDir: string
  attachmentsDir: string
}

export function resolveStoragePaths(root: string): StoragePaths {
  return {
    root,
    dataFile: path.join(root, DATA_FILE),
    backupDir: path.join(root, BACKUP_DIR),
    attachmentsDir: path.join(root, ATTACH_DIR)
  }
}

export function ensureStorageDirs(paths: StoragePaths): void {
  fs.mkdirSync(paths.root, { recursive: true })
  fs.mkdirSync(paths.backupDir, { recursive: true })
  fs.mkdirSync(paths.attachmentsDir, { recursive: true })
}

function atomicWriteFile(filePath: string, contents: string): void {
  const dir = path.dirname(filePath)
  fs.mkdirSync(dir, { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`
  const fd = fs.openSync(tmp, 'w')
  try {
    fs.writeFileSync(fd, contents, 'utf8')
    fs.fsyncSync(fd)
  } finally {
    fs.closeSync(fd)
  }

  const bak = `${filePath}.bak`
  try {
    if (fs.existsSync(filePath)) {
      fs.copyFileSync(filePath, bak)
      fs.unlinkSync(filePath)
    }
    fs.renameSync(tmp, filePath)
    if (fs.existsSync(bak)) fs.unlinkSync(bak)
  } catch (error) {
    if (!fs.existsSync(filePath) && fs.existsSync(bak)) {
      fs.copyFileSync(bak, filePath)
    }
    if (fs.existsSync(tmp)) {
      try {
        fs.unlinkSync(tmp)
      } catch {
        /* ignore */
      }
    }
    throw error
  }
}

function readJsonFile(filePath: string): unknown {
  const text = fs.readFileSync(filePath, 'utf8')
  if (!text.trim()) throw new Error('Data file is empty.')
  return JSON.parse(text)
}

export function listBackups(paths: StoragePaths): BackupInfo[] {
  if (!fs.existsSync(paths.backupDir)) return []
  return fs
    .readdirSync(paths.backupDir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => {
      const full = path.join(paths.backupDir, name)
      const stat = fs.statSync(full)
      return {
        name,
        path: full,
        savedAt: stat.mtime.toISOString(),
        size: stat.size
      }
    })
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

function pruneBackups(paths: StoragePaths, keep = DEFAULT_SETTINGS.backupsKept): void {
  const backups = listBackups(paths)
  for (const extra of backups.slice(keep)) {
    try {
      fs.unlinkSync(extra.path)
    } catch {
      /* ignore */
    }
  }
}

function writeBackup(paths: StoragePaths, contents: string, keep?: number): void {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = path.join(paths.backupDir, `database-${stamp}.json`)
  atomicWriteFile(backupPath, contents)
  pruneBackups(paths, keep)
}

export function loadSettings(root: string): AppSettings {
  const file = path.join(root, SETTINGS_FILE)
  if (!fs.existsSync(file)) return { ...DEFAULT_SETTINGS, collapsedPanels: {} }
  try {
    return normalizeSettings(readJsonFile(file))
  } catch {
    return { ...DEFAULT_SETTINGS, collapsedPanels: {} }
  }
}

export function saveSettings(root: string, settings: AppSettings): void {
  ensureStorageDirs(resolveStoragePaths(root))
  atomicWriteFile(path.join(root, SETTINGS_FILE), JSON.stringify(normalizeSettings(settings), null, 2))
}

export function loadWindowBounds(root: string): unknown {
  const file = path.join(root, WINDOW_FILE)
  if (!fs.existsSync(file)) return null
  try {
    return readJsonFile(file)
  } catch {
    return null
  }
}

export function saveWindowBounds(root: string, bounds: unknown): void {
  ensureStorageDirs(resolveStoragePaths(root))
  atomicWriteFile(path.join(root, WINDOW_FILE), JSON.stringify(bounds, null, 2))
}

export function loadDatabase(root: string): LoadResult {
  const paths = resolveStoragePaths(root)
  ensureStorageDirs(paths)

  const tryParse = (filePath: string): AppDatabase => {
    const raw = readJsonFile(filePath)
    return migrateDatabase(raw)
  }

  if (!fs.existsSync(paths.dataFile)) {
    const backups = listBackups(paths)
    if (backups.length > 0) {
      try {
        const restored = tryParse(backups[0].path)
        atomicWriteFile(paths.dataFile, JSON.stringify(restored, null, 2))
        return { ok: true, data: restored, recoveredFromBackup: backups[0].name }
      } catch {
        return {
          ok: false,
          error: 'No primary data file was found, and the latest backup could not be read.',
          backups
        }
      }
    }
    const seeded = createSeededDatabase()
    saveDatabase(root, seeded, { allowEmptyOverwrite: true, skipBackup: true })
    return { ok: true, data: seeded }
  }

  try {
    const raw = readJsonFile(paths.dataFile)
    if (needsMigration(raw)) {
      writeBackup(paths, JSON.stringify(raw, null, 2), loadSettings(root).backupsKept)
    }
    const data = migrateDatabase(raw)
    const settingsPath = path.join(root, 'settings.json')
    if (fs.existsSync(settingsPath)) {
      data.settings = loadSettings(root)
    }
    if (needsMigration(raw)) {
      atomicWriteFile(paths.dataFile, JSON.stringify(data, null, 2))
      saveSettings(root, data.settings)
    }
    if (!data.seeded && isDatabaseEmpty(data)) {
      const seeded = createSeededDatabase()
      saveDatabase(root, seeded, { allowEmptyOverwrite: true })
      return { ok: true, data: seeded }
    }
    return { ok: true, data }
  } catch (error) {
    const backups = listBackups(paths)
    const message = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      error: `Could not load saved data: ${message}`,
      backups
    }
  }
}

export function saveDatabase(
  root: string,
  data: AppDatabase,
  options: { allowEmptyOverwrite?: boolean; skipBackup?: boolean } = {}
): SaveResult {
  try {
    const paths = resolveStoragePaths(root)
    ensureStorageDirs(paths)
    const migrated = migrateDatabase(data)

    if (fs.existsSync(paths.dataFile)) {
      try {
        const previous = readJsonFile(paths.dataFile)
        if (!options.allowEmptyOverwrite) {
          assertSafeToSave(migrated, previous)
        }
        if (!options.skipBackup && looksLikeRealData(previous)) {
          writeBackup(paths, JSON.stringify(previous, null, 2), migrated.settings?.backupsKept)
        }
      } catch (error) {
        if (error instanceof Error && error.name === 'ValidationError') {
          throw error
        }
        if (!options.skipBackup) {
          try {
            const raw = fs.readFileSync(paths.dataFile, 'utf8')
            if (raw.trim()) writeBackup(paths, raw)
          } catch {
            /* ignore backup of unreadable file */
          }
        }
      }
    }

    atomicWriteFile(paths.dataFile, JSON.stringify(migrated, null, 2))
    saveSettings(root, migrated.settings)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export function restoreBackup(root: string, backupName?: string): LoadResult {
  const paths = resolveStoragePaths(root)
  ensureStorageDirs(paths)
  const backups = listBackups(paths)
  if (backups.length === 0) {
    return { ok: false, error: 'No backups are available to restore.', backups }
  }
  const chosen = backupName ? backups.find((b) => b.name === backupName) : backups[0]
  if (!chosen) {
    return { ok: false, error: `Backup "${backupName}" was not found.`, backups }
  }
  try {
    const data = migrateDatabase(readJsonFile(chosen.path))
    if (fs.existsSync(paths.dataFile)) {
      try {
        writeBackup(paths, fs.readFileSync(paths.dataFile, 'utf8'))
      } catch {
        /* ignore */
      }
    }
    atomicWriteFile(paths.dataFile, JSON.stringify(data, null, 2))
    return { ok: true, data, recoveredFromBackup: chosen.name }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      backups
    }
  }
}

export function attachmentPath(root: string, storedName: string): string {
  const safe = path.basename(storedName)
  return path.join(resolveStoragePaths(root).attachmentsDir, safe)
}

export function copyAttachment(root: string, sourcePath: string, storedName: string): void {
  const paths = resolveStoragePaths(root)
  ensureStorageDirs(paths)
  fs.copyFileSync(sourcePath, attachmentPath(root, storedName))
}

export function writeAttachmentBytes(root: string, storedName: string, bytes: Buffer): void {
  const paths = resolveStoragePaths(root)
  ensureStorageDirs(paths)
  const dest = attachmentPath(root, storedName)
  const tmp = `${dest}.tmp`
  fs.writeFileSync(tmp, bytes)
  if (fs.existsSync(dest)) fs.unlinkSync(dest)
  fs.renameSync(tmp, dest)
}

export function readAttachmentBytes(root: string, storedName: string): Buffer {
  return fs.readFileSync(attachmentPath(root, storedName))
}

export { createEmptyDatabase }
