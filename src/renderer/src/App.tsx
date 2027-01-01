import { useEffect, useMemo, useRef, useState } from 'react'
import { copyMasterUnitToCampaign } from '@shared/copy'
import { createEmptyMasterUnit, createEmptySupply } from '@shared/defaults'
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
import { computeForceTotals, formatAmmoBreakdown, formatNumber } from '@shared/totals'
import {
  SUPPLY_CATEGORIES,
  SUPPLY_CATEGORY_LABELS,
  UNIT_TYPE_LABELS,
  UNIT_TYPES,
  UNKNOWN_LOCATION,
  type AppDatabase,
  type Campaign,
  type CampaignUnit,
  type Force,
  type LoadFailure,
  type MasterUnit,
  type PdfAttachment,
  type Supply,
  type SupplyCategory,
  type UnitType,
  type WeightClass
} from '@shared/types'
import { weightClassFilterLabel, weightClassesForType } from '@shared/weightClass'
import { PdfViewer } from './components/PdfViewer'
import { UnitEditor } from './components/UnitEditor'
import { generateRosterPdf } from './pdf/generateRoster'

type View =
  | { kind: 'master' }
  | { kind: 'campaigns' }
  | { kind: 'campaign'; campaignId: string; tab: 'forces' | 'supplies' | 'locations' | 'data' }
  | { kind: 'force'; campaignId: string; forceId: string }
  | { kind: 'about' }

type EditorState =
  | { scope: 'master'; unit: MasterUnit }
  | { scope: 'campaign'; campaignId: string; forceId: string; unit: CampaignUnit }

export default function App() {
  const [db, setDb] = useState<AppDatabase | null>(null)
  const [loadError, setLoadError] = useState<LoadFailure | null>(null)
  const [view, setView] = useState<View>({ kind: 'master' })
  const [status, setStatus] = useState('Loading…')
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [pdfView, setPdfView] = useState<PdfAttachment | null>(null)
  const [appInfo, setAppInfo] = useState({ version: '1.0.0', dataPath: '' })
  const saveTimer = useRef<number | null>(null)
  const dbRef = useRef<AppDatabase | null>(null)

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
      setDb(result.data)
      dbRef.current = result.data
      setStatus(result.recoveredFromBackup ? `Restored from ${result.recoveredFromBackup}` : 'Ready')
      void window.battletech.checkForUpdates().then((update) => {
        if (update.status === 'available') setBanner({ kind: 'ok', text: update.message })
      })
    })()
  }, [])

  useEffect(() => {
    const onImport = (event: Event) => {
      const campaign = (event as CustomEvent<Campaign>).detail
      const current = dbRef.current
      if (!current || !campaign) return
      persist({ ...current, campaigns: [...current.campaigns, campaign] })
      setView({ kind: 'campaign', campaignId: campaign.id, tab: 'forces' })
    }
    window.addEventListener('bt-import', onImport)
    return () => window.removeEventListener('bt-import', onImport)
  }, [])

  const persist = (next: AppDatabase) => {
    setDb(next)
    dbRef.current = next
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      void window.battletech.saveState(next).then((result) => {
        setStatus(result.ok ? `Saved ${new Date().toLocaleTimeString()}` : `Save failed: ${result.error}`)
      })
    }, 350)
  }

  const campaign = useMemo(() => {
    if (!db) return null
    if (view.kind === 'campaign' || view.kind === 'force') {
      return db.campaigns.find((c) => c.id === view.campaignId) || null
    }
    return null
  }, [db, view])

  if (loadError) {
    return (
      <div className="content">
        <div className="panel recovery" data-testid="recovery-screen">
          <div className="panel-h">Data Recovery</div>
          <div className="panel-b">
            <div className="banner error">{loadError.error}</div>
            <p>Your campaign files were not overwritten. Restore the latest automatic backup to continue.</p>
            <div className="toolbar">
              <button
                className="btn primary"
                data-testid="restore-backup"
                onClick={() => {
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
                }}
              >
                Restore Latest Backup
              </button>
              <button className="btn" onClick={() => void window.battletech.openDataFolder()}>
                Open Data Folder
              </button>
            </div>
            {banner && <div className={`banner ${banner.kind}`}>{banner.text}</div>}
            <ul>
              {loadError.backups.map((b) => (
                <li key={b.name}>
                  {b.name} · {new Date(b.savedAt).toLocaleString()}
                </li>
              ))}
            </ul>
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
        </div>
        <nav className="nav">
          <button className={view.kind === 'master' ? 'active' : ''} data-testid="nav-master" onClick={() => setView({ kind: 'master' })}>
            Master Unit List
          </button>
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
          <button className={view.kind === 'about' ? 'active' : ''} onClick={() => setView({ kind: 'about' })}>
            Data & Updates
          </button>
        </nav>
        <div className="sidebar-footer">
          <button
            className="btn gold"
            data-testid="check-updates"
            onClick={() => {
              void window.battletech.checkForUpdates().then((result) => {
                setBanner({ kind: result.status === 'error' || result.status === 'timeout' ? 'error' : 'ok', text: result.message })
              })
            }}
          >
            Check for updates
          </button>
          <div className="small muted">{status}</div>
        </div>
      </aside>

      <section className="main">
        <header className="topbar">
          <div>
            <h2>{titleFor(view, campaign)}</h2>
            <div className="meta">Offline fleet logistics · data stays in {appInfo.dataPath || '%APPDATA%/BattletechLogistics'}</div>
          </div>
        </header>
        {banner && (
          <div className={`banner ${banner.kind} top-banner`}>
            <span>{banner.text}</span>
            <button className="btn" onClick={() => setBanner(null)}>Dismiss</button>
          </div>
        )}
        <div className="content">
          {view.kind === 'master' && (
            <MasterList
              db={db}
              onChange={persist}
              onEdit={(unit) => setEditor({ scope: 'master', unit })}
              onAddToForce={(unit) => addMasterToForce(db, unit, persist, setView, setBanner)}
            />
          )}
          {view.kind === 'campaigns' && (
            <CampaignList
              db={db}
              onChange={persist}
              onOpen={(id) => setView({ kind: 'campaign', campaignId: id, tab: 'forces' })}
            />
          )}
          {view.kind === 'campaign' && campaign && (
            <CampaignScreen
              campaign={campaign}
              tab={view.tab}
              onTab={(tab) => setView({ kind: 'campaign', campaignId: campaign.id, tab })}
              onChange={(next) => updateCampaign(campaign.id, () => next)}
              onOpenForce={(forceId) => setView({ kind: 'force', campaignId: campaign.id, forceId })}
              onViewPdf={setPdfView}
              onBanner={setBanner}
            />
          )}
          {view.kind === 'force' && campaign && (
            <ForceScreen
              campaign={campaign}
              force={campaign.forces.find((f) => f.id === view.forceId) || null}
              masterUnits={db.masterUnits}
              onBack={() => setView({ kind: 'campaign', campaignId: campaign.id, tab: 'forces' })}
              onChange={(next) => updateCampaign(campaign.id, () => next)}
              onEdit={(unit) => setEditor({ scope: 'campaign', campaignId: campaign.id, forceId: view.forceId, unit })}
              onViewPdf={setPdfView}
              onBanner={setBanner}
            />
          )}
          {view.kind === 'about' && <AboutScreen dataPath={appInfo.dataPath} version={appInfo.version} />}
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
                let next: Campaign = {
                  ...c,
                  forces: c.forces.map((f) =>
                    f.id !== editor.forceId
                      ? f
                      : {
                          ...f,
                          units: f.units.some((u) => u.id === editor.unit.id)
                            ? f.units.map((u) => (u.id === editor.unit.id ? (editor.unit as CampaignUnit) : u))
                            : [...f.units, editor.unit as CampaignUnit]
                        }
                  )
                }
                if (previous && (previous.type === 'dropship' || previous.type === 'spaceShip') && previous.name !== editor.unit.name) {
                  next = renameLocationReferences(
                    next,
                    resolveShipLocationName(c, previous),
                    resolveShipLocationName(next, editor.unit as CampaignUnit)
                  )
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
              <button className="btn" onClick={() => setPdfView(null)}>
                Close
              </button>
            </div>
            <div className="panel-b">
              <PdfViewer storedName={pdfView.storedName} filename={pdfView.filename} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function titleFor(view: View, campaign: Campaign | null): string {
  if (view.kind === 'master') return 'Master Unit List'
  if (view.kind === 'campaigns') return 'Campaigns'
  if (view.kind === 'about') return 'Data & Updates'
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
      i === 0
        ? {
            ...c,
            forces: c.forces.map((f, fi) => (fi === 0 ? { ...f, units: [...f.units, copy] } : f))
          }
        : c
    )
  })
  setView({ kind: 'force', campaignId: campaign.id, forceId: campaign.forces[0].id })
  setBanner({ kind: 'ok', text: `${unit.name} copied into ${campaign.forces[0].name}. Master List data was not changed.` })
}

function MasterList({
  db,
  onChange,
  onEdit,
  onAddToForce
}: {
  db: AppDatabase
  onChange: (db: AppDatabase) => void
  onEdit: (unit: MasterUnit) => void
  onAddToForce: (unit: MasterUnit) => void
}) {
  const [type, setType] = useState<UnitType | 'all'>('all')
  const [search, setSearch] = useState('')
  const [weight, setWeight] = useState<WeightClass | 'All'>('All')
  const [sort, setSort] = useState<SortField>('name')
  const [dir, setDir] = useState<'asc' | 'desc'>('asc')
  const [selected, setSelected] = useState<string | null>(null)

  const filtered = sortUnits(
    filterMasterUnits(db.masterUnits, { type, search, weightClass: type === 'all' ? 'All' : weight }),
    sort,
    dir
  )
  const selectedUnit = db.masterUnits.find((u) => u.id === selected) || null
  const weightOptions = type === 'all' ? [] : weightClassesForType(type)

  return (
    <>
      <div className="panel">
        <div className="panel-h">
          <span>Filters & Sorting</span>
          <button
            className="btn primary"
            data-testid="add-master-unit"
            onClick={() => onEdit(createEmptyMasterUnit(type === 'all' ? 'mech' : type))}
          >
            Add Unit
          </button>
        </div>
        <div className="panel-b">
          <div className="filters">
            <select data-testid="filter-type" value={type} onChange={(e) => { setType(e.target.value as UnitType | 'all'); setWeight('All') }}>
              <option value="all">All types</option>
              {UNIT_TYPES.map((t) => (
                <option key={t} value={t}>{UNIT_TYPE_LABELS[t]}</option>
              ))}
            </select>
            <input className="search-input" data-testid="filter-search" placeholder="Search name, book, weapons" value={search} onChange={(e) => setSearch(e.target.value)} />
            {weightOptions.length > 0 && (
              <select data-testid="filter-weight" value={weight} onChange={(e) => setWeight(e.target.value as WeightClass | 'All')}>
                <option value="All">All weight classes</option>
                {weightOptions.map((w) => (
                  <option key={w} value={w}>{type === 'all' ? w : weightClassFilterLabel(type, w)}</option>
                ))}
              </select>
            )}
            <select value={sort} onChange={(e) => setSort(e.target.value as SortField)}>
              <option value="name">Sort: Name</option>
              <option value="tonnage">Sort: Tonnage</option>
              <option value="bv">Sort: BV</option>
              <option value="cost">Sort: Cost</option>
              <option value="sourceBook">Sort: Source Book</option>
              <option value="introduced">Sort: Introduced</option>
              <option value="armorPointsTotal">Sort: Armor Points</option>
              <option value="ammoTonnage">Sort: Ammo Tonnage</option>
            </select>
            <button className="btn" onClick={() => setDir(dir === 'asc' ? 'desc' : 'asc')}>{dir === 'asc' ? 'Ascending' : 'Descending'}</button>
          </div>
        </div>
      </div>
      <div className="panel">
        <div className="panel-h"><span>Units ({filtered.length})</span></div>
        <div className="panel-b" style={{ overflowX: 'auto' }}>
          <table className="spec" data-testid="master-table">
            <thead>
              <tr>
                <th>Name</th><th>Type</th><th className="num">Tons</th><th className="num">BV</th><th className="num">Cost</th>
                <th>Source</th><th>Introduced</th><th>Weapons</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((unit) => (
                <tr key={unit.id} className={selected === unit.id ? 'selected' : ''} onClick={() => setSelected(unit.id)}>
                  <td>{unit.name}</td>
                  <td>{UNIT_TYPE_LABELS[unit.type]}</td>
                  <td className="num">{unit.tonnage}</td>
                  <td className="num">{unit.bv}</td>
                  <td className="num">{formatNumber(unit.cost, 0)}</td>
                  <td>{unit.sourceBook}</td>
                  <td>{unit.introduced}</td>
                  <td>{unit.weaponry}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {selectedUnit && (
            <div className="toolbar" style={{ marginTop: 10 }}>
              <button className="btn" data-testid="edit-master-unit" onClick={() => onEdit(selectedUnit)}>Edit</button>
              <button className="btn primary" data-testid="add-to-force" onClick={() => onAddToForce(selectedUnit)}>Add to Force</button>
              <button
                className="btn danger"
                onClick={() => {
                  if (!confirm(`Delete ${selectedUnit.name} from the Master List? Campaign copies are not affected.`)) return
                  onChange({ ...db, masterUnits: db.masterUnits.filter((u) => u.id !== selectedUnit.id) })
                  setSelected(null)
                }}
              >
                Delete
              </button>
              <AttachButtons
                attachments={selectedUnit.pdfAttachments}
                onChange={(pdfAttachments) =>
                  onChange({
                    ...db,
                    masterUnits: db.masterUnits.map((u) => (u.id === selectedUnit.id ? { ...u, pdfAttachments } : u))
                  })
                }
              />
            </div>
          )}
        </div>
      </div>
    </>
  )
}

function CampaignList({
  db,
  onChange,
  onOpen
}: {
  db: AppDatabase
  onChange: (db: AppDatabase) => void
  onOpen: (id: string) => void
}) {
  const [name, setName] = useState('')
  return (
    <div className="panel">
      <div className="panel-h"><span>Campaign Roster</span></div>
      <div className="panel-b">
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault()
            const trimmed = name.trim() || 'New Campaign'
            const campaign: Campaign = {
              id: createId('camp'),
              name: trimmed,
              forces: [],
              supplies: [],
              manualLocations: [],
              locationAttachments: {}
            }
            onChange({ ...db, campaigns: [...db.campaigns, campaign] })
            setName('')
            onOpen(campaign.id)
          }}
        >
          <input data-testid="campaign-name" placeholder="New campaign name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary" data-testid="create-campaign" type="submit">
            Create Campaign
          </button>
        </form>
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
                  <button
                    className="btn danger"
                    style={{ marginLeft: 6 }}
                    onClick={() => {
                      if (!confirm(`Delete campaign ${c.name}?`)) return
                      onChange({ ...db, campaigns: db.campaigns.filter((x) => x.id !== c.id) })
                    }}
                  >
                    Delete
                  </button>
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
  campaign,
  tab,
  onTab,
  onChange,
  onOpenForce,
  onViewPdf,
  onBanner
}: {
  campaign: Campaign
  tab: 'forces' | 'supplies' | 'locations' | 'data'
  onTab: (tab: 'forces' | 'supplies' | 'locations' | 'data') => void
  onChange: (campaign: Campaign) => void
  onOpenForce: (forceId: string) => void
  onViewPdf: (att: PdfAttachment) => void
  onBanner: (b: { kind: 'ok' | 'error'; text: string }) => void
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
            <form
              className="toolbar"
              onSubmit={(e) => {
                e.preventDefault()
                const force: Force = { id: createId('force'), name: forceName.trim() || 'New Force', units: [], pdfAttachments: [] }
                onChange({ ...campaign, forces: [...campaign.forces, force] })
                setForceName('')
                onOpenForce(force.id)
              }}
            >
              <input data-testid="force-name" placeholder="New force name" value={forceName} onChange={(e) => setForceName(e.target.value)} />
              <button className="btn primary" data-testid="create-force" type="submit">
                Create Force
              </button>
            </form>
            <table className="spec">
              <thead><tr><th>Force</th><th className="num">Units</th><th></th></tr></thead>
              <tbody>
                {campaign.forces.map((force) => (
                  <tr key={force.id}>
                    <td>{force.name}</td>
                    <td className="num">{force.units.length}</td>
                    <td><button className="btn" data-testid={`open-force-${force.name}`} onClick={() => onOpenForce(force.id)}>Open</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {tab === 'supplies' && <SuppliesPanel campaign={campaign} onChange={onChange} />}
      {tab === 'locations' && <LocationsPanel campaign={campaign} onChange={onChange} onViewPdf={onViewPdf} />}
      {tab === 'data' && (
        <div className="panel">
          <div className="panel-h"><span>Campaign Data & Roster PDF</span></div>
          <div className="panel-b">
            <label className="row">
              <input type="checkbox" data-testid="append-unit-pdfs" checked={append} onChange={(e) => setAppend(e.target.checked)} />
              Append attached unit PDFs at the end of the roster
            </label>
            <div className="toolbar">
              <button
                className="btn primary"
                data-testid="generate-roster"
                onClick={() => {
                  void generateRosterPdf(campaign, {
                    appendUnitPdfs: append,
                    readPdf: (storedName) => window.battletech.readPdf(storedName)
                  }).then((bytes) => {
                    const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
                    return window.battletech.savePdf(`${campaign.name}-roster.pdf`, copy as ArrayBuffer)
                  })
                    .then((result) => {
                      if (result?.ok) onBanner({ kind: 'ok', text: `Roster saved to ${result.path}` })
                    })
                }}
              >
                Generate Roster PDF
              </button>
              <button
                className="btn"
                data-testid="export-campaign"
                onClick={() => {
                  void window.battletech.exportCampaign(campaign).then((result) => {
                    if (result?.ok) onBanner({ kind: 'ok', text: `Campaign exported to ${result.path}` })
                  })
                }}
              >
                Export Campaign
              </button>
              <button
                className="btn"
                data-testid="import-campaign"
                onClick={() => {
                  void window.battletech.importCampaign().then((result) => {
                    if (result?.canceled) return
                    if (!result?.ok) {
                      onBanner({ kind: 'error', text: result?.error || 'Import failed.' })
                      return
                    }
                    if (!result.campaign) {
                      onBanner({ kind: 'error', text: 'Import failed: no campaign was returned.' })
                      return
                    }
                    onBanner({ kind: 'ok', text: `Imported ${result.campaign.name} as a new campaign.` })
                    window.dispatchEvent(new CustomEvent('bt-import', { detail: result.campaign }))
                  })
                }}
              >
                Import Campaign
              </button>
            </div>
            <p className="muted">Import always creates a new campaign and never overwrites existing data. Export files are documented JSON with embedded PDF attachments.</p>
          </div>
        </div>
      )}
    </>
  )
}

function ForceScreen({
  campaign,
  force,
  masterUnits,
  onBack,
  onChange,
  onEdit,
  onViewPdf,
  onBanner
}: {
  campaign: Campaign
  force: Force | null
  masterUnits: MasterUnit[]
  onBack: () => void
  onChange: (campaign: Campaign) => void
  onEdit: (unit: CampaignUnit) => void
  onViewPdf: (att: PdfAttachment) => void
  onBanner: (b: { kind: 'ok' | 'error'; text: string }) => void
}) {
  const [masterId, setMasterId] = useState(masterUnits[0]?.id || '')
  if (!force) return <div className="banner error">Force not found.</div>
  const totals = computeForceTotals(force)
  const locations = allCampaignLocations(campaign)

  const replaceForce = (nextForce: Force, campaignPatch?: Campaign) => {
    const base = campaignPatch || campaign
    onChange({ ...base, forces: base.forces.map((f) => (f.id === force.id ? nextForce : f)) })
  }

  return (
    <>
      <div className="toolbar">
        <button className="btn" onClick={onBack}>Back to Forces</button>
        <select data-testid="master-pick" value={masterId} onChange={(e) => setMasterId(e.target.value)}>
          {masterUnits.map((u) => (
            <option key={u.id} value={u.id}>{UNIT_TYPE_LABELS[u.type]} · {u.name}</option>
          ))}
        </select>
        <button
          className="btn primary"
          data-testid="add-master-to-open-force"
          onClick={() => {
            const master = masterUnits.find((u) => u.id === masterId)
            if (!master) return
            replaceForce({ ...force, units: [...force.units, copyMasterUnitToCampaign(master)] })
          }}
        >
          Add Copy from Master List
        </button>
        <AttachButtons
          attachments={force.pdfAttachments}
          onChange={(pdfAttachments) => replaceForce({ ...force, pdfAttachments })}
          onView={onViewPdf}
        />
      </div>

      <div className="panel">
        <div className="panel-h"><span>Force Totals · {force.name}</span></div>
        <div className="panel-b">
          <TotalsBlock totals={totals.grand} />
          <div className="stat-grid" style={{ marginTop: 8 }}>
            <Stat k="Tank Crew" v={String(totals.tankCrew)} />
            <Stat k="Battle Armor Troopers" v={String(totals.battleArmorTroopers)} />
            <Stat k="Infantry Troopers" v={String(totals.infantryTroopers)} />
          </div>
        </div>
      </div>

      {UNIT_TYPES.map((type) => {
        const units = force.units.filter((u) => u.type === type)
        if (units.length === 0) return null
        return (
          <div className="panel" key={type}>
            <div className="panel-h"><span>{UNIT_TYPE_LABELS[type]}</span></div>
            <div className="panel-b" style={{ overflowX: 'auto' }}>
              <TotalsBlock totals={totals.byType[type]} />
              <table className="spec" data-testid={`force-table-${type}`}>
                <thead>
                  <tr>
                    <th>Name</th><th className="num">Tons</th><th className="num">BV</th><th className="num">Cost</th>
                    <th>Location</th><th>Weapons</th><th></th>
                  </tr>
                </thead>
                <tbody>
                  {units.map((unit) => (
                    <tr key={unit.id}>
                      <td>{unit.name}</td>
                      <td className="num">{unit.tonnage}</td>
                      <td className="num">{unit.bv}</td>
                      <td className="num">{formatNumber(unit.cost, 0)}</td>
                      <td>
                        <select
                          data-testid={`location-${unit.name}`}
                          value={unit.storageLocation || UNKNOWN_LOCATION}
                          onChange={(e) =>
                            replaceForce({
                              ...force,
                              units: force.units.map((u) => (u.id === unit.id ? { ...u, storageLocation: e.target.value } : u))
                            })
                          }
                        >
                          {locationOptionsForUnit(campaign, unit.type).map((loc) => (
                            <option key={loc} value={loc}>{loc}</option>
                          ))}
                          {!locationOptionsForUnit(campaign, unit.type).includes(unit.storageLocation) && (
                            <option value={unit.storageLocation}>{unit.storageLocation}</option>
                          )}
                        </select>
                      </td>
                      <td>{unit.weaponry}</td>
                      <td className="actions">
                        <button className="btn" onClick={() => onEdit(unit)}>Edit</button>
                        <button
                          className="btn"
                          onClick={() => {
                            void window.battletech.attachPdf().then((att) => {
                              if (!att) return
                              replaceForce({
                                ...force,
                                units: force.units.map((u) =>
                                  u.id === unit.id ? { ...u, pdfAttachments: [...(u.pdfAttachments || []), att] } : u
                                )
                              })
                            })
                          }}
                        >
                          Attach PDF
                        </button>
                        {(unit.pdfAttachments || []).map((att) => (
                          <button key={att.id} className="btn" data-testid="view-unit-pdf" onClick={() => onViewPdf(att)}>
                            View PDF
                          </button>
                        ))}
                        <button
                          className="btn danger"
                          onClick={() => {
                            let nextCampaign = campaign
                            if (unit.type === 'dropship' || unit.type === 'spaceShip') {
                              nextCampaign = fallbackContentsForRemovedShip(campaign, unit)
                            }
                            const nextForce = {
                              ...force,
                              units: force.units.filter((u) => u.id !== unit.id)
                            }
                            onChange({
                              ...nextCampaign,
                              forces: nextCampaign.forces.map((f) => (f.id === force.id ? nextForce : f))
                            })
                          }}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}

      <div className="panel">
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
                  <td>{s.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">Available locations: {locations.join(', ')}</p>
        </div>
      </div>
    </>
  )
}

function SuppliesPanel({ campaign, onChange }: { campaign: Campaign; onChange: (c: Campaign) => void }) {
  const [category, setCategory] = useState<SupplyCategory>('rations')
  const locations = allCampaignLocations(campaign)
  const update = (supply: Supply) =>
    onChange({ ...campaign, supplies: campaign.supplies.map((s) => (s.id === supply.id ? supply : s)) })

  return (
    <div className="panel">
      <div className="panel-h"><span>Supplies / Inventory</span></div>
      <div className="panel-b">
        <div className="toolbar">
          <select data-testid="supply-category" value={category} onChange={(e) => setCategory(e.target.value as SupplyCategory)}>
            {SUPPLY_CATEGORIES.map((c) => <option key={c} value={c}>{SUPPLY_CATEGORY_LABELS[c]}</option>)}
          </select>
          <button
            className="btn primary"
            data-testid="add-supply"
            onClick={() => onChange({ ...campaign, supplies: [...campaign.supplies, createEmptySupply(category)] })}
          >
            Add Supply
          </button>
        </div>
        {campaign.supplies.map((supply) => (
          <div key={supply.id} className="panel" style={{ boxShadow: 'none' }}>
            <div className="panel-h"><span>{SUPPLY_CATEGORY_LABELS[supply.category]}</span></div>
            <div className="panel-b">
              <div className="form-grid">
                <label>Name<input data-testid="supply-name" value={supply.name} onChange={(e) => update({ ...supply, name: e.target.value })} /></label>
                <label>Tonnage<input type="number" data-testid="supply-tonnage" value={supply.tonnage} onChange={(e) => update({ ...supply, tonnage: Number(e.target.value) })} /></label>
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
                  <label>Fuel Type<input value={supply.fuelType || 'Hydrogen Cell'} onChange={(e) => update({ ...supply, fuelType: e.target.value })} /></label>
                )}
              </div>
              <label className="stack" style={{ marginTop: 8 }}>
                Description
                <textarea value={supply.description} onChange={(e) => update({ ...supply, description: e.target.value })} />
              </label>
              {supply.category === 'extraAmmo' && (
                <label>
                  Ammo breakdown (Type: tons; …)
                  <input
                    value={Object.entries(supply.ammoBreakdown || {}).map(([k, v]) => `${k}: ${v}`).join('; ')}
                    onChange={(e) => {
                      const ammoBreakdown: Record<string, number> = {}
                      for (const part of e.target.value.split(/[;\n]/)) {
                        const [t, n] = part.split(':')
                        if (t?.trim() && Number.isFinite(Number(n))) ammoBreakdown[t.trim()] = Number(n)
                      }
                      const tonnage = Object.values(ammoBreakdown).reduce((a, b) => a + b, 0)
                      update({ ...supply, ammoBreakdown, tonnage })
                    }}
                  />
                </label>
              )}
              <button className="btn danger" style={{ marginTop: 8 }} onClick={() => onChange({ ...campaign, supplies: campaign.supplies.filter((s) => s.id !== supply.id) })}>
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function LocationsPanel({
  campaign,
  onChange,
  onViewPdf
}: {
  campaign: Campaign
  onChange: (c: Campaign) => void
  onViewPdf: (att: PdfAttachment) => void
}) {
  const [name, setName] = useState('')
  const locations = allCampaignLocations(campaign)
  return (
    <div className="panel">
      <div className="panel-h"><span>Storage Locations Overview</span></div>
      <div className="panel-b">
        <form
          className="toolbar"
          onSubmit={(e) => {
            e.preventDefault()
            const trimmed = name.trim()
            if (!trimmed || trimmed === UNKNOWN_LOCATION) return
            if (campaign.manualLocations.includes(trimmed)) return
            onChange({ ...campaign, manualLocations: [...campaign.manualLocations, trimmed] })
            setName('')
          }}
        >
          <input data-testid="manual-location" placeholder="Manual location name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary" data-testid="add-location" type="submit">
            Add Location
          </button>
        </form>
        {locations.map((location) => {
          const units = campaign.forces.flatMap((f) => f.units.filter((u) => (u.storageLocation || UNKNOWN_LOCATION) === location).map((u) => ({ ...u, forceName: f.name })))
          const supplies = campaign.supplies.filter((s) => (s.location || UNKNOWN_LOCATION) === location)
          const atts = campaign.locationAttachments[location] || []
          return (
            <div className="panel" key={location} style={{ boxShadow: 'none' }} data-testid={`location-block-${location}`}>
              <div className="panel-h">
                <span>{location}</span>
                <span>
                  {campaign.manualLocations.includes(location) && (
                    <button className="btn danger" onClick={() => onChange(removeManualLocation(campaign, location))}>Remove</button>
                  )}
                </span>
              </div>
              <div className="panel-b">
                <p className="small muted">{units.length} units · {supplies.length} supplies</p>
                <ul>
                  {units.map((u) => <li key={u.id}>{u.name} · {u.forceName} · {UNIT_TYPE_LABELS[u.type]}</li>)}
                  {supplies.map((s) => <li key={s.id}>{s.name} · {s.tonnage} t · {SUPPLY_CATEGORY_LABELS[s.category]}</li>)}
                </ul>
                <AttachButtons
                  attachments={atts}
                  onView={onViewPdf}
                  onChange={(pdfAttachments) =>
                    onChange({
                      ...campaign,
                      locationAttachments: { ...campaign.locationAttachments, [location]: pdfAttachments }
                    })
                  }
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function AboutScreen({ dataPath, version }: { dataPath: string; version: string }) {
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
      </div>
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
      <Stat k="Ammo by Type" v={formatAmmoBreakdown(totals.ammoBreakdown)} />
    </div>
  )
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="stat">
      <div className="k">{k}</div>
      <div className="v">{v}</div>
    </div>
  )
}

function AttachButtons({
  attachments,
  onChange,
  onView
}: {
  attachments: PdfAttachment[]
  onChange: (atts: PdfAttachment[]) => void
  onView?: (att: PdfAttachment) => void
}) {
  return (
    <span className="row">
      <button
        className="btn"
        data-testid="attach-pdf"
        onClick={() => {
          void window.battletech.attachPdf().then((att) => {
            if (att) onChange([...(attachments || []), att])
          })
        }}
      >
        Attach PDF
      </button>
      {(attachments || []).map((att) => (
        <button key={att.id} className="btn" onClick={() => onView?.(att)}>
          {att.filename}
        </button>
      ))}
    </span>
  )
}
