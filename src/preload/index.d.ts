import type {
  AppDatabase,
  AppSettings,
  BackupInfo,
  Campaign,
  LoadResult,
  PdfAttachment,
  SaveResult,
  UpdateStatus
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
  checkForUpdates: () => Promise<UpdateStatus>
  getUpdateStatus: () => Promise<UpdateStatus>
  downloadUpdate: () => Promise<UpdateStatus>
  installUpdate: () => Promise<{ ok: boolean; error?: string }>
  openReleasePage: () => Promise<void>
  onUpdateStatus: (handler: (status: UpdateStatus) => void) => () => void
  loadSettings: () => Promise<AppSettings>
  saveSettings: (settings: AppSettings) => Promise<{ ok: boolean }>
  openQuotesFile: () => Promise<{ ok: boolean; path?: string }>
  restoreDefaultQuotes: () => Promise<{ ok: boolean; path?: string }>
  exportMasterUnits: (units: AppDatabase['masterUnits']) => Promise<{ ok: boolean; canceled?: boolean; path?: string }>
  readMasterUnitsImport: () => Promise<{ ok: boolean; canceled?: boolean; text?: string; path?: string; error?: string }>
  getClanEmblem: (scheme: string) => Promise<string | null>
  importEmblemPack: () => Promise<{ ok: boolean; canceled?: boolean; imported?: string[]; errors?: string[] }>
  openEmblemsFolder: () => Promise<void>
  removeCustomEmblems: () => Promise<{ ok: boolean }>
  notifyCloseReady: () => Promise<void>
  onFlushSave: (handler: () => void) => () => void
}

declare global {
  interface Window {
    battletech: BattletechApi
  }
}

export {}
