import { useEffect, useMemo, useRef, useState } from 'react'
import { COMMON_AMMO_TYPES, sumAmmoTonnage } from '@shared/ammo'
import { copyMasterUnitToCampaign } from '@shared/copy'
import { createEmptyMasterUnit, createEmptySupply } from '@shared/defaults'
import { unitDisplayName, unitExpandedTitle } from '@shared/display'
import { createId } from '@shared/ids'
import {
  allCampaignLocations,
  fallbackContentsForRemovedShip,
  locationOptionsForUnit,
  removeManualLocation,
  renameLocationReferences,
  resolveShipLocationName
} from '@shared/locations'
import { filterMasterUnits, sortUnits, type SortField } from '@shared/sortFilter'
import { DEFAULT_SETTINGS, normalizeSettings } from '@shared/settings'
import { ensureCampaignSupplies } from '@shared/supplies'
import { computeForceTotals, formatNumber } from '@shared/totals'
import {
  SUPPLY_CATEGORIES,
  SUPPLY_CATEGORY_LABELS,
  UNIT_TYPE_LABELS,
  UNIT_TYPES,
  UNKNOWN_LOCATION,
  type AppDatabase,
  type AppSettings,
  type Campaign,
  type CampaignUnit,
  type Force,
  type LoadFailure,
  type MasterUnit,
  type PdfAttachment,
  type Supply,
  type SupplyCategory,
  type UnitType,
  type UpdateStatus,
  type WeightClass
} from '@shared/types'
import { formatUnitTonnage, weightClassFilterLabel, weightClassesForType } from '@shared/weightClass'
import { colorSchemeOptions } from '@shared/themes'
import { AddUnitsDialog } from './components/AddUnitsDialog'
import { MasterUnitsImportDialog } from './components/MasterUnitsImportDialog'
import { previewMasterUnitsImport, type MasterUnitImportPreview } from '@shared/masterUnitsFile'
import { AmmoBreakdownView } from './components/AmmoBreakdownView'
import { MasterUnitCombobox } from './components/MasterUnitCombobox'
import { PdfViewer } from './components/PdfViewer'
import { UnitEditor } from './components/UnitEditor'
import { generateRosterPdf } from './pdf/generateRoster'

type View =
  | { kind: 'master' }
  | { kind: 'campaigns' }
  | { kind: 'campaign'; campaignId: string; tab: 'forces' | 'supplies' | 'locations' | 'data' }
  | { kind: 'force'; campaignId: string; forceId: string }
  | { kind: 'about' }
  | { kind: 'settings' }

type EditorState =
  | { scope: 'master'; unit: MasterUnit }
  | { scope: 'campaign'; campaignId: string; forceId: string; unit: CampaignUnit }

export default function App() {
  const [db, setDb] = useState<AppDatabase | null>(null)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [loadError, setLoadError] = useState<LoadFailure | null>(null)
  const [view, setView] = useState<View>({ kind: 'master' })
  const [status, setStatus] = useState('Loading…')
  const [dirty, setDirty] = useState(false)
  const [lastSaved, setLastSaved] = useState<string>('')
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [pdfView, setPdfView] = useState<PdfAttachment | null>(null)
  const [appInfo, setAppInfo] = useState({ version: '1.2.0', dataPath: '', launchQuote: '' })
  const [rename, setRename] = useState<{ title: string; value: string; onSave: (value: string) => void } | null>(null)
  const [forcePick, setForcePick] = useState<MasterUnit | null>(null)
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({ phase: 'idle', message: '' })
  const [updatePrompt, setUpdatePrompt] = useState<'download' | 'ready' | null>(null)
  const [masterImport, setMasterImport] = useState<MasterUnitImportPreview | null>(null)
  const [emblemRefresh, setEmblemRefresh] = useState(0)
  const saveTimer = useRef<number | null>(null)
  const dbRef = useRef<AppDatabase | null>(null)
  const settingsRef = useRef(settings)
  const dirtyRef = useRef(false)

  const applySettings = (next: AppSettings) => {
    const normalized = normalizeSettings(next)
    setSettings(normalized)
    settingsRef.current = normalized
    document.documentElement.style.fontSize = `${16 * normalized.uiScale}px`
    document.documentElement.dataset.theme = normalized.colorScheme
    void window.battletech.saveSettings(normalized)
    if (dbRef.current) {
      dbRef.current = { ...dbRef.current, settings: normalized }
      setDb(dbRef.current)
    }
  }

  const saveNow = async () => {
    const current = dbRef.current
    if (!current) return
    const payload = { ...current, settings: settingsRef.current }
    const result = await window.battletech.saveState(payload)
    if (result.ok) {
      dirtyRef.current = false
      setDirty(false)
      const stamp = new Date().toLocaleTimeString()
      setLastSaved(stamp)
      setStatus(`Saved ${stamp}`)
    } else {
      setStatus(`Save failed: ${result.error}`)
    }
  }

  const persist = (next: AppDatabase) => {
    const withSettings = { ...next, settings: settingsRef.current }
    setDb(withSettings)
    dbRef.current = withSettings
    dirtyRef.current = true
    setDirty(true)
    setStatus('Unsaved changes')
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    const delay = settingsRef.current.autoSaveIntervalMinutes * 60 * 1000
    saveTimer.current = window.setTimeout(() => {
      void saveNow()
    }, delay)
  }

  useEffect(() => {
    void (async () => {
      const info = await window.battletech.getAppInfo()
      setAppInfo(info)
      const result = await window.battletech.loadState()
      if (!result.ok) {
        setLoadError(result)
        setStatus('Data recovery required')
        return
      }
      const loadedSettings = normalizeSettings(result.data.settings)
      setSettings(loadedSettings)
      settingsRef.current = loadedSettings
      document.documentElement.style.fontSize = `${16 * loadedSettings.uiScale}px`
      document.documentElement.dataset.theme = loadedSettings.colorScheme
      setDb(result.data)
      dbRef.current = result.data
      setLastSaved(new Date().toLocaleTimeString())
      setStatus(result.recoveredFromBackup ? `Restored from ${result.recoveredFromBackup}` : 'Ready')
      if (loadedSettings.openLastCampaignOnStart && loadedSettings.lastCampaignId) {
        const found = result.data.campaigns.find((c) => c.id === loadedSettings.lastCampaignId)
        if (found) setView({ kind: 'campaign', campaignId: found.id, tab: 'forces' })
        else if (!loadedSettings.masterListVisible) setView({ kind: 'campaigns' })
      } else if (!loadedSettings.masterListVisible) {
        setView({ kind: 'campaigns' })
      }
      void window.battletech.checkForUpdates().then((update) => {
        setUpdateStatus(update)
        if (update.phase === 'available') setUpdatePrompt('download')
        if (update.phase === 'ready') setUpdatePrompt('ready')
        if (update.phase === 'timeout' || update.phase === 'error' || update.phase === 'unavailable') {
          setBanner({ kind: 'error', text: update.message })
        }
        if (update.phase === 'portable-available') setBanner({ kind: 'ok', text: update.message })
      })
    })()
  }, [])

  useEffect(() => {
    const onImport = (event: Event) => {
      const campaign = (event as CustomEvent<Campaign>).detail
      const current = dbRef.current
      if (!current || !campaign) return
      persist({ ...current, campaigns: [...current.campaigns, ensureCampaignSupplies(campaign)] })
      setView({ kind: 'campaign', campaignId: campaign.id, tab: 'forces' })
    }
    window.addEventListener('bt-import', onImport)
    return () => window.removeEventListener('bt-import', onImport)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void saveNow()
      }
      if (event.key === 'Escape') {
        setEditor(null)
        setPdfView(null)
        setRename(null)
      }
    }
    window.addEventListener('keydown', onKey)
    const stop = window.battletech.onFlushSave(() => {
      void saveNow().then(() => window.battletech.notifyCloseReady())
    })
    const stopUpdates = window.battletech.onUpdateStatus((status) => {
      setUpdateStatus(status)
      if (status.phase === 'available') setUpdatePrompt('download')
      if (status.phase === 'ready') setUpdatePrompt('ready')
    })
    return () => {
      window.removeEventListener('keydown', onKey)
      stop()
      stopUpdates()
    }
  }, [])

  useEffect(() => {
    if (view.kind !== 'campaign' && view.kind !== 'force') return
    if (settingsRef.current.lastCampaignId === view.campaignId) return
    const next = { ...settingsRef.current, lastCampaignId: view.campaignId, lastView: view.kind }
    settingsRef.current = next
    setSettings(next)
    void window.battletech.saveSettings(next)
  }, [view])

  const campaign = useMemo(() => {
    if (!db) return null
    if (view.kind === 'campaign' || view.kind === 'force') {
      return db.campaigns.find((c) => c.id === view.campaignId) || null
    }
    return null
  }, [db, view])

  const confirmDelete = (message: string) => !settings.confirmBeforeDelete || confirm(message)

  if (loadError) {
    return (
      <div className="content">
        <div className="panel recovery" data-testid="recovery-screen">
          <div className="panel-h">Data Recovery</div>
          <div className="panel-b">
            <div className="banner error">{loadError.error}</div>
            <p>Your campaign files were not overwritten. Restore the latest automatic backup to continue.</p>
            <div className="toolbar">
              <button className="btn primary" data-testid="restore-backup" onClick={() => {
                void window.battletech.restoreBackup().then((result) => {
                  if (!result.ok) {
                    setBanner({ kind: 'error', text: result.error })
                    return
                  }
                  setLoadError(null)
                  setDb(result.data)
                  dbRef.current = result.data
                  setStatus(`Restored from ${result.recoveredFromBackup}`)
                })
              }}>Restore Latest Backup</button>
              <button className="btn" onClick={() => void window.battletech.openDataFolder()}>Open Data Folder</button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!db) {
    return (
      <div className="content">
        <div className="panel recovery">
          <div className="panel-h">Battletech Logistics</div>
          <div className="panel-b">Loading local data…</div>
        </div>
      </div>
    )
  }

  const updateCampaign = (campaignId: string, updater: (c: Campaign) => Campaign) => {
    persist({
      ...db,
      campaigns: db.campaigns.map((c) => (c.id === campaignId ? updater(c) : c))
    })
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <h1>Battletech Logistics</h1>
          <p>Technical readout · v{appInfo.version}</p>
          {settings.colorScheme !== 'default' && <ClanEmblem scheme={settings.colorScheme} refreshKey={emblemRefresh} />}
        </div>
        <nav className="nav">
          {settings.masterListVisible && (
            <button className={view.kind === 'master' ? 'active' : ''} data-testid="nav-master" onClick={() => setView({ kind: 'master' })}>
              Master Unit List
            </button>
          )}
          <button className={view.kind === 'campaigns' ? 'active' : ''} data-testid="nav-campaigns" onClick={() => setView({ kind: 'campaigns' })}>
            Campaigns
          </button>
          <div className="section-label">Open Campaigns</div>
          <div className="subnav">
            {db.campaigns.map((c) => (
              <button
                key={c.id}
                className={`campaign-link ${campaign?.id === c.id ? 'active' : ''}`}
                onClick={() => setView({ kind: 'campaign', campaignId: c.id, tab: 'forces' })}
              >
                {c.name}
              </button>
            ))}
          </div>
          <button className={view.kind === 'settings' ? 'active' : ''} data-testid="nav-settings" onClick={() => setView({ kind: 'settings' })}>
            Settings
          </button>
          <button className={view.kind === 'about' ? 'active' : ''} onClick={() => setView({ kind: 'about' })}>
            Data & Updates
          </button>
        </nav>
        <div className="sidebar-footer">
          <button className="btn primary" data-testid="manual-save" title="Save now (Ctrl+S)" onClick={() => void saveNow()}>
            Save
          </button>
          <button
            className="btn gold"
            data-testid="check-updates"
            onClick={() => {
              void window.battletech.checkForUpdates().then((result) => {
                setUpdateStatus(result)
                if (result.phase === 'available') setUpdatePrompt('download')
                if (result.phase === 'ready') setUpdatePrompt('ready')
                if (result.phase === 'up-to-date' || result.phase === 'unavailable' || result.phase === 'error' || result.phase === 'timeout' || result.phase === 'portable-available') {
                  setBanner({ kind: result.phase === 'error' || result.phase === 'timeout' ? 'error' : 'ok', text: result.message })
                }
              })
            }}
          >
            Check for updates
          </button>
          <div className="small muted" data-testid="save-indicator">
            {dirty ? 'Unsaved changes' : lastSaved ? `Saved ${lastSaved}` : status}
          </div>
        </div>
      </aside>

      <section className="main">
        <header className="topbar">
          <div>
            <h2>{titleFor(view, campaign)}</h2>
            {settings.showLaunchQuote && appInfo.launchQuote && (
              <div className="meta" data-testid="launch-quote">{appInfo.launchQuote}</div>
            )}
          </div>
        </header>
        {banner && (
          <div className={`banner ${banner.kind} top-banner`}>
            <span>{banner.text}</span>
            {updateStatus.phase === 'portable-available' && (
              <button className="btn" data-testid="open-release-page" onClick={() => void window.battletech.openReleasePage()}>Open GitHub release</button>
            )}
            <button className="btn" onClick={() => setBanner(null)}>Dismiss</button>
          </div>
        )}
        {updateStatus.phase === 'downloading' && (
          <div className="update-progress top-banner" data-testid="update-progress">
            <span>{updateStatus.message} {updateStatus.percent ?? 0}%</span>
            <div className="update-bar"><div style={{ width: `${updateStatus.percent ?? 0}%` }} /></div>
          </div>
        )}
        {updateStatus.phase === 'ready' && updatePrompt !== 'ready' && (
          <div className="banner ok top-banner">
            <span>Version {updateStatus.version} is ready to install. It will install when you quit.</span>
            <button className="btn primary" data-testid="restart-now-banner" onClick={() => void window.battletech.installUpdate()}>Restart now</button>
          </div>
        )}
        <div className="content">
          {view.kind === 'master' && settings.masterListVisible && (
            <MasterList
              db={db}
              settings={settings}
              confirmDelete={confirmDelete}
              onChange={persist}
              onEdit={(unit) => setEditor({ scope: 'master', unit })}
              onAddToForce={(unit) => {
                const forces = db.campaigns.flatMap((campaign) => campaign.forces.map((force) => ({ campaign, force })))
                if (forces.length > 1) {
                  setForcePick(unit)
                  return
                }
                addMasterToForce(db, unit, persist, setView, setBanner)
              }}
              onTogglePanel={(key) => applySettings({
                ...settingsRef.current,
                collapsedPanels: { ...settingsRef.current.collapsedPanels, [key]: !settingsRef.current.collapsedPanels[key] }
              })}
              onImport={() => void startMasterImport(db, setMasterImport, setBanner)}
              onExport={() => void window.battletech.exportMasterUnits(db.masterUnits).then((result) => {
                if (result?.ok) setBanner({ kind: 'ok', text: `Master units exported to ${result.path}` })
              })}
            />
          )}
          {view.kind === 'campaigns' && (
            <CampaignList db={db} confirmDelete={confirmDelete} onChange={persist} onOpen={(id) => setView({ kind: 'campaign', campaignId: id, tab: 'forces' })} />
          )}
          {view.kind === 'campaign' && campaign && (
            <CampaignScreen
              campaign={campaign}
              tab={view.tab}
              confirmDelete={confirmDelete}
              onTab={(tab) => setView({ kind: 'campaign', campaignId: campaign.id, tab })}
              onChange={(next) => updateCampaign(campaign.id, () => next)}
              onOpenForce={(forceId) => setView({ kind: 'force', campaignId: campaign.id, forceId })}
              onRenameForce={(force) => setRename({
                title: 'Rename Force',
                value: force.name,
                onSave: (name) => updateCampaign(campaign.id, (c) => ({
                  ...c,
                  forces: c.forces.map((f) => (f.id === force.id ? { ...f, name } : f))
                }))
              })}
              onViewPdf={setPdfView}
              onBanner={setBanner}
              onRenameLocation={(location) => setRename({
                title: 'Rename Location',
                value: location,
                onSave: (name) => updateCampaign(campaign.id, (c) => renameLocationReferences(c, location, name))
              })}
              settings={settings}
              onTogglePanel={(key) => applySettings({
                ...settingsRef.current,
                collapsedPanels: { ...settingsRef.current.collapsedPanels, [key]: !settingsRef.current.collapsedPanels[key] }
              })}
            />
          )}
          {view.kind === 'force' && campaign && (
            <ForceScreen
              campaign={campaign}
              force={campaign.forces.find((f) => f.id === view.forceId) || null}
              masterUnits={db.masterUnits}
              settings={settings}
              confirmDelete={confirmDelete}
              onTogglePanel={(key) => applySettings({
                ...settingsRef.current,
                collapsedPanels: { ...settingsRef.current.collapsedPanels, [key]: !settingsRef.current.collapsedPanels[key] }
              })}
              onBack={() => setView({ kind: 'campaign', campaignId: campaign.id, tab: 'forces' })}
              onChange={(next) => updateCampaign(campaign.id, () => next)}
              onEdit={(unit) => setEditor({ scope: 'campaign', campaignId: campaign.id, forceId: view.forceId, unit })}
              onNickname={(unit) => setRename({
                title: 'Nickname Unit',
                value: unit.nickname || '',
                onSave: (nickname) => updateCampaign(campaign.id, (c) => {
                  const previous = unit
                  let next: Campaign = {
                    ...c,
                    forces: c.forces.map((f) => ({
                      ...f,
                      units: f.units.map((u) => (u.id === unit.id ? { ...u, nickname, modelName: u.modelName || u.name } : u))
                    }))
                  }
                  if (previous.type === 'dropship' || previous.type === 'spaceShip') {
                    const updated = next.forces.flatMap((f) => f.units).find((u) => u.id === unit.id)!
                    next = renameLocationReferences(next, resolveShipLocationName(c, previous), resolveShipLocationName(next, updated))
                  }
                  return next
                })
              })}
              onViewPdf={setPdfView}
            />
          )}
          {view.kind === 'about' && (
            <AboutScreen
              dataPath={appInfo.dataPath}
              version={appInfo.version}
              campaigns={db.campaigns}
              onBanner={setBanner}
              onImportMaster={() => void startMasterImport(db, setMasterImport, setBanner)}
              onExportMaster={() => void window.battletech.exportMasterUnits(db.masterUnits).then((result) => {
                if (result?.ok) setBanner({ kind: 'ok', text: `Master units exported to ${result.path}` })
              })}
            />
          )}
          {view.kind === 'settings' && (
            <SettingsScreen settings={settings} onChange={applySettings} onEmblemsChanged={() => setEmblemRefresh((value) => value + 1)} onBanner={setBanner} onTogglePanel={(key) => applySettings({
              ...settingsRef.current,
              collapsedPanels: { ...settingsRef.current.collapsedPanels, [key]: !settingsRef.current.collapsedPanels[key] }
            })} />
          )}
        </div>
      </section>

      {editor && (
        <UnitEditor
          unit={editor.unit}
          locationOptions={
            editor.scope === 'campaign'
              ? locationOptionsForUnit(db.campaigns.find((c) => c.id === editor.campaignId)!, editor.unit.type)
              : undefined
          }
          onChange={(unit) => setEditor({ ...editor, unit: unit as never })}
          onCancel={() => setEditor(null)}
          onSave={() => {
            if (editor.scope === 'master') {
              const exists = db.masterUnits.some((u) => u.id === editor.unit.id)
              persist({
                ...db,
                masterUnits: exists
                  ? db.masterUnits.map((u) => (u.id === editor.unit.id ? editor.unit : u))
                  : [...db.masterUnits, editor.unit]
              })
            } else {
              updateCampaign(editor.campaignId, (c) => {
                const previous = c.forces.flatMap((f) => f.units).find((u) => u.id === editor.unit.id)
                const saved = { ...(editor.unit as CampaignUnit), modelName: (editor.unit as CampaignUnit).modelName || editor.unit.name }
                let next: Campaign = {
                  ...c,
                  forces: c.forces.map((f) =>
                    f.id !== editor.forceId
                      ? f
                      : {
                          ...f,
                          units: f.units.some((u) => u.id === editor.unit.id)
                            ? f.units.map((u) => (u.id === editor.unit.id ? saved : u))
                            : [...f.units, saved]
                        }
                  )
                }
                if (previous && (previous.type === 'dropship' || previous.type === 'spaceShip')) {
                  next = renameLocationReferences(next, resolveShipLocationName(c, previous), resolveShipLocationName(next, saved))
                }
                return next
              })
            }
            setEditor(null)
          }}
        />
      )}

      {pdfView && (
        <div className="modal-back">
          <div className="modal">
            <div className="panel-h">
              <span>PDF Viewer</span>
              <button className="btn" onClick={() => setPdfView(null)}>Close</button>
            </div>
            <div className="panel-b">
              <PdfViewer storedName={pdfView.storedName} filename={pdfView.filename} />
            </div>
          </div>
        </div>
      )}

      {masterImport && db && (
        <MasterUnitsImportDialog
          preview={masterImport}
          existing={db.masterUnits}
          onCancel={() => setMasterImport(null)}
          onImport={(masterUnits, summary) => {
            persist({ ...db, masterUnits })
            setMasterImport(null)
            setBanner({ kind: 'ok', text: `${summary}. Existing units were kept.` })
          }}
        />
      )}

      {forcePick && (
        <div className="modal-back">
          <div className="modal" data-testid="choose-force-dialog">
            <div className="panel-h"><span>Add {forcePick.name} to a force</span></div>
            <div className="panel-b">
              {db.campaigns.flatMap((campaign) => campaign.forces.map((force) => (
                <button
                  key={force.id}
                  className="btn"
                  style={{ display: 'block', marginBottom: 6 }}
                  onClick={() => {
                    const copy = copyMasterUnitToCampaign(forcePick)
                    persist({
                      ...db,
                      campaigns: db.campaigns.map((item) => {
                        if (item.id !== campaign.id) return item
                        return {
                          ...item,
                          forces: item.forces.map((entry) => entry.id === force.id ? { ...entry, units: [...entry.units, copy] } : entry)
                        }
                      })
                    })
                    setForcePick(null)
                    setView({ kind: 'force', campaignId: campaign.id, forceId: force.id })
                  }}
                >
                  {campaign.name} · {force.name}
                </button>
              )))}
              <button className="btn" onClick={() => setForcePick(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {updatePrompt && updateStatus.version && (
        <div className="modal-back">
          <div className="modal" data-testid="update-prompt">
            <div className="panel-h"><span>{updatePrompt === 'ready' ? `Version ${updateStatus.version} is ready to install.` : `Version ${updateStatus.version} is available.`}</span></div>
            <div className="panel-b">
              {updateStatus.releaseNotes && <pre className="release-notes" data-testid="release-notes">{updateStatus.releaseNotes}</pre>}
              <div className="toolbar">
                {updatePrompt === 'download' && (
                  <button className="btn primary" data-testid="download-update" onClick={() => {
                    setUpdatePrompt(null)
                    void window.battletech.downloadUpdate()
                  }}>Download</button>
                )}
                {updatePrompt === 'ready' && (
                  <button className="btn primary" data-testid="restart-now" onClick={() => void window.battletech.installUpdate()}>Restart now</button>
                )}
                <button className="btn" data-testid="update-later" onClick={() => setUpdatePrompt(null)}>Later</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {rename && (
        <RenameDialog
          title={rename.title}
          value={rename.value}
          onCancel={() => setRename(null)}
          onSave={(value) => {
            rename.onSave(value)
            setRename(null)
          }}
        />
      )}
    </div>
  )
}

function titleFor(view: View, campaign: Campaign | null): string {
  if (view.kind === 'master') return 'Master Unit List'
  if (view.kind === 'campaigns') return 'Campaigns'
  if (view.kind === 'about') return 'Data & Updates'
  if (view.kind === 'settings') return 'Settings'
  if (view.kind === 'force') return campaign ? `${campaign.name} · Force` : 'Force'
  return campaign ? campaign.name : 'Campaign'
}

function addMasterToForce(
  db: AppDatabase,
  unit: MasterUnit,
  persist: (db: AppDatabase) => void,
  setView: (view: View) => void,
  setBanner: (b: { kind: 'ok' | 'error'; text: string }) => void
) {
  if (db.campaigns.length === 0) {
    setBanner({ kind: 'error', text: 'Create a campaign and a force before adding units from the Master List.' })
    return
  }
  const campaign = db.campaigns[0]
  if (campaign.forces.length === 0) {
    setBanner({ kind: 'error', text: 'Create a force in the campaign before adding units.' })
    return
  }
  const copy = copyMasterUnitToCampaign(unit)
  persist({
    ...db,
    campaigns: db.campaigns.map((c, i) =>
      i === 0 ? { ...c, forces: c.forces.map((f, fi) => (fi === 0 ? { ...f, units: [...f.units, copy] } : f)) } : c
    )
  })
  setView({ kind: 'force', campaignId: campaign.id, forceId: campaign.forces[0].id })
  setBanner({ kind: 'ok', text: `${unit.name} copied into ${campaign.forces[0].name}. Master List data was not changed.` })
}

function MasterList({
  db, settings, confirmDelete, onChange, onEdit, onAddToForce, onTogglePanel, onImport, onExport
}: {
  db: AppDatabase
  settings: AppSettings
  confirmDelete: (message: string) => boolean
  onChange: (db: AppDatabase) => void
  onEdit: (unit: MasterUnit) => void
  onAddToForce: (unit: MasterUnit) => void
  onTogglePanel: (key: string) => void
  onImport: () => void
  onExport: () => void
}) {
  const [type, setType] = useState<UnitType | 'all'>('all')
  const [search, setSearch] = useState('')
  const [weight, setWeight] = useState<WeightClass | 'All'>('All')
  const [sort, setSort] = useState<SortField>(settings.defaultSort)
  const [dir, setDir] = useState<'asc' | 'desc'>(settings.defaultSortDir)
  const [selected, setSelected] = useState<string | null>(null)
  const filtered = sortUnits(filterMasterUnits(db.masterUnits, { type, search, weightClass: type === 'all' ? 'All' : weight }), sort, dir)
  const selectedUnit = db.masterUnits.find((u) => u.id === selected) || null
  const weightOptions = type === 'all' ? [] : weightClassesForType(type)

  return (
    <>
      <div className="panel">
        <div className="panel-h">
          <span>Filters & Sorting</span>
          <span>
            <button className="btn" data-testid="import-master-units" onClick={onImport}>Import Master Units</button>
            <button className="btn" data-testid="export-master-units" onClick={onExport}>Export Master Units</button>
            <button className="btn primary" data-testid="add-master-unit" onClick={() => onEdit(createEmptyMasterUnit(type === 'all' ? 'mech' : type))}>Add Unit</button>
          </span>
        </div>
        <div className="panel-b">
          <div className="filters">
            <select data-testid="filter-type" value={type} onChange={(e) => { setType(e.target.value as UnitType | 'all'); setWeight('All') }}>
              <option value="all">All types</option>
              {UNIT_TYPES.map((t) => <option key={t} value={t}>{UNIT_TYPE_LABELS[t]}</option>)}
            </select>
            <input className="search-input" data-testid="filter-search" placeholder="Search name, type, book, weapons" value={search} onChange={(e) => setSearch(e.target.value)} />
            {weightOptions.length > 0 && (
              <select data-testid="filter-weight" value={weight} onChange={(e) => setWeight(e.target.value as WeightClass | 'All')}>
                <option value="All">All weight classes</option>
                {weightOptions.map((w) => <option key={w} value={w}>{type === 'all' ? w : weightClassFilterLabel(type, w)}</option>)}
              </select>
            )}
            <select value={sort} onChange={(e) => setSort(e.target.value as SortField)}>
              <option value="name">Sort: Name</option>
              <option value="tonnage">Sort: Tonnage</option>
              <option value="bv">Sort: BV</option>
              <option value="cost">Sort: Cost</option>
              <option value="sourceBook">Sort: Source Book</option>
              <option value="introduced">Sort: Introduced</option>
            </select>
            <button className="btn" onClick={() => setDir(dir === 'asc' ? 'desc' : 'asc')}>{dir === 'asc' ? 'Ascending' : 'Descending'}</button>
          </div>
        </div>
      </div>
      {filtered.length === 0 && <p className="muted">No units match the current filters.</p>}
      {UNIT_TYPES.map((unitType) => {
        const rows = filtered.filter((unit) => unit.type === unitType)
        if (rows.length === 0) return null
        const key = `master:${unitType}`
        const collapsed = Boolean(settings.collapsedPanels[key])
        return (
          <div className="panel" key={unitType}>
            <button className="panel-h collapse-h" data-testid={`collapse-master-${unitType}`} onClick={() => onTogglePanel(key)}>
              <span>{collapsed ? '▸' : '▾'} {UNIT_TYPE_LABELS[unitType]} ({rows.length})</span>
            </button>
            {!collapsed && (
              <div className="panel-b" style={{ overflowX: 'auto' }}>
                <table className="spec" data-testid={unitType === 'mech' ? 'master-table' : `master-table-${unitType}`}>
                  <thead>
                    <tr>
                      <th>Name</th><th className="num">Tons</th><th className="num">BV</th><th className="num">Cost</th>
                      <th>Source</th><th>Introduced</th><th>Weapons</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((unit) => (
                      <tr key={unit.id} className={selected === unit.id ? 'selected' : ''} onClick={() => setSelected(unit.id)}>
                        <td>{unit.name}</td>
                        <td className="num">{formatUnitTonnage(unit.type, unit.tonnage)}</td>
                        <td className="num">{unit.bv}</td>
                        <td className="num">{formatNumber(unit.cost, 0)}</td>
                        <td className="source">{unit.sourceBook}</td>
                        <td>{unit.introduced}</td>
                        <td>{unit.weaponry}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}
      {selectedUnit && (
      <div className="panel">
        <div className="panel-b">
            <div className="toolbar" style={{ marginTop: 10 }}>
              <button className="btn" data-testid="edit-master-unit" onClick={() => onEdit(selectedUnit)}>Edit</button>
              <button className="btn primary" data-testid="add-to-force" onClick={() => onAddToForce(selectedUnit)}>Add to Force</button>
              <button className="btn danger" onClick={() => {
                if (!confirmDelete(`Delete ${selectedUnit.name} from the Master List? Campaign copies are not affected.`)) return
                onChange({ ...db, masterUnits: db.masterUnits.filter((u) => u.id !== selectedUnit.id) })
                setSelected(null)
              }}>Delete</button>
              <AttachButtons attachments={selectedUnit.pdfAttachments} onChange={(pdfAttachments) => onChange({
                ...db,
                masterUnits: db.masterUnits.map((u) => (u.id === selectedUnit.id ? { ...u, pdfAttachments } : u))
              })} />
            </div>
        </div>
      </div>
      )}
    </>
  )
}

function CampaignList({ db, confirmDelete, onChange, onOpen }: {
  db: AppDatabase
  confirmDelete: (message: string) => boolean
  onChange: (db: AppDatabase) => void
  onOpen: (id: string) => void
}) {
  const [name, setName] = useState('')
  return (
    <div className="panel">
      <div className="panel-h"><span>Campaign Roster</span></div>
      <div className="panel-b">
        <form className="toolbar" onSubmit={(e) => {
          e.preventDefault()
          const campaign = ensureCampaignSupplies({
            id: createId('camp'),
            name: name.trim() || 'New Campaign',
            forces: [],
            supplies: [],
            manualLocations: [],
            locationAttachments: {}
          })
          onChange({ ...db, campaigns: [...db.campaigns, campaign] })
          setName('')
          onOpen(campaign.id)
        }}>
          <input data-testid="campaign-name" placeholder="New campaign name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary" data-testid="create-campaign" type="submit">Create Campaign</button>
        </form>
        {db.campaigns.length === 0 && <p className="muted">No campaigns yet. Create one to start a roster.</p>}
        <table className="spec">
          <thead><tr><th>Name</th><th className="num">Forces</th><th className="num">Supplies</th><th></th></tr></thead>
          <tbody>
            {db.campaigns.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td className="num">{c.forces.length}</td>
                <td className="num">{c.supplies.length}</td>
                <td>
                  <button className="btn" onClick={() => onOpen(c.id)}>Open</button>
                  <button className="btn danger" style={{ marginLeft: 6 }} onClick={() => {
                    if (!confirmDelete(`Delete campaign ${c.name}?`)) return
                    onChange({ ...db, campaigns: db.campaigns.filter((x) => x.id !== c.id) })
                  }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function CampaignScreen({
  campaign, tab, confirmDelete, onTab, onChange, onOpenForce, onRenameForce, onViewPdf, onBanner, onRenameLocation, settings, onTogglePanel
}: {
  campaign: Campaign
  tab: 'forces' | 'supplies' | 'locations' | 'data'
  confirmDelete: (message: string) => boolean
  onTab: (tab: 'forces' | 'supplies' | 'locations' | 'data') => void
  onChange: (campaign: Campaign) => void
  onOpenForce: (forceId: string) => void
  onRenameForce: (force: Force) => void
  onViewPdf: (att: PdfAttachment) => void
  onBanner: (b: { kind: 'ok' | 'error'; text: string }) => void
  onRenameLocation: (location: string) => void
  settings: AppSettings
  onTogglePanel: (key: string) => void
}) {
  const [forceName, setForceName] = useState('')
  const [append, setAppend] = useState(true)
  return (
    <>
      <div className="toolbar">
        <button className={`btn ${tab === 'forces' ? 'primary' : ''}`} data-testid="tab-forces" onClick={() => onTab('forces')}>Forces</button>
        <button className={`btn ${tab === 'supplies' ? 'primary' : ''}`} data-testid="tab-supplies" onClick={() => onTab('supplies')}>Supplies / Inventory</button>
        <button className={`btn ${tab === 'locations' ? 'primary' : ''}`} data-testid="tab-locations" onClick={() => onTab('locations')}>Storage Locations</button>
        <button className={`btn ${tab === 'data' ? 'primary' : ''}`} data-testid="tab-data" onClick={() => onTab('data')}>Export / PDF</button>
      </div>
      {tab === 'forces' && (
        <div className="panel">
          <div className="panel-h"><span>Forces</span></div>
          <div className="panel-b">
            <form className="toolbar" onSubmit={(e) => {
              e.preventDefault()
              const force: Force = { id: createId('force'), name: forceName.trim() || 'New Force', units: [], pdfAttachments: [] }
              onChange({ ...campaign, forces: [...campaign.forces, force] })
              setForceName('')
              onOpenForce(force.id)
            }}>
              <input data-testid="force-name" placeholder="New force name" value={forceName} onChange={(e) => setForceName(e.target.value)} />
              <button className="btn primary" data-testid="create-force" type="submit">Create Force</button>
            </form>
            {campaign.forces.length === 0 && <p className="muted">No forces yet. Create one, then add units from the Master List dropdown on the force page.</p>}
            <table className="spec">
              <thead><tr><th>Force</th><th className="num">Units</th><th></th></tr></thead>
              <tbody>
                {campaign.forces.map((force) => (
                  <tr key={force.id} onDoubleClick={() => onOpenForce(force.id)}>
                    <td data-testid={`force-name-${force.name}`}>{force.name}</td>
                    <td className="num">{force.units.length}</td>
                    <td>
                      <button className="btn" data-testid={`open-force-${force.name}`} onClick={() => onOpenForce(force.id)}>Open</button>
                      <button className="btn" data-testid={`rename-force-${force.name}`} onClick={() => onRenameForce(force)}>Rename</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <CampaignSuppliesSummary campaign={campaign} />
          </div>
        </div>
      )}
      {tab === 'supplies' && <SuppliesPanel campaign={campaign} confirmDelete={confirmDelete} onChange={onChange} settings={settings} onTogglePanel={onTogglePanel} />}
      {tab === 'locations' && <LocationsPanel campaign={campaign} confirmDelete={confirmDelete} onChange={onChange} onViewPdf={onViewPdf} onRename={onRenameLocation} settings={settings} onTogglePanel={onTogglePanel} />}
      {tab === 'data' && (
        <div className="panel">
          <div className="panel-h"><span>Campaign Data & Roster PDF</span></div>
          <div className="panel-b">
            <label className="row">
              <input type="checkbox" data-testid="append-unit-pdfs" checked={append} onChange={(e) => setAppend(e.target.checked)} />
              Append attached unit PDFs at the end of the roster
            </label>
            <div className="toolbar">
              <button className="btn primary" data-testid="generate-roster" onClick={() => {
                void generateRosterPdf(campaign, { appendUnitPdfs: append, readPdf: (storedName) => window.battletech.readPdf(storedName) })
                  .then((bytes) => window.battletech.savePdf(`${campaign.name}-roster.pdf`, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer))
                  .then((result) => { if (result?.ok) onBanner({ kind: 'ok', text: `Roster saved to ${result.path}` }) })
              }}>Generate Roster PDF</button>
              <ExportImportButtons campaign={campaign} onBanner={onBanner} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function ForceScreen({
  campaign, force, masterUnits, settings, confirmDelete, onTogglePanel, onBack, onChange, onEdit, onNickname, onViewPdf
}: {
  campaign: Campaign
  force: Force | null
  masterUnits: MasterUnit[]
  settings: AppSettings
  confirmDelete: (message: string) => boolean
  onTogglePanel: (key: string) => void
  onBack: () => void
  onChange: (campaign: Campaign) => void
  onEdit: (unit: CampaignUnit) => void
  onNickname: (unit: CampaignUnit) => void
  onViewPdf: (att: PdfAttachment) => void
}) {
  const [search, setSearch] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [menu, setMenu] = useState<{ unitId: string; x: number; y: number } | null>(null)
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(null) }
    const click = () => setMenu(null)
    window.addEventListener('keydown', close)
    window.addEventListener('click', click)
    return () => {
      window.removeEventListener('keydown', close)
      window.removeEventListener('click', click)
    }
  }, [])
  if (!force) return <div className="banner error">Force not found.</div>
  const totals = computeForceTotals(force)
  const replaceForce = (nextForce: Force, campaignPatch?: Campaign) => {
    const base = campaignPatch || campaign
    onChange({ ...base, forces: base.forces.map((f) => (f.id === force.id ? nextForce : f)) })
  }
  const totalsKey = `${force.id}:totals`
  const totalsCollapsed = Boolean(settings.collapsedPanels[totalsKey])

  return (
    <>
      <div className="toolbar">
        <button className="btn" onClick={onBack}>Back to Forces</button>
        <MasterUnitCombobox units={masterUnits} onAdd={(master) => replaceForce({ ...force, units: [...force.units, copyMasterUnitToCampaign(master)] })} />
        <button className="btn primary" data-testid="open-add-units" onClick={() => setPickerOpen(true)}>Add Units</button>
        <input data-testid="force-unit-search" placeholder="Filter units in this force" value={search} onChange={(e) => setSearch(e.target.value)} />
        <AttachButtons attachments={force.pdfAttachments} onChange={(pdfAttachments) => replaceForce({ ...force, pdfAttachments })} onView={onViewPdf} />
      </div>

      <div className="panel">
        <button className="panel-h collapse-h" data-testid="collapse-totals" onClick={() => onTogglePanel(totalsKey)}>
          <span>{totalsCollapsed ? '▸' : '▾'} Force Totals · {force.name}</span>
        </button>
        {!totalsCollapsed && (
          <div className="panel-b">
            <TotalsBlock totals={totals.grand} />
            <div className="stat-grid" style={{ marginTop: 8 }}>
              <Stat k="Tank Crew" v={String(totals.tankCrew)} />
              <Stat k="Battle Armor Troopers" v={String(totals.battleArmorTroopers)} />
              <Stat k="Infantry Troopers" v={String(totals.infantryTroopers)} />
            </div>
          </div>
        )}
      </div>

      {UNIT_TYPES.map((type) => {
        const units = force.units.filter((u) => u.type === type && `${unitDisplayName(u)} ${u.name} ${u.weaponry}`.toLowerCase().includes(search.toLowerCase()))
        if (force.units.filter((u) => u.type === type).length === 0) return null
        const key = `${force.id}:${type}`
        const collapsed = Boolean(settings.collapsedPanels[key])
        return (
          <div className="panel" key={type}>
            <button className="panel-h collapse-h" data-testid={`collapse-${type}`} onClick={() => onTogglePanel(key)}>
              <span>{collapsed ? '▸' : '▾'} {UNIT_TYPE_LABELS[type]}</span>
            </button>
            {!collapsed && (
              <div className="panel-b">
                <TotalsBlock totals={totals.byType[type]} />
                {units.length === 0 && <p className="muted">No units of this type match the filter.</p>}
                <table className="spec" data-testid={`force-table-${type}`}>
                  <thead>
                    <tr>
                      <th>Name</th><th className="num">Tons</th><th className="num">BV</th><th className="num">Cost</th>
                      <th>Location</th><th>Weapons</th><th className="num">Units</th><th></th><th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {units.map((unit) => (
                      <ForceUnitRows
                        key={unit.id}
                        unit={unit}
                        campaign={campaign}
                        expanded={Boolean(expanded[unit.id])}
                        onToggle={() => setExpanded((prev) => ({ ...prev, [unit.id]: !prev[unit.id] }))}
                        onLocation={(storageLocation) => replaceForce({ ...force, units: force.units.map((u) => u.id === unit.id ? { ...u, storageLocation } : u) })}
                        onCount={(numberOfUnits) => replaceForce({ ...force, units: force.units.map((u) => u.id === unit.id ? { ...u, numberOfUnits } : u) })}
                        onMenu={(x, y) => {
              const estimatedHeight = 36 * (5 + (unit.pdfAttachments || []).length)
              const top = y + estimatedHeight > window.innerHeight - 8 ? Math.max(8, y - estimatedHeight - 28) : y
              setMenu({ unitId: unit.id, x, y: top })
            }}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })}

      {menu && (() => {
        const unit = force.units.find((u) => u.id === menu.unitId)
        if (!unit) return null
        return (
          <div className="row-menu" data-testid="unit-row-menu" style={{ left: menu.x, top: menu.y }} onClick={(e) => e.stopPropagation()}>
            <button onClick={() => { onEdit(unit); setMenu(null) }}>Edit</button>
            <button data-testid="nickname-unit" onClick={() => { onNickname(unit); setMenu(null) }}>Nickname</button>
            <button onClick={() => {
              void window.battletech.attachPdf().then((att) => {
                if (!att) return
                replaceForce({ ...force, units: force.units.map((u) => u.id === unit.id ? { ...u, pdfAttachments: [...(u.pdfAttachments || []), att] } : u) })
              })
              setMenu(null)
            }}>Attach PDF</button>
            {(unit.pdfAttachments || []).map((att) => (
              <button key={att.id} data-testid="view-unit-pdf" onClick={() => { onViewPdf(att); setMenu(null) }}>View {att.filename}</button>
            ))}
            <button className="danger-text" onClick={() => {
              if (!confirmDelete(`Remove ${unitDisplayName(unit)} from this force?`)) return
              let nextCampaign = campaign
              if (unit.type === 'dropship' || unit.type === 'spaceShip') nextCampaign = fallbackContentsForRemovedShip(campaign, unit)
              onChange({ ...nextCampaign, forces: nextCampaign.forces.map((f) => f.id === force.id ? { ...force, units: force.units.filter((u) => u.id !== unit.id) } : f) })
              setMenu(null)
            }}>Remove</button>
          </div>
        )
      })()}

      {pickerOpen && (
        <AddUnitsDialog
          units={masterUnits}
          onCancel={() => setPickerOpen(false)}
          onAdd={(selected, quantity) => {
            const copies = selected.flatMap((master) => Array.from({ length: quantity }, () => copyMasterUnitToCampaign(master)))
            replaceForce({ ...force, units: [...force.units, ...copies] })
            setPickerOpen(false)
          }}
        />
      )}

    </>
  )
}

function CampaignSuppliesSummary({ campaign }: { campaign: Campaign }) {
  return (
    <div className="panel" data-testid="campaign-supplies" style={{ marginTop: 12 }}>
      <div className="panel-h"><span>Campaign Supplies</span></div>
      <div className="panel-b">
        {campaign.supplies.length === 0 && <p className="muted">No supplies recorded for this campaign.</p>}
        <table className="spec">
          <thead><tr><th>Category</th><th>Name</th><th className="num">Tons</th><th>Location</th><th>Notes</th></tr></thead>
          <tbody>
            {campaign.supplies.map((s) => (
              <tr key={s.id}>
                <td>{SUPPLY_CATEGORY_LABELS[s.category]}</td>
                <td>{s.name}</td>
                <td className="num">{s.tonnage}</td>
                <td>{s.location}</td>
                <td>
                  {s.category === 'extraAmmo'
                    ? <AmmoBreakdownView breakdown={s.ammoBreakdown} testId={`force-supply-ammo-${s.id}`} includeZero />
                    : s.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ForceUnitRows({
  unit, campaign, expanded, onToggle, onLocation, onCount, onMenu
}: {
  unit: CampaignUnit
  campaign: Campaign
  expanded: boolean
  onToggle: () => void
  onLocation: (value: string) => void
  onCount: (value: number) => void
  onMenu: (x: number, y: number) => void
}) {
  return (
    <>
      <tr>
        <td onDoubleClick={onToggle} data-testid={`unit-name-${unit.name}`}>{unitDisplayName(unit)}</td>
        <td className="num">{formatUnitTonnage(unit.type, unit.tonnage)}</td>
        <td className="num">{unit.bv}</td>
        <td className="num">{formatNumber(unit.cost, 0)}</td>
        <td>
          <select data-testid={`location-${unit.name}`} value={unit.storageLocation || UNKNOWN_LOCATION} onChange={(e) => onLocation(e.target.value)}>
            {locationOptionsForUnit(campaign, unit.type).map((loc) => <option key={loc} value={loc}>{loc}</option>)}
            {!locationOptionsForUnit(campaign, unit.type).includes(unit.storageLocation) && <option value={unit.storageLocation}>{unit.storageLocation}</option>}
          </select>
        </td>
        <td>{unit.weaponry}</td>
        <td className="num">
          <input className="units-input" data-testid={`units-${unit.name}`} type="number" min={1} value={unit.numberOfUnits || 1} onChange={(e) => onCount(Math.max(1, Number(e.target.value) || 1))} />
        </td>
        <td>
          <button className="btn icon-btn" title={expanded ? 'Collapse unit details' : 'Expand unit details'} data-testid={`expand-${unit.name}`} onClick={onToggle}>
            {expanded ? '▾' : '▸'}
          </button>
        </td>
        <td>
          <button className="btn icon-btn" title="Unit actions" data-testid={`menu-${unit.name}`} onClick={(e) => {
            e.stopPropagation()
            const rect = (e.currentTarget as HTMLButtonElement).getBoundingClientRect()
            onMenu(Math.max(8, rect.right - 180), rect.bottom + 4)
          }}>⋯</button>
        </td>
      </tr>
      {expanded && (
        <tr className="detail-row" data-testid={`details-${unit.name}`}>
          <td colSpan={9}>
            <strong>{unitExpandedTitle(unit)}</strong>
            <div className="detail-grid">
              <span>Model: {unit.modelName || unit.name}</span>
              <span>Type: {UNIT_TYPE_LABELS[unit.type]}</span>
              <span>Tons: {formatUnitTonnage(unit.type, unit.tonnage)}</span>
              <span>Armor tons: {unit.armorTonnage}</span>
              <span>Armor points: {unit.armorPointsTotal}</span>
              <span>Ammo tons: {unit.ammoTonnage}</span>
              <span className="ammo-span">Ammo<AmmoBreakdownView breakdown={unit.ammoBreakdown} testId={`unit-ammo-${unit.name}`} /></span>
              <span>Source: {unit.sourceBook || '—'}</span>
              <span>Introduced: {unit.introduced || '—'}</span>
              <span>Weapons: {unit.weaponry || '—'}</span>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

function SuppliesPanel({ campaign, confirmDelete, onChange, settings, onTogglePanel }: { campaign: Campaign; confirmDelete: (message: string) => boolean; onChange: (c: Campaign) => void; settings: AppSettings; onTogglePanel: (key: string) => void }) {
  const [category, setCategory] = useState<SupplyCategory>('rations')
  const locations = allCampaignLocations(campaign)
  const update = (supply: Supply) => onChange({ ...campaign, supplies: campaign.supplies.map((s) => (s.id === supply.id ? supply : s)) })

  return (
    <div className="panel" data-testid="supplies-page">
      <div className="panel-h"><span>Supplies / Inventory</span></div>
      <div className="panel-b">
        <div className="toolbar">
          <select data-testid="supply-category" value={category} onChange={(e) => setCategory(e.target.value as SupplyCategory)}>
            {SUPPLY_CATEGORIES.map((c) => <option key={c} value={c}>{SUPPLY_CATEGORY_LABELS[c]}</option>)}
          </select>
          <button className="btn primary" data-testid="add-supply" onClick={() => onChange({ ...campaign, supplies: [...campaign.supplies, createEmptySupply(category)] })}>Add Supply</button>
        </div>
        {campaign.supplies.map((supply) => {
          const key = `supply:${supply.id}`
          const collapsed = Boolean(settings.collapsedPanels[key])
          return (
          <div key={supply.id} className="panel" style={{ boxShadow: 'none' }}>
            <button className="panel-h collapse-h" data-testid={`collapse-supply-${supply.id}`} onClick={() => onTogglePanel(key)}>
              <span>{collapsed ? '▸' : '▾'} {SUPPLY_CATEGORY_LABELS[supply.category]} · {supply.name}</span>
            </button>
            {!collapsed && <div className="panel-b">
              <div className="form-grid">
                <label>Name<input data-testid="supply-name" value={supply.name} onChange={(e) => update({ ...supply, name: e.target.value })} /></label>
                {supply.category !== 'extraAmmo' && (
                  <label>Tonnage<input type="number" data-testid="supply-tonnage" value={supply.tonnage} onChange={(e) => update({ ...supply, tonnage: Number(e.target.value) })} /></label>
                )}
                <label>
                  Location
                  <select data-testid="supply-location" value={supply.location} onChange={(e) => update({ ...supply, location: e.target.value })}>
                    {locations.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
                  </select>
                </label>
                {supply.category === 'armorPlating' && (
                  <label>Armor Type<input value={supply.armorType || 'Standard'} onChange={(e) => update({ ...supply, armorType: e.target.value })} /></label>
                )}
                {supply.category === 'extraFuel' && (
                  <label>Type<input data-testid="fuel-type" value={supply.fuelType || 'Hydrogen Cells'} onChange={(e) => update({ ...supply, fuelType: e.target.value })} /></label>
                )}
              </div>
              <label className="stack" style={{ marginTop: 8 }}>
                Description
                <textarea data-testid={`supply-desc-${supply.category}`} value={supply.description} onChange={(e) => update({ ...supply, description: e.target.value })} />
              </label>
              {supply.category === 'extraAmmo' && <AmmoFields supply={supply} onChange={update} />}
              <button className="btn danger" style={{ marginTop: 8 }} onClick={() => {
                if (!confirmDelete(`Remove supply ${supply.name || SUPPLY_CATEGORY_LABELS[supply.category]}?`)) return
                onChange({ ...campaign, supplies: campaign.supplies.filter((s) => s.id !== supply.id) })
              }}>Remove</button>
            </div>}
          </div>
          )
        })}
      </div>
    </div>
  )
}

function AmmoFields({ supply, onChange }: { supply: Supply; onChange: (supply: Supply) => void }) {
  const [customName, setCustomName] = useState('')
  const [knownType, setKnownType] = useState('')
  const breakdown = supply.ammoBreakdown || {}
  const rows = Object.keys(breakdown)
  const setTons = (type: string, tons: number) => {
    const next = { ...breakdown, [type]: tons }
    onChange({ ...supply, ammoBreakdown: next, tonnage: sumAmmoTonnage(next) })
  }
  const removeRow = (type: string) => {
    const next = { ...breakdown }
    delete next[type]
    onChange({ ...supply, ammoBreakdown: next, tonnage: sumAmmoTonnage(next) })
  }
  return (
    <div data-testid="ammo-fields">
      {rows.map((type) => (
        <div className="toolbar" key={type}>
          <label>{type}
            <input type="number" data-testid={`ammo-${type}`} value={breakdown[type] || 0} onChange={(e) => setTons(type, Number(e.target.value) || 0)} />
          </label>
          <button className="btn danger" data-testid={`remove-ammo-${type}`} onClick={() => removeRow(type)}>Remove</button>
        </div>
      ))}
      <div className="toolbar">
        <select data-testid="ammo-type-pick" value={knownType} onChange={(e) => setKnownType(e.target.value)}>
          <option value="">Add ammo type</option>
          {COMMON_AMMO_TYPES.filter((type) => !(type in breakdown)).map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        <button className="btn" data-testid="add-ammo-type" onClick={() => {
          if (!knownType) return
          setTons(knownType, 0)
          setKnownType('')
        }}>Add</button>
      </div>
      <form className="toolbar" onSubmit={(e) => {
        e.preventDefault()
        const name = customName.trim()
        if (!name) return
        setTons(name, breakdown[name] || 0)
        setCustomName('')
      }}>
        <input data-testid="custom-ammo-name" placeholder="Custom ammo type" value={customName} onChange={(e) => setCustomName(e.target.value)} />
        <button className="btn" type="submit">Add custom ammo type</button>
      </form>
    </div>
  )
}

function LocationsPanel({ campaign, confirmDelete, onChange, onViewPdf, onRename, settings, onTogglePanel }: {
  campaign: Campaign
  confirmDelete: (message: string) => boolean
  onChange: (c: Campaign) => void
  onViewPdf: (att: PdfAttachment) => void
  onRename: (location: string) => void
  settings: AppSettings
  onTogglePanel: (key: string) => void
}) {
  const [name, setName] = useState('')
  const locations = allCampaignLocations(campaign)
  return (
    <div className="panel">
      <div className="panel-h"><span>Storage Locations Overview</span></div>
      <div className="panel-b">
        <form className="toolbar" onSubmit={(e) => {
          e.preventDefault()
          const trimmed = name.trim()
          if (!trimmed || trimmed === UNKNOWN_LOCATION || campaign.manualLocations.includes(trimmed)) return
          onChange({ ...campaign, manualLocations: [...campaign.manualLocations, trimmed] })
          setName('')
        }}>
          <input data-testid="manual-location" placeholder="Manual location name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary" data-testid="add-location" type="submit">Add Location</button>
        </form>
        {locations.map((location) => {
          const units = campaign.forces.flatMap((f) => f.units.filter((u) => (u.storageLocation || UNKNOWN_LOCATION) === location).map((u) => ({ ...u, forceName: f.name })))
          const supplies = campaign.supplies.filter((s) => (s.location || UNKNOWN_LOCATION) === location)
          const atts = campaign.locationAttachments[location] || []
          const manual = campaign.manualLocations.includes(location)
          const collapseKey = `location:${campaign.id}:${location}`
          const collapsed = Boolean(settings.collapsedPanels[collapseKey])
          return (
            <div className="panel" key={location} style={{ boxShadow: 'none' }} data-testid={`location-block-${location}`}>
              <div className="panel-h">
                <button className="collapse-h" data-testid={`collapse-location-${location}`} onClick={() => onTogglePanel(collapseKey)}>
                  <span>{collapsed ? '▸' : '▾'} {location}</span>
                </button>
                <span>
                  {manual && <button className="btn" data-testid={`rename-location-${location}`} onClick={() => onRename(location)}>Rename</button>}
                  {manual && <button className="btn danger" onClick={() => { if (confirmDelete(`Remove location ${location}? Contents move to Unknown.`)) onChange(removeManualLocation(campaign, location)) }}>Remove</button>}
                </span>
              </div>
              {!collapsed && <div className="panel-b">
                <p className="small muted">{units.length} units · {supplies.length} supplies</p>
                <ul>
                  {units.map((u) => <li key={u.id}>{unitDisplayName(u)} · {u.forceName} · {UNIT_TYPE_LABELS[u.type]}</li>)}
                  {supplies.map((s) => <li key={s.id}>{s.name} · {s.tonnage} t · {SUPPLY_CATEGORY_LABELS[s.category]}</li>)}
                </ul>
                <AttachButtons attachments={atts} onView={onViewPdf} onChange={(pdfAttachments) => onChange({ ...campaign, locationAttachments: { ...campaign.locationAttachments, [location]: pdfAttachments } })} />
              </div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function AboutScreen({ dataPath, version, campaigns, onBanner, onImportMaster, onExportMaster }: {
  dataPath: string
  version: string
  campaigns: Campaign[]
  onBanner: (b: { kind: 'ok' | 'error'; text: string }) => void
  onImportMaster: () => void
  onExportMaster: () => void
}) {
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id || '')
  const campaign = campaigns.find((c) => c.id === campaignId) || null
  return (
    <div className="panel">
      <div className="panel-h"><span>Data & Updates</span></div>
      <div className="panel-b">
        <p>Version {version}</p>
        <p>User data folder: <code>{dataPath}</code></p>
        <p>Saves are atomic, automatic, and backed up. Campaign import always creates a new campaign.</p>
        <div className="toolbar">
          <button className="btn" onClick={() => void window.battletech.openDataFolder()}>Open Data Folder</button>
        </div>
        <div className="toolbar">
          <select data-testid="export-campaign-pick" value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <ExportImportButtons campaign={campaign} onBanner={onBanner} />
        </div>
        <div className="toolbar">
          <button className="btn" data-testid="about-import-master" onClick={onImportMaster}>Import Master Units</button>
          <button className="btn" data-testid="about-export-master" onClick={onExportMaster}>Export Master Units</button>
        </div>
      </div>
    </div>
  )
}

function ExportImportButtons({ campaign, onBanner }: { campaign: Campaign | null; onBanner: (b: { kind: 'ok' | 'error'; text: string }) => void }) {
  return (
    <>
      <button className="btn" data-testid="export-campaign" disabled={!campaign} onClick={() => {
        if (!campaign) return
        void window.battletech.exportCampaign(campaign).then((result) => {
          if (result?.ok) onBanner({ kind: 'ok', text: `Campaign exported to ${result.path}` })
        })
      }}>Export Campaign</button>
      <button className="btn" data-testid="import-campaign" onClick={() => {
        void window.battletech.importCampaign().then((result) => {
          if (result?.canceled) return
          if (!result?.ok || !result.campaign) {
            onBanner({ kind: 'error', text: result?.error || 'Import failed.' })
            return
          }
          onBanner({ kind: 'ok', text: `Imported ${result.campaign.name} as a new campaign.` })
          window.dispatchEvent(new CustomEvent('bt-import', { detail: result.campaign }))
        })
      }}>Import Campaign</button>
    </>
  )
}

function SettingsScreen({ settings, onChange, onTogglePanel, onEmblemsChanged, onBanner }: { settings: AppSettings; onChange: (settings: AppSettings) => void; onTogglePanel: (key: string) => void; onEmblemsChanged: () => void; onBanner: (banner: { kind: 'ok' | 'error'; text: string }) => void }) {
  const set = (patch: Partial<AppSettings>) => onChange({ ...settings, ...patch })
  const savingCollapsed = Boolean(settings.collapsedPanels['settings:saving'])
  const displayCollapsed = Boolean(settings.collapsedPanels['settings:display'])
  const safetyCollapsed = Boolean(settings.collapsedPanels['settings:safety'])
  return (
    <div className="settings-page" data-testid="settings-page">
      <section className="panel">
        <button className="panel-h collapse-h" data-testid="collapse-settings-saving" onClick={() => onTogglePanel('settings:saving')}>
          <span>{savingCollapsed ? '▸' : '▾'} Saving</span>
        </button>
        {!savingCollapsed && <div className="panel-b settings-grid">
          <label>Auto-save interval (minutes)
            <input data-testid="setting-autosave" type="number" min={1} max={60} value={settings.autoSaveIntervalMinutes} onChange={(e) => set({ autoSaveIntervalMinutes: Number(e.target.value) })} />
            <span className="help">How often unsaved changes are written automatically. The app also saves when you click Save, press Ctrl+S, or close the window. Range: 1 to 60.</span>
          </label>
          <label>Backups kept
            <input data-testid="setting-backups" type="number" min={5} max={50} value={settings.backupsKept} onChange={(e) => set({ backupsKept: Number(e.target.value) })} />
            <span className="help">How many automatic database backups to keep in the app-data folder. Range: 5 to 50.</span>
          </label>
        </div>}
      </section>
      <section className="panel">
        <button className="panel-h collapse-h" data-testid="collapse-settings-display" onClick={() => onTogglePanel('settings:display')}>
          <span>{displayCollapsed ? '▸' : '▾'} Navigation & Display</span>
        </button>
        {!displayCollapsed && <div className="panel-b settings-grid">
          <label className="check"><input data-testid="setting-master-visible" type="checkbox" checked={settings.masterListVisible} onChange={(e) => set({ masterListVisible: e.target.checked })} /> Show Master Unit List
            <span className="help">Hides the Master Unit List page and sidebar entry. Forces can still add units with search and Add Units.</span>
          </label>
          <label className="check"><input data-testid="setting-quote" type="checkbox" checked={settings.showLaunchQuote} onChange={(e) => set({ showLaunchQuote: e.target.checked })} /> Show launch quote
            <span className="help">Shows the quote chosen for this launch under the page title.</span>
          </label>
          <label className="check"><input data-testid="setting-last-campaign" type="checkbox" checked={settings.openLastCampaignOnStart} onChange={(e) => set({ openLastCampaignOnStart: e.target.checked })} /> Open last campaign on start
            <span className="help">Reopens the campaign you last viewed when the app starts.</span>
          </label>
          <label>Text size
            <select data-testid="setting-scale" value={String(settings.uiScale)} onChange={(e) => set({ uiScale: Number(e.target.value) })}>
              <option value="0.9">Small</option>
              <option value="1">Normal</option>
              <option value="1.15">Large</option>
              <option value="1.3">Extra large</option>
            </select>
            <span className="help">Scales the app text and controls.</span>
          </label>
          <label>Default Master List sort
            <select value={settings.defaultSort} onChange={(e) => set({ defaultSort: e.target.value as AppSettings['defaultSort'] })}>
              <option value="name">Name</option>
              <option value="tonnage">Tonnage</option>
              <option value="bv">BV</option>
              <option value="cost">Cost</option>
              <option value="sourceBook">Source Book</option>
              <option value="introduced">Introduced</option>
            </select>
            <span className="help">Initial sort used when the Master Unit List opens.</span>
          </label>
          <label>UI Color Scheme
            <select data-testid="setting-theme" value={settings.colorScheme} onChange={(e) => set({ colorScheme: e.target.value as AppSettings['colorScheme'] })}>
              {colorSchemeOptions().map((scheme) => <option key={scheme.id} value={scheme.id}>{scheme.label}</option>)}
            </select>
            <span className="help">Changes the app colors immediately. Default is the original readout scheme.</span>
          </label>
          <div className="toolbar" data-testid="emblem-settings">
            <button className="btn" data-testid="import-emblems" onClick={() => {
              void window.battletech.importEmblemPack().then((result) => {
                if (result.canceled) return
                onEmblemsChanged()
                if (result.imported?.length) onBanner({ kind: result.ok ? 'ok' : 'error', text: `Imported ${result.imported.join(', ')}${result.errors?.length ? `. ${result.errors.join(' ')}` : ''}` })
                else onBanner({ kind: 'error', text: result.errors?.join(' ') || 'No emblems were imported.' })
              })
            }}>Import emblem pack…</button>
            <button className="btn" data-testid="open-emblems" onClick={() => void window.battletech.openEmblemsFolder()}>Open emblems folder</button>
            <button className="btn" data-testid="remove-emblems" onClick={() => {
              if (!confirm('Remove custom emblems? The app will use the built-in placeholders again.')) return
              void window.battletech.removeCustomEmblems().then(() => {
                onEmblemsChanged()
                onBanner({ kind: 'ok', text: 'Custom emblems removed.' })
              })
            }}>Remove custom emblems</button>
          </div>
          <div className="toolbar">
            <button className="btn" data-testid="edit-quotes" onClick={() => void window.battletech.openQuotesFile()}>Edit quotes file</button>
            <button className="btn" data-testid="restore-quotes" onClick={() => {
              if (!confirm('Restore the default quotes file? The current file will be backed up first.')) return
              void window.battletech.restoreDefaultQuotes().then(() => onBanner({ kind: 'ok', text: 'Default quotes restored. The previous quotes file was backed up.' }))
            }}>Restore default quotes</button>
          </div>
        </div>}
      </section>
      <section className="panel">
        <button className="panel-h collapse-h" data-testid="collapse-settings-safety" onClick={() => onTogglePanel('settings:safety')}>
          <span>{safetyCollapsed ? '▸' : '▾'} Safety</span>
        </button>
        {!safetyCollapsed && <div className="panel-b">
          <label className="check"><input data-testid="setting-confirm-delete" type="checkbox" checked={settings.confirmBeforeDelete} onChange={(e) => set({ confirmBeforeDelete: e.target.checked })} /> Confirm before delete
            <span className="help">Ask before deleting campaigns, units, supplies, or locations.</span>
          </label>
          <label className="check"><input data-testid="setting-auto-download" type="checkbox" checked={settings.autoDownloadUpdates} onChange={(e) => set({ autoDownloadUpdates: e.target.checked })} /> Automatically download updates
            <span className="help">When on, the installed app downloads a newer version in the background. When off, it asks before downloading. The portable app cannot install updates itself.</span>
          </label>
          <div className="toolbar" style={{ marginTop: 12 }}>
            <button className="btn" data-testid="reset-settings" onClick={() => onChange({ ...DEFAULT_SETTINGS, collapsedPanels: {} })}>Reset to defaults</button>
          </div>
        </div>}
      </section>
    </div>
  )
}

function RenameDialog({ title, value, onCancel, onSave }: { title: string; value: string; onCancel: () => void; onSave: (value: string) => void }) {
  const [text, setText] = useState(value)
  return (
    <div className="modal-back">
      <form className="modal" onSubmit={(e) => { e.preventDefault(); onSave(text.trim() || value) }}>
        <div className="panel-h"><span>{title}</span></div>
        <div className="panel-b">
          <input data-testid="rename-input" autoFocus value={text} onChange={(e) => setText(e.target.value)} />
          <div className="toolbar" style={{ marginTop: 10 }}>
            <button className="btn primary" data-testid="rename-save" type="submit">Save</button>
            <button className="btn" type="button" onClick={onCancel}>Cancel</button>
          </div>
        </div>
      </form>
    </div>
  )
}

function TotalsBlock({ totals }: { totals: { count: number; tonnage: number; cost: number; bv: number; armorTonnage: number; armorPointsTotal: number; ammoTonnage: number; ammoBreakdown: Record<string, number> } }) {
  return (
    <div className="stat-grid">
      <Stat k="Units" v={String(totals.count)} />
      <Stat k="Tonnage" v={formatNumber(totals.tonnage)} />
      <Stat k="Cost" v={formatNumber(totals.cost, 0)} />
      <Stat k="BV" v={formatNumber(totals.bv, 0)} />
      <Stat k="Armor Tonnage" v={formatNumber(totals.armorTonnage)} />
      <Stat k="Armor Points" v={formatNumber(totals.armorPointsTotal, 0)} />
      <Stat k="Ammo Tonnage" v={formatNumber(totals.ammoTonnage)} />
      <div className="stat ammo-stat">
        <div className="k">Ammo by Type</div>
        <AmmoBreakdownView breakdown={totals.ammoBreakdown} testId="ammo-by-type" />
      </div>
    </div>
  )
}

function Stat({ k, v }: { k: string; v: string }) {
  return <div className="stat"><div className="k">{k}</div><div className="v">{v}</div></div>
}

async function startMasterImport(
  db: AppDatabase,
  setPreview: (preview: MasterUnitImportPreview | null) => void,
  setBanner: (banner: { kind: 'ok' | 'error'; text: string }) => void
) {
  const result = await window.battletech.readMasterUnitsImport()
  if (result.canceled) return
  if (!result.ok || !result.text) {
    setBanner({ kind: 'error', text: result.error || 'Could not read the master units file.' })
    return
  }
  setPreview(previewMasterUnitsImport(result.text, db.masterUnits))
}

function ClanEmblem({ scheme, refreshKey }: { scheme: string; refreshKey: number }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    void window.battletech.getClanEmblem(scheme).then((url) => {
      if (active) setSrc(url)
    })
    return () => {
      active = false
    }
  }, [scheme, refreshKey])
  if (src) return <img className="clan-emblem" data-testid="clan-emblem" src={src} alt="" />
  return (
    <svg className="clan-emblem" data-testid="clan-emblem" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d={emblemPath(scheme)} fill="currentColor" />
    </svg>
  )
}

function emblemPath(scheme: string): string {
  if (scheme === 'ghostBear' || scheme === 'wolf') return 'M20 40c2-10 8-16 12-16s10 6 12 16c-4-2-8-3-12-3s-8 1-12 3zm6-18c0-4 2-7 6-7s6 3 6 7c-2-1-4-2-6-2s-4 1-6 2z'
  if (scheme === 'jadeFalcon' || scheme === 'novaCat') return 'M18 36c8-2 12-10 14-18 2 8 6 16 14 18-6 2-10 6-14 12-4-6-8-10-14-12z'
  if (scheme === 'widowmaker') return 'M32 14l4 12h12l-10 8 4 12-10-7-10 7 4-12-10-8h12z'
  return 'M16 34c8-10 24-10 32 0-6 8-10 12-16 16-6-4-10-8-16-16z'
}

function AttachButtons({ attachments, onChange, onView }: { attachments: PdfAttachment[]; onChange: (atts: PdfAttachment[]) => void; onView?: (att: PdfAttachment) => void }) {
  return (
    <span className="row">
      <button className="btn" data-testid="attach-pdf" onClick={() => { void window.battletech.attachPdf().then((att) => { if (att) onChange([...(attachments || []), att]) }) }}>Attach PDF</button>
      {(attachments || []).map((att) => <button key={att.id} className="btn" onClick={() => onView?.(att)}>{att.filename}</button>)}
    </span>
  )
}
