export const SCHEMA_VERSION = 3
export const APP_VERSION = '1.2.0'
export const APP_DATA_FOLDER = 'BattletechLogistics'
export const UNKNOWN_LOCATION = 'Unknown'
export const CAMPAIGN_EXPORT_FORMAT = 'battletech-logistics-campaign'
export const CAMPAIGN_EXPORT_VERSION = 1
export const MASTER_UNITS_FORMAT = 'battletech-logistics-master-units'
export const MASTER_UNITS_FORMAT_VERSION = 1

export const UNIT_TYPES = [
  'mech',
  'fighter',
  'tank',
  'infantry',
  'battleArmor',
  'smallShip',
  'dropship',
  'spaceShip'
] as const

export type UnitType = (typeof UNIT_TYPES)[number]

export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  mech: 'Mechs',
  fighter: 'Fighters',
  tank: 'Tanks',
  infantry: 'Infantry',
  battleArmor: 'Battle Armor',
  smallShip: 'Small Ships',
  dropship: 'Dropships',
  spaceShip: 'Space Ships'
}

export const SUPPLY_CATEGORIES = [
  'rations',
  'armorPlating',
  'extraAmmo',
  'rawMaterials',
  'extraFuel',
  'incidental'
] as const

export type SupplyCategory = (typeof SUPPLY_CATEGORIES)[number]

export const SUPPLY_CATEGORY_LABELS: Record<SupplyCategory, string> = {
  rations: 'Rations',
  armorPlating: 'Armor Plating',
  extraAmmo: 'Extra Ammo',
  rawMaterials: 'Raw Materials',
  extraFuel: 'Extra Fuel',
  incidental: 'Incidental / Unique Items'
}

export interface PdfAttachment {
  id: string
  filename: string
  storedName: string
}

export interface AmmoBreakdown {
  [ammoType: string]: number
}

export interface CommonUnitFields {
  id: string
  name: string
  tonnage: number
  cost: number
  armorTonnage: number
  armorPointsTotal: number
  ammoTonnage: number
  ammoBreakdown: AmmoBreakdown
  weaponry: string
  numberOfUnits: number
  bv: number
  sourceBook: string
  introduced: string
  pdfAttachments: PdfAttachment[]
}

export interface MechUnit extends CommonUnitFields {
  type: 'mech'
  walkMp: number
  runMp: number
  jumpMp: number
  engine: string
}

export interface FighterUnit extends CommonUnitFields {
  type: 'fighter'
  safeThrust: number
  maxThrust: number
  fighterType: string
  engine: string
}

export interface TankUnit extends CommonUnitFields {
  type: 'tank'
  crewCount: number
  cruiseMp: number
  flankMp: number
  motiveType: string
}

export interface InfantryUnit extends CommonUnitFields {
  type: 'infantry'
  walkMp: number
  runMp: number
  motiveType: string
  squadSize: number
  totalTroopers: number
}

export interface BattleArmorUnit extends CommonUnitFields {
  type: 'battleArmor'
  walkMp: number
  runMp: number
  motiveType: string
  squadSize: number
  totalTroopers: number
}

export interface SmallShipUnit extends CommonUnitFields {
  type: 'smallShip'
  safeThrust: number
  maxThrust: number
  shape: string
  engine: string
}

export interface DropshipUnit extends CommonUnitFields {
  type: 'dropship'
  mechCapacity: number
  fighterCapacity: number
  superHeavyVehicleCapacity: number
  heavyVehicleCapacity: number
  lightVehicleCapacity: number
  battleArmorCapacity: number
  infantryCapacity: number
  smallCraftCapacity: number
  cargoCapacity: number
  dropcollarUsage: number
}

export interface SpaceShipUnit extends CommonUnitFields {
  type: 'spaceShip'
  dockingCollars: number
  cargoCapacity: number
  smallCraftCapacity: number
  fighterCapacity: number
}

export type MasterUnit =
  | MechUnit
  | FighterUnit
  | TankUnit
  | InfantryUnit
  | BattleArmorUnit
  | SmallShipUnit
  | DropshipUnit
  | SpaceShipUnit

export type CampaignUnit = MasterUnit & {
  storageLocation: string
  sourceMasterId?: string
  nickname?: string
  modelName?: string
}

export interface Force {
  id: string
  name: string
  units: CampaignUnit[]
  pdfAttachments: PdfAttachment[]
}

export interface Supply {
  id: string
  category: SupplyCategory
  name: string
  description: string
  tonnage: number
  location: string
  armorType?: string
  ammoBreakdown?: AmmoBreakdown
  fuelType?: string
}

export interface Campaign {
  id: string
  name: string
  forces: Force[]
  supplies: Supply[]
  manualLocations: string[]
  locationAttachments: Record<string, PdfAttachment[]>
}

export type DefaultSortField =
  | 'name'
  | 'tonnage'
  | 'bv'
  | 'cost'
  | 'sourceBook'
  | 'introduced'
  | 'armorPointsTotal'
  | 'ammoTonnage'
  | 'numberOfUnits'

export interface AppSettings {
  autoSaveIntervalMinutes: number
  masterListVisible: boolean
  backupsKept: number
  confirmBeforeDelete: boolean
  defaultSort: DefaultSortField
  defaultSortDir: 'asc' | 'desc'
  uiScale: number
  showLaunchQuote: boolean
  openLastCampaignOnStart: boolean
  autoDownloadUpdates: boolean
  colorScheme: ColorSchemeId
  collapsedPanels: Record<string, boolean>
  lastCampaignId?: string
  lastView?: string
}

export interface WindowBounds {
  x?: number
  y?: number
  width: number
  height: number
  maximized?: boolean
}

export interface AppDatabase {
  schemaVersion: number
  seeded: boolean
  masterUnits: MasterUnit[]
  campaigns: Campaign[]
  settings: AppSettings
}

export interface CampaignExportFile {
  format: typeof CAMPAIGN_EXPORT_FORMAT
  formatVersion: number
  exportedAt: string
  campaign: Campaign
  attachments: Record<string, { filename: string; base64: string }>
}

export interface TypeTotals {
  count: number
  tonnage: number
  cost: number
  bv: number
  armorTonnage: number
  armorPointsTotal: number
  ammoTonnage: number
  ammoBreakdown: AmmoBreakdown
}

export interface ForceTotals {
  byType: Record<UnitType, TypeTotals>
  grand: TypeTotals
  tankCrew: number
  battleArmorTroopers: number
  infantryTroopers: number
}

export type WeightClass = 'Light' | 'Medium' | 'Heavy' | 'Assault' | 'Superheavy' | 'Other'

export const COLOR_SCHEME_IDS = [
  'default',
  'diamondShark',
  'ghostBear',
  'jadeFalcon',
  'novaCat',
  'seafox',
  'widowmaker',
  'wolf'
] as const

export type ColorSchemeId = (typeof COLOR_SCHEME_IDS)[number]

export interface LoadSuccess {
  ok: true
  data: AppDatabase
  recoveredFromBackup?: string
}

export interface LoadFailure {
  ok: false
  error: string
  backups: BackupInfo[]
}

export type LoadResult = LoadSuccess | LoadFailure

export interface BackupInfo {
  name: string
  path: string
  savedAt: string
  size: number
}

export interface SaveResult {
  ok: boolean
  error?: string
}

export interface UpdateCheckResult {
  status: 'unavailable' | 'up-to-date' | 'available' | 'error' | 'timeout'
  version?: string
  message: string
}

export interface UpdateStatus {
  phase:
    | 'idle'
    | 'checking'
    | 'available'
    | 'downloading'
    | 'ready'
    | 'portable-available'
    | 'up-to-date'
    | 'unavailable'
    | 'error'
    | 'timeout'
  version?: string
  message: string
  percent?: number
  releaseNotes?: string
  releaseUrl?: string
}
