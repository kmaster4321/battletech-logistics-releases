import { contextBridge, ipcRenderer } from 'electron'
import type { AppDatabase, Campaign, PdfAttachment } from '../shared/types'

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
  checkForUpdates: () => ipcRenderer.invoke('updates:check')
}

contextBridge.exposeInMainWorld('battletech', api)

export type BattletechApi = typeof api
