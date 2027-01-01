import { contextBridge, ipcRenderer } from 'electron'
import type { AppDatabase, AppSettings, Campaign, PdfAttachment, UpdateStatus } from '../shared/types'

const api = {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  loadState: () => ipcRenderer.invoke('data:load'),
  saveState: (data: AppDatabase) => ipcRenderer.invoke('data:save', data),
  listBackups: () => ipcRenderer.invoke('data:backups'),
  restoreBackup: (backupName?: string) => ipcRenderer.invoke('data:restore', backupName),
  openDataFolder: () => ipcRenderer.invoke('data:openFolder'),
  attachPdf: (): Promise<PdfAttachment | null> => ipcRenderer.invoke('pdf:attach'),
  readPdf: (storedName: string): Promise<ArrayBuffer> => ipcRenderer.invoke('pdf:read', storedName),
  savePdf: (defaultName: string, bytes: ArrayBuffer) => ipcRenderer.invoke('pdf:save', defaultName, bytes),
  exportCampaign: (campaign: Campaign) => ipcRenderer.invoke('campaign:export', campaign),
  importCampaign: () => ipcRenderer.invoke('campaign:import'),
  checkForUpdates: () => ipcRenderer.invoke('updates:check'),
  getUpdateStatus: () => ipcRenderer.invoke('updates:status'),
  downloadUpdate: () => ipcRenderer.invoke('updates:download'),
  installUpdate: () => ipcRenderer.invoke('updates:install'),
  openReleasePage: () => ipcRenderer.invoke('updates:open-release'),
  onUpdateStatus: (handler: (status: UpdateStatus) => void) => {
    const listener = (_event: unknown, status: UpdateStatus) => handler(status)
    ipcRenderer.on('updates:status', listener)
    return () => ipcRenderer.removeListener('updates:status', listener)
  },
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (settings: AppSettings) => ipcRenderer.invoke('settings:save', settings),
  openQuotesFile: () => ipcRenderer.invoke('quotes:open'),
  restoreDefaultQuotes: () => ipcRenderer.invoke('quotes:restore'),
  exportMasterUnits: (units: AppDatabase['masterUnits']) => ipcRenderer.invoke('master:export', units),
  readMasterUnitsImport: () => ipcRenderer.invoke('master:readImport'),
  getClanEmblem: (scheme: string) => ipcRenderer.invoke('emblems:get', scheme),
  importEmblemPack: () => ipcRenderer.invoke('emblems:import'),
  openEmblemsFolder: () => ipcRenderer.invoke('emblems:openFolder'),
  removeCustomEmblems: () => ipcRenderer.invoke('emblems:remove'),
  notifyCloseReady: () => ipcRenderer.invoke('data:close-ready'),
  onFlushSave: (handler: () => void) => {
    const listener = () => handler()
    ipcRenderer.on('app:flush-save', listener)
    return () => ipcRenderer.removeListener('app:flush-save', listener)
  }
}

contextBridge.exposeInMainWorld('battletech', api)

export type BattletechApi = typeof api
