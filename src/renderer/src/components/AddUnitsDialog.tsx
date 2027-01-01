import { useMemo, useState } from 'react'
import { filterMasterUnits, sortUnits, type SortField } from '@shared/sortFilter'
import { UNIT_TYPE_LABELS, UNIT_TYPES, type MasterUnit, type UnitType, type WeightClass } from '@shared/types'
import { formatUnitTonnage, weightClassFilterLabel, weightClassesForType } from '@shared/weightClass'

const RENDER_LIMIT = 250

export function AddUnitsDialog({
  units,
  onCancel,
  onAdd
}: {
  units: MasterUnit[]
  onCancel: () => void
  onAdd: (selected: MasterUnit[], quantity: number) => void
}) {
  const [type, setType] = useState<UnitType | 'all'>('all')
  const [search, setSearch] = useState('')
  const [weight, setWeight] = useState<WeightClass | 'All'>('All')
  const [sort, setSort] = useState<SortField>('name')
  const [dir, setDir] = useState<'asc' | 'desc'>('asc')
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [quantity, setQuantity] = useState(1)

  const filtered = useMemo(
    () => sortUnits(filterMasterUnits(units, { type, search, weightClass: type === 'all' ? 'All' : weight }), sort, dir),
    [units, type, search, weight, sort, dir]
  )
  const visible = filtered.slice(0, RENDER_LIMIT)
  const weightOptions = type === 'all' ? [] : weightClassesForType(type)
  const chosen = units.filter((unit) => selected[unit.id])

  return (
    <div className="modal-back">
      <div className="modal picker-modal" data-testid="add-units-dialog">
        <div className="panel-h">
          <span>Add Units</span>
          <button className="btn" onClick={onCancel}>Close</button>
        </div>
        <div className="panel-b">
          <div className="filters">
            <select data-testid="picker-type" value={type} onChange={(e) => { setType(e.target.value as UnitType | 'all'); setWeight('All') }}>
              <option value="all">All types</option>
              {UNIT_TYPES.map((item) => <option key={item} value={item}>{UNIT_TYPE_LABELS[item]}</option>)}
            </select>
            <input data-testid="picker-search" placeholder="Search name, type, book, weapons" value={search} onChange={(e) => setSearch(e.target.value)} />
            {type !== 'all' && weightOptions.length > 0 && (
              <select value={weight} onChange={(e) => setWeight(e.target.value as WeightClass | 'All')}>
                <option value="All">All weight classes</option>
                {weightOptions.map((item) => <option key={item} value={item}>{weightClassFilterLabel(type, item)}</option>)}
              </select>
            )}
            <select value={sort} onChange={(e) => setSort(e.target.value as SortField)}>
              <option value="name">Sort: Name</option>
              <option value="tonnage">Sort: Tonnage</option>
              <option value="bv">Sort: BV</option>
              <option value="cost">Sort: Cost</option>
            </select>
            <button className="btn" onClick={() => setDir(dir === 'asc' ? 'desc' : 'asc')}>{dir === 'asc' ? 'Ascending' : 'Descending'}</button>
          </div>
          <p className="small muted">{filtered.length} matching · {chosen.length} selected{filtered.length > RENDER_LIMIT ? ` · showing first ${RENDER_LIMIT}` : ''}</p>
          <div className="picker-table">
            <table className="spec">
              <thead>
                <tr><th></th><th>Name</th><th>Type</th><th className="num">Tons</th><th className="num">BV</th><th>Source</th></tr>
              </thead>
              <tbody>
                {visible.map((unit) => (
                  <tr key={unit.id}>
                    <td>
                      <input
                        type="checkbox"
                        data-testid={`picker-check-${unit.name}`}
                        checked={Boolean(selected[unit.id])}
                        onChange={(e) => setSelected((prev) => ({ ...prev, [unit.id]: e.target.checked }))}
                      />
                    </td>
                    <td>{unit.name}</td>
                    <td>{UNIT_TYPE_LABELS[unit.type]}</td>
                    <td className="num">{formatUnitTonnage(unit.type, unit.tonnage)}</td>
                    <td className="num">{unit.bv}</td>
                    <td>{unit.sourceBook}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="toolbar" style={{ marginTop: 10 }}>
            <label className="row">Quantity
              <input data-testid="picker-quantity" type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))} />
            </label>
            <button
              className="btn primary"
              data-testid="picker-add"
              disabled={chosen.length === 0}
              onClick={() => onAdd(chosen, quantity)}
            >
              Add Selected
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
