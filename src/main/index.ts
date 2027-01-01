import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import electronUpdater from 'electron-updater'

const { autoUpdater } = electronUpdater
import fs from 'fs'
import path from 'path'
import { createId } from '../shared/ids'
import {
  copyAttachment,
  listBackups,
  loadDatabase,
  loadSettings,
  loadWindowBounds,
  readAttachmentBytes,
  resolveStoragePaths,
  restoreBackup,
  saveDatabase,
  saveSettings,
  saveWindowBounds,
  writeAttachmentBytes
} from '../shared/storage'
import { pickLaunchQuote } from '../shared/quotes'
import type { AppSettings, WindowBounds } from '../shared/types'
import { parseCampaignExport, ValidationError } from '../shared/validation'
import {
  APP_DATA_FOLDER,
  CAMPAIGN_EXPORT_FORMAT,
  CAMPAIGN_EXPORT_VERSION,
  type AppDatabase,
  type Campaign,
  type CampaignExportFile,
  type PdfAttachment,
  type UpdateCheckResult
} from '../shared/types'

const UPDATE_TIMEOUT_MS = 8000
const LAUNCH_QUOTE = pickLaunchQuote()
let allowClose = false

function dataRoot(): string {
  return path.join(app.getPath('appData'), APP_DATA_FOLDER)
}

function preloadPath(): string {
  const mjs = path.join(__dirname, '../preload/index.mjs')
  const js = path.join(__dirname, '../preload/index.js')
  return fs.existsSync(mjs) ? mjs : js
}

function createWindow(): BrowserWindow {
  const saved = loadWindowBounds(dataRoot()) as WindowBounds | null
  const win = new BrowserWindow({
    width: saved?.width || 1280,
    height: saved?.height || 800,
    x: saved?.x,
    y: saved?.y,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#1c1e18',
    autoHideMenuBar: true,
    title: 'Battletech Logistics',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.on('ready-to-show', () => {
    if (saved?.maximized) win.maximize()
    win.show()
  })

  const persistBounds = () => {
    if (win.isDestroyed()) return
    const bounds = win.getBounds()
    saveWindowBounds(dataRoot(), {
      ...bounds,
      maximized: win.isMaximized()
    })
  }
  win.on('resize', persistBounds)
  win.on('move', persistBounds)
  win.on('close', (event) => {
    persistBounds()
    if (allowClose) return
    event.preventDefault()
    win.webContents.send('app:flush-save')
    setTimeout(() => {
      allowClose = true
      if (!win.isDestroyed()) win.close()
    }, 1500)
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  return win
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

function isNewerVersion(latest: string, current: string): boolean {
  const parse = (value: string) => value.split('.').map((part) => Number(part) || 0)
  const a = parse(latest)
  const b = parse(current)
  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i++) {
    const left = a[i] || 0
    const right = b[i] || 0
    if (left > right) return true
    if (left < right) return false
  }
  return false
}

async function checkForUpdates(): Promise<UpdateCheckResult> {
  if (!app.isPackaged) {
    return {
      status: 'unavailable',
      message: 'Update checks run in the installed or portable packaged app.'
    }
  }
  const updateConfig = path.join(process.resourcesPath, 'app-update.yml')
  if (!fs.existsSync(updateConfig)) {
    return {
      status: 'unavailable',
      message: 'This build has no update feed. Install a published release to check GitHub for updates.'
    }
  }
  try {
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = false
    const result = await withTimeout(autoUpdater.checkForUpdates(), UPDATE_TIMEOUT_MS, 'Update check')
    const latest = result?.updateInfo?.version
    if (latest && isNewerVersion(latest, app.getVersion())) {
      return {
        status: 'available',
        version: latest,
        message: `Version ${latest} is available. Download it from GitHub Releases.`
      }
    }
    return { status: 'up-to-date', message: 'You are running the latest published version.' }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.toLowerCase().includes('timed out')) {
      return { status: 'timeout', message: 'The update check timed out. The app will continue offline.' }
    }
    if (/404|ENOTFOUND|net::|GitHub/i.test(message)) {
      return {
        status: 'unavailable',
        message: 'No published release was found, or the update server could not be reached. The app will continue offline.'
      }
    }
    return { status: 'error', message: `Update check failed: ${message}` }
  }
}

function collectCampaignAttachments(campaign: Campaign): PdfAttachment[] {
  const all: PdfAttachment[] = []
  for (const force of campaign.forces) {
    all.push(...(force.pdfAttachments || []))
    for (const unit of force.units) all.push(...(unit.pdfAttachments || []))
  }
  for (const atts of Object.values(campaign.locationAttachments || {})) {
    all.push(...atts)
  }
  return all
}

function remapCampaignForImport(campaign: Campaign, idMap: Map<string, PdfAttachment>): Campaign {
  const next: Campaign = JSON.parse(JSON.stringify(campaign))
  next.id = createId('camp')
  next.name = `${campaign.name} (Imported)`
  const remapAtts = (atts: PdfAttachment[] | undefined): PdfAttachment[] =>
    (atts || []).map((att) => idMap.get(att.id) || att)

  next.forces = next.forces.map((force) => ({
    ...force,
    id: createId('force'),
    pdfAttachments: remapAtts(force.pdfAttachments),
    units: force.units.map((unit) => ({
      ...unit,
      id: createId('cunit'),
      pdfAttachments: remapAtts(unit.pdfAttachments)
    }))
  }))
  next.supplies = next.supplies.map((supply) => ({ ...supply, id: createId('sup') }))
  const locationAttachments: Campaign['locationAttachments'] = {}
  for (const [location, atts] of Object.entries(next.locationAttachments || {})) {
    locationAttachments[location] = remapAtts(atts)
  }
  next.locationAttachments = locationAttachments
  return next
}

function registerIpc(): void {
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    dataPath: dataRoot(),
    packaged: app.isPackaged,
    launchQuote: LAUNCH_QUOTE
  }))
  ipcMain.handle('settings:load', () => loadSettings(dataRoot()))
  ipcMain.handle('settings:save', (_event, settings: AppSettings) => {
    saveSettings(dataRoot(), settings)
    return { ok: true }
  })
  ipcMain.handle('data:close-ready', () => {
    allowClose = true
    const win = BrowserWindow.getAllWindows()[0]
    if (win && !win.isDestroyed()) win.close()
  })

  ipcMain.handle('data:load', () => loadDatabase(dataRoot()))
  ipcMain.handle('data:save', (_event, data: AppDatabase) => saveDatabase(dataRoot(), data))
  ipcMain.handle('data:backups', () => listBackups(resolveStoragePaths(dataRoot())))
  ipcMain.handle('data:restore', (_event, backupName?: string) => restoreBackup(dataRoot(), backupName))
  ipcMain.handle('data:openFolder', async () => {
    fs.mkdirSync(dataRoot(), { recursive: true })
    await shell.openPath(dataRoot())
  })

  ipcMain.handle('pdf:attach', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Attach PDF',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const source = result.filePaths[0]
    const filename = path.basename(source)
    const storedName = `${createId('pdf')}.pdf`
    copyAttachment(dataRoot(), source, storedName)
    const attachment: PdfAttachment = { id: createId('att'), filename, storedName }
    return attachment
  })

  ipcMain.handle('pdf:read', (_event, storedName: string) => {
    const bytes = readAttachmentBytes(dataRoot(), storedName)
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  })

  ipcMain.handle('pdf:save', async (_event, defaultName: string, bytes: ArrayBuffer) => {
    const result = await dialog.showSaveDialog({
      title: 'Save PDF',
      defaultPath: defaultName,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    fs.writeFileSync(result.filePath, Buffer.from(bytes))
    return { ok: true, path: result.filePath }
  })

  ipcMain.handle('campaign:export', async (_event, campaign: Campaign) => {
    const result = await dialog.showSaveDialog({
      title: 'Export Campaign',
      defaultPath: `${campaign.name.replace(/[^\w\- ]+/g, '') || 'campaign'}.btlog.json`,
      filters: [{ name: 'Battletech Logistics Campaign', extensions: ['json'] }]
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }

    const attachments: CampaignExportFile['attachments'] = {}
    for (const att of collectCampaignAttachments(campaign)) {
      try {
        const bytes = readAttachmentBytes(dataRoot(), att.storedName)
        attachments[att.id] = { filename: att.filename, base64: bytes.toString('base64') }
      } catch {
        attachments[att.id] = { filename: att.filename, base64: '' }
      }
    }

    const payload: CampaignExportFile = {
      format: CAMPAIGN_EXPORT_FORMAT,
      formatVersion: CAMPAIGN_EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      campaign,
      attachments
    }
    fs.writeFileSync(result.filePath, JSON.stringify(payload, null, 2), 'utf8')
    return { ok: true, path: result.filePath }
  })

  ipcMain.handle('campaign:import', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Import Campaign',
      filters: [
        { name: 'All files', extensions: ['*'] },
        { name: 'Battletech Logistics Campaign', extensions: ['json'] }
      ],
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) return { ok: false, canceled: true }
    try {
      const text = fs.readFileSync(result.filePaths[0], 'utf8')
      const parsed = parseCampaignExport(text)
      const idMap = new Map<string, PdfAttachment>()
      for (const [oldId, att] of Object.entries(parsed.attachments)) {
        if (!att.base64) continue
        const storedName = `${createId('pdf')}.pdf`
        writeAttachmentBytes(dataRoot(), storedName, Buffer.from(att.base64, 'base64'))
        idMap.set(oldId, { id: createId('att'), filename: att.filename, storedName })
      }
      const campaign = remapCampaignForImport(parsed.campaign, idMap)
      return { ok: true, campaign }
    } catch (error) {
      const message = error instanceof ValidationError || error instanceof Error ? error.message : String(error)
      return { ok: false, error: message }
    }
  })

  ipcMain.handle('updates:check', () => checkForUpdates())
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.battletechlogistics.app')
  fs.mkdirSync(dataRoot(), { recursive: true })
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
