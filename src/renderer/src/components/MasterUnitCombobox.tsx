import { useMemo, useState } from 'react'
import { searchMasterUnits } from '@shared/sortFilter'
import { UNIT_TYPE_LABELS, type MasterUnit } from '@shared/types'
import { formatUnitTonnage } from '@shared/weightClass'

export function MasterUnitCombobox({
  units,
  onAdd
}: {
  units: MasterUnit[]
  onAdd: (unit: MasterUnit) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const results = useMemo(() => searchMasterUnits(units, query, 40), [units, query])

  const addActive = () => {
    const unit = results[active]
    if (!unit) return
    onAdd(unit)
    setQuery('')
    setOpen(false)
    setActive(0)
  }

  return (
    <div className="combo">
      <input
        data-testid="master-combobox"
        placeholder="Search name, type, book, weapons"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((i) => Math.min(results.length - 1, i + 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((i) => Math.max(0, i - 1))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            addActive()
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {open && (
        <div className="combo-list" data-testid="master-combobox-results">
          {results.length === 0 && <div className="combo-empty">No matching units</div>}
          {results.map((unit, index) => (
            <button
              key={unit.id}
              type="button"
              className={index === active ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onAdd(unit)
                setQuery('')
                setOpen(false)
              }}
            >
              <span className="combo-name">{unit.name}</span>
              <span className="combo-meta">{UNIT_TYPE_LABELS[unit.type]} · {formatUnitTonnage(unit.type, unit.tonnage)} t · BV {unit.bv}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
