import { UNIT_TYPE_LABELS, UNIT_TYPES, type MasterUnit, type UnitType } from '@shared/types'
import { createEmptyMasterUnit } from '@shared/defaults'
import { formatUnitTonnage } from '@shared/weightClass'

type AnyUnit = MasterUnit & { storageLocation?: string }

export function UnitEditor({
  unit,
  onChange,
  onSave,
  onCancel,
  locationOptions
}: {
  unit: AnyUnit
  onChange: (unit: AnyUnit) => void
  onSave: () => void
  onCancel: () => void
  locationOptions?: string[]
}) {
  const set = (patch: Record<string, unknown>) => onChange({ ...unit, ...patch } as AnyUnit)
  const setAmmo = (text: string) => {
    const ammoBreakdown: Record<string, number> = {}
    for (const part of text.split(/[;\n]/)) {
      const [rawType, rawTons] = part.split(':')
      const type = (rawType || '').trim()
      const tons = Number((rawTons || '').trim())
      if (type && Number.isFinite(tons)) ammoBreakdown[type] = tons
    }
    set({ ammoBreakdown })
  }
  const ammoText = Object.entries(unit.ammoBreakdown || {})
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ')

  return (
    <div className="modal-back" data-testid="unit-editor">
      <div className="modal">
        <div className="panel-h">
          <span>{unit.name ? `Edit ${unit.name}` : 'New Unit'}</span>
          <span>{UNIT_TYPE_LABELS[unit.type]}</span>
        </div>
        <div className="panel-b">
          <div className="form-grid">
            <label>
              Type
              <select
                value={unit.type}
                onChange={(e) => {
                  const next = createEmptyMasterUnit(e.target.value as UnitType)
                  onChange({ ...next, id: unit.id, name: unit.name, storageLocation: unit.storageLocation })
                }}
              >
                {UNIT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {UNIT_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Name" value={unit.name} onChange={(name) => set({ name })} testId="unit-name" />
            <Num label="Tonnage" value={unit.tonnage} onChange={(tonnage) => set({ tonnage })} />
            <label>
              Weight class
              <input readOnly data-testid="unit-tonnage-class" value={formatUnitTonnage(unit.type, unit.tonnage)} />
            </label>
            <Num label="Cost" value={unit.cost} onChange={(cost) => set({ cost })} />
            <Num label="Armor Tonnage" value={unit.armorTonnage} onChange={(armorTonnage) => set({ armorTonnage })} />
            <Num label="Armor Points (Total)" value={unit.armorPointsTotal} onChange={(armorPointsTotal) => set({ armorPointsTotal })} />
            <Num label="Ammo Tonnage" value={unit.ammoTonnage} onChange={(ammoTonnage) => set({ ammoTonnage })} />
            <Num label="Number of Units" value={unit.numberOfUnits} onChange={(numberOfUnits) => set({ numberOfUnits })} />
            <Num label="BV" value={unit.bv} onChange={(bv) => set({ bv })} />
            <Field label="Source Book" value={unit.sourceBook} onChange={(sourceBook) => set({ sourceBook })} />
            <Field label="Introduced" value={unit.introduced} onChange={(introduced) => set({ introduced })} />
            {locationOptions && (
              <label>
                Storage Location
                <select
                  data-testid="unit-location"
                  value={unit.storageLocation || 'Unknown'}
                  onChange={(e) => set({ storageLocation: e.target.value })}
                >
                  {locationOptions.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {unit.type === 'mech' && (
              <>
                <Num label="Walk MP" value={unit.walkMp} onChange={(walkMp) => set({ walkMp })} />
                <Num label="Run MP" value={unit.runMp} onChange={(runMp) => set({ runMp })} />
                <Num label="Jump MP" value={unit.jumpMp} onChange={(jumpMp) => set({ jumpMp })} />
                <Field label="Engine" value={unit.engine} onChange={(engine) => set({ engine })} />
              </>
            )}
            {unit.type === 'fighter' && (
              <>
                <Num label="Safe Thrust" value={unit.safeThrust} onChange={(safeThrust) => set({ safeThrust })} />
                <Num label="Max Thrust" value={unit.maxThrust} onChange={(maxThrust) => set({ maxThrust })} />
                <Field label="Fighter Type" value={unit.fighterType} onChange={(fighterType) => set({ fighterType })} />
                <Field label="Engine" value={unit.engine} onChange={(engine) => set({ engine })} />
              </>
            )}
            {unit.type === 'tank' && (
              <>
                <Num label="Crew Count" value={unit.crewCount} onChange={(crewCount) => set({ crewCount })} />
                <Num label="Cruise MP" value={unit.cruiseMp} onChange={(cruiseMp) => set({ cruiseMp })} />
                <Num label="Flank MP" value={unit.flankMp} onChange={(flankMp) => set({ flankMp })} />
                <Field label="Motive Type" value={unit.motiveType} onChange={(motiveType) => set({ motiveType })} />
              </>
            )}
            {(unit.type === 'infantry' || unit.type === 'battleArmor') && (
              <>
                <Num label="Walk MP" value={unit.walkMp} onChange={(walkMp) => set({ walkMp })} />
                <Num label="Run MP" value={unit.runMp} onChange={(runMp) => set({ runMp })} />
                <Field label="Motive Type" value={unit.motiveType} onChange={(motiveType) => set({ motiveType })} />
                <Num label="Squad Size" value={unit.squadSize} onChange={(squadSize) => set({ squadSize })} />
                <Num label="Total Troopers" value={unit.totalTroopers} onChange={(totalTroopers) => set({ totalTroopers })} />
              </>
            )}
            {unit.type === 'smallShip' && (
              <>
                <Num label="Safe Thrust" value={unit.safeThrust} onChange={(safeThrust) => set({ safeThrust })} />
                <Num label="Max Thrust" value={unit.maxThrust} onChange={(maxThrust) => set({ maxThrust })} />
                <Field label="Shape" value={unit.shape} onChange={(shape) => set({ shape })} />
                <Field label="Engine" value={unit.engine} onChange={(engine) => set({ engine })} />
              </>
            )}
            {unit.type === 'dropship' && (
              <>
                <Num label="Mech Capacity" value={unit.mechCapacity} onChange={(mechCapacity) => set({ mechCapacity })} />
                <Num label="Fighter Capacity" value={unit.fighterCapacity} onChange={(fighterCapacity) => set({ fighterCapacity })} />
                <Num label="Super Heavy Vehicle Capacity" value={unit.superHeavyVehicleCapacity} onChange={(superHeavyVehicleCapacity) => set({ superHeavyVehicleCapacity })} />
                <Num label="Heavy Vehicle Capacity" value={unit.heavyVehicleCapacity} onChange={(heavyVehicleCapacity) => set({ heavyVehicleCapacity })} />
                <Num label="Light Vehicle Capacity" value={unit.lightVehicleCapacity} onChange={(lightVehicleCapacity) => set({ lightVehicleCapacity })} />
                <Num label="Battle Armor Capacity" value={unit.battleArmorCapacity} onChange={(battleArmorCapacity) => set({ battleArmorCapacity })} />
                <Num label="Infantry Capacity" value={unit.infantryCapacity} onChange={(infantryCapacity) => set({ infantryCapacity })} />
                <Num label="Small Craft Capacity" value={unit.smallCraftCapacity} onChange={(smallCraftCapacity) => set({ smallCraftCapacity })} />
                <Num label="Cargo Capacity" value={unit.cargoCapacity} onChange={(cargoCapacity) => set({ cargoCapacity })} />
                <Num label="Dropcollar usage" value={unit.dropcollarUsage} onChange={(dropcollarUsage) => set({ dropcollarUsage })} />
              </>
            )}
            {unit.type === 'spaceShip' && (
              <>
                <Num label="Docking Collars" value={unit.dockingCollars} onChange={(dockingCollars) => set({ dockingCollars })} />
                <Num label="Cargo Capacity" value={unit.cargoCapacity} onChange={(cargoCapacity) => set({ cargoCapacity })} />
                <Num label="Small Craft Capacity" value={unit.smallCraftCapacity} onChange={(smallCraftCapacity) => set({ smallCraftCapacity })} />
                <Num label="Fighter Capacity" value={unit.fighterCapacity} onChange={(fighterCapacity) => set({ fighterCapacity })} />
              </>
            )}
          </div>
          <div className="stack" style={{ marginTop: 10 }}>
            <label>
              Weaponry
              <textarea value={unit.weaponry} onChange={(e) => set({ weaponry: e.target.value })} />
            </label>
            <label>
              Ammo Tonnage Breakdown (By Type) — example: AC20: 2; LRM: 1
              <input value={ammoText} onChange={(e) => setAmmo(e.target.value)} />
            </label>
          </div>
          <div className="toolbar" style={{ marginTop: 12 }}>
            <button className="btn primary" data-testid="save-unit" onClick={onSave}>
              Save Unit
            </button>
            <button className="btn" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  testId
}: {
  label: string
  value: string
  onChange: (value: string) => void
  testId?: string
}) {
  return (
    <label>
      {label}
      <input data-testid={testId} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label>
      {label}
      <input
        type="number"
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}
