import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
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
import { ensureQuotesFile, loadLaunchQuote, quotesFilePath, restoreDefaultQuotes } from '../shared/quotesFile'
import { buildMasterUnitsExport } from '../shared/masterUnitsFile'
import { emblemsDir, importEmblemSources, readEmblemDataUrl, removeCustomEmblems } from '../shared/emblems'
import type { ColorSchemeId } from '../shared/types'
import type { AppSettings, WindowBounds } from '../shared/types'
import { parseCampaignExport, ValidationError } from '../shared/validation'
import {
  APP_DATA_FOLDER,
  CAMPAIGN_EXPORT_FORMAT,
  CAMPAIGN_EXPORT_VERSION,
  type AppDatabase,
  type Campaign,
  type CampaignExportFile,
  type PdfAttachment
} from '../shared/types'
import {
  checkForUpdates,
  getUpdateStatus,
  installDownloadedUpdate,
  notifyFlushDone,
  openReleasePage,
  startUpdateDownload
} from './updates'

let LAUNCH_QUOTE = ''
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
    if (notifyFlushDone()) return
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
  ipcMain.handle('updates:status', () => getUpdateStatus())
  ipcMain.handle('updates:download', () => startUpdateDownload())
  ipcMain.handle('updates:install', () => installDownloadedUpdate(() => {
    allowClose = true
  }))
  ipcMain.handle('updates:open-release', () => openReleasePage())
  ipcMain.handle('quotes:open', async () => {
    const file = ensureQuotesFile(dataRoot())
    await shell.openPath(file)
    return { ok: true, path: file }
  })
  ipcMain.handle('quotes:restore', () => {
    const file = restoreDefaultQuotes(dataRoot())
    return { ok: true, path: file }
  })
  ipcMain.handle('quotes:path', () => quotesFilePath(dataRoot()))
  ipcMain.handle('master:export', async (_event, units: AppDatabase['masterUnits']) => {
    const result = await dialog.showSaveDialog({
      title: 'Export Master Units',
      defaultPath: 'master-units.btmu.json',
      filters: [{ name: 'Battletech Logistics Master Units', extensions: ['json'] }]
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    fs.writeFileSync(result.filePath, buildMasterUnitsExport(units), 'utf8')
    return { ok: true, path: result.filePath }
  })
  ipcMain.handle('emblems:get', (_event, scheme: ColorSchemeId) => readEmblemDataUrl(dataRoot(), scheme))
  ipcMain.handle('emblems:openFolder', async () => {
    fs.mkdirSync(emblemsDir(dataRoot()), { recursive: true })
    await shell.openPath(emblemsDir(dataRoot()))
  })
  ipcMain.handle('emblems:remove', () => {
    removeCustomEmblems(dataRoot())
    return { ok: true }
  })
  ipcMain.handle('emblems:import', async () => {
    const choice = await dialog.showMessageBox({
      type: 'question',
      title: 'Import emblem pack',
      message: 'Import a ZIP or PNG files, or import a folder of emblem PNGs.',
      buttons: ['ZIP or PNG files', 'Folder', 'Cancel'],
      defaultId: 0,
      cancelId: 2
    })
    if (choice.response === 2) return { ok: false, canceled: true }
    const result = await dialog.showOpenDialog({
      title: choice.response === 1 ? 'Import emblem folder' : 'Import emblem pack',
      filters: choice.response === 1 ? undefined : [
        { name: 'Emblem pack', extensions: ['zip', 'png'] }
      ],
      properties: choice.response === 1 ? ['openDirectory'] : ['openFile', 'multiSelections']
    })
    if (result.canceled || result.filePaths.length === 0) return { ok: false, canceled: true }
    return importEmblemSources(dataRoot(), result.filePaths)
  })
  ipcMain.handle('master:readImport', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Import Master Units',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile']
    })
    if (result.canceled || result.filePaths.length === 0) return { ok: false, canceled: true }
    try {
      return { ok: true, text: fs.readFileSync(result.filePaths[0], 'utf8'), path: result.filePaths[0] }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.battletechlogistics.app')
  fs.mkdirSync(dataRoot(), { recursive: true })
  LAUNCH_QUOTE = loadLaunchQuote(dataRoot())
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
