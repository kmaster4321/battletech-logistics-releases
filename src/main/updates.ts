import { app, BrowserWindow, shell } from 'electron'
import electronUpdater from 'electron-updater'
import fs from 'fs'
import path from 'path'
import { loadSettings } from '../shared/storage'
import { APP_DATA_FOLDER, type UpdateStatus } from '../shared/types'
import { formatReleaseNotes, GITHUB_RELEASES_URL, isNewerVersion } from '../shared/updates'

const { autoUpdater } = electronUpdater
const UPDATE_TIMEOUT_MS = 8000

let configured = false
let downloadInFlight = false
let latestStatus: UpdateStatus = { phase: 'idle', message: '' }
let flushWaiter: (() => void) | null = null

function dataRoot(): string {
  return path.join(app.getPath('appData'), APP_DATA_FOLDER)
}

export function isPortableBuild(): boolean {
  return Boolean(process.env.PORTABLE_EXECUTABLE_DIR || process.env.PORTABLE_EXECUTABLE_FILE)
}

function emit(status: UpdateStatus): UpdateStatus {
  latestStatus = status
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('updates:status', status)
  }
  return status
}

function configureUpdater(): void {
  if (configured) return
  configured = true
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.autoRunAppAfterInstall = true
  autoUpdater.allowPrerelease = false
  const feed = process.env.BTLOG_UPDATE_URL
  if (feed) autoUpdater.setFeedURL({ provider: 'generic', url: feed })

  autoUpdater.on('download-progress', (progress) => {
    emit({
      phase: 'downloading',
      version: latestStatus.version,
      percent: Math.max(0, Math.min(100, Math.round(progress.percent || 0))),
      releaseNotes: latestStatus.releaseNotes,
      message: `Downloading version ${latestStatus.version || ''}`.trim()
    })
  })
  autoUpdater.on('update-downloaded', (info) => {
    downloadInFlight = false
    emit({
      phase: 'ready',
      version: info.version,
      releaseNotes: formatReleaseNotes(info.releaseNotes) || latestStatus.releaseNotes,
      message: `Version ${info.version} is ready to install.`
    })
  })
  autoUpdater.on('error', (error) => {
    downloadInFlight = false
    emit({
      phase: 'error',
      version: latestStatus.version,
      message: `Update failed: ${error.message}`
    })
  })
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

export function getUpdateStatus(): UpdateStatus {
  return latestStatus
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  if (!app.isPackaged) {
    return emit({
      phase: 'unavailable',
      message: 'Update checks run in the installed or portable packaged app.'
    })
  }
  const updateConfig = path.join(process.resourcesPath, 'app-update.yml')
  if (!fs.existsSync(updateConfig) && !process.env.BTLOG_UPDATE_URL) {
    return emit({
      phase: 'unavailable',
      message: 'This build has no update feed. Install a published release to check GitHub for updates.'
    })
  }

  configureUpdater()
  emit({ phase: 'checking', message: 'Checking for updates…' })
  try {
    const result = await withTimeout(autoUpdater.checkForUpdates(), UPDATE_TIMEOUT_MS, 'Update check')
    const latest = result?.updateInfo?.version
    const notes = formatReleaseNotes(result?.updateInfo?.releaseNotes)
    if (latest && isNewerVersion(latest, app.getVersion())) {
      if (isPortableBuild()) {
        return emit({
          phase: 'portable-available',
          version: latest,
          releaseNotes: notes,
          releaseUrl: GITHUB_RELEASES_URL,
          message: `Version ${latest} is available. The portable app cannot install updates itself.`
        })
      }
      const settings = loadSettings(dataRoot())
      if (settings.autoDownloadUpdates) {
        void startUpdateDownload(latest, notes)
        return latestStatus.phase === 'downloading' || latestStatus.phase === 'ready'
          ? latestStatus
          : emit({
              phase: 'downloading',
              version: latest,
              percent: 0,
              releaseNotes: notes,
              message: `Downloading version ${latest}…`
            })
      }
      return emit({
        phase: 'available',
        version: latest,
        releaseNotes: notes,
        message: `Version ${latest} is available.`
      })
    }
    return emit({ phase: 'up-to-date', message: 'You are running the latest published version.' })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.toLowerCase().includes('timed out')) {
      return emit({ phase: 'timeout', message: 'The update check timed out. The app will continue offline.' })
    }
    if (/404|ENOTFOUND|net::|GitHub|ECONNREFUSED/i.test(message)) {
      return emit({
        phase: 'unavailable',
        message: 'No published release was found, or the update server could not be reached. The app will continue offline.'
      })
    }
    return emit({ phase: 'error', message: `Update check failed: ${message}` })
  }
}

export async function startUpdateDownload(version = latestStatus.version, notes = latestStatus.releaseNotes): Promise<UpdateStatus> {
  if (isPortableBuild()) {
    return emit({
      phase: 'portable-available',
      version,
      releaseNotes: notes,
      releaseUrl: GITHUB_RELEASES_URL,
      message: `Version ${version} is available. The portable app cannot install updates itself.`
    })
  }
  if (downloadInFlight || latestStatus.phase === 'ready') return latestStatus
  configureUpdater()
  downloadInFlight = true
  emit({
    phase: 'downloading',
    version,
    percent: 0,
    releaseNotes: notes,
    message: `Downloading version ${version || ''}`.trim()
  })
  try {
    await autoUpdater.downloadUpdate()
    return latestStatus
  } catch (error) {
    downloadInFlight = false
    const message = error instanceof Error ? error.message : String(error)
    return emit({ phase: 'error', version, message: `Update download failed: ${message}` })
  }
}

export function notifyFlushDone(): boolean {
  if (!flushWaiter) return false
  const done = flushWaiter
  flushWaiter = null
  done()
  return true
}

export async function installDownloadedUpdate(allowClose: () => void): Promise<{ ok: boolean; error?: string }> {
  if (latestStatus.phase !== 'ready') return { ok: false, error: 'No downloaded update is ready to install.' }
  const win = BrowserWindow.getAllWindows()[0]
  if (win && !win.isDestroyed()) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        flushWaiter = null
        resolve()
      }, 5000)
      flushWaiter = () => {
        clearTimeout(timer)
        resolve()
      }
      win.webContents.send('app:flush-save')
    })
  }
  allowClose()
  autoUpdater.quitAndInstall(true, true)
  return { ok: true }
}

export async function openReleasePage(): Promise<void> {
  await shell.openExternal(latestStatus.releaseUrl || GITHUB_RELEASES_URL)
}
