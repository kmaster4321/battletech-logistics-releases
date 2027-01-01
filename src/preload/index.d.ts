import type {
  AppDatabase,
  AppSettings,
  BackupInfo,
  Campaign,
  LoadResult,
  PdfAttachment,
  SaveResult,
  UpdateCheckResult
} from '../shared/types'

export interface BattletechApi {
  getAppInfo: () => Promise<{ version: string; dataPath: string; packaged: boolean; launchQuote: string }>
  loadState: () => Promise<LoadResult>
  saveState: (data: AppDatabase) => Promise<SaveResult>
  listBackups: () => Promise<BackupInfo[]>
  restoreBackup: (backupName?: string) => Promise<LoadResult>
  openDataFolder: () => Promise<void>
  attachPdf: () => Promise<PdfAttachment | null>
  readPdf: (storedName: string) => Promise<ArrayBuffer>
  savePdf: (defaultName: string, bytes: ArrayBuffer) => Promise<{ ok: boolean; canceled?: boolean; path?: string }>
  exportCampaign: (campaign: Campaign) => Promise<{ ok: boolean; canceled?: boolean; path?: string }>
  importCampaign: () => Promise<{ ok: boolean; canceled?: boolean; campaign?: Campaign; error?: string }>
  checkForUpdates: () => Promise<UpdateCheckResult>
  loadSettings: () => Promise<AppSettings>
  saveSettings: (settings: AppSettings) => Promise<{ ok: boolean }>
  notifyCloseReady: () => Promise<void>
  onFlushSave: (handler: () => void) => () => void
}

declare global {
  interface Window {
    battletech: BattletechApi
  }
}

export {}
