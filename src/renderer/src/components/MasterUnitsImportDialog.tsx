import { useState } from 'react'
import { applyMasterUnitsImport, importResultSummary, type MasterUnitImportPreview } from '@shared/masterUnitsFile'
import { UNIT_TYPE_LABELS, type MasterUnit, type UnitType } from '@shared/types'

export function MasterUnitsImportDialog({
  preview,
  existing,
  onCancel,
  onImport
}: {
  preview: MasterUnitImportPreview
  existing: MasterUnit[]
  onCancel: () => void
  onImport: (units: MasterUnit[], summary: string) => void
}) {
  const [showSkipped, setShowSkipped] = useState(false)
  const summary = `Will add ${preview.toAdd.length}, skip ${preview.skipped.length} with existing names`
  return (
    <div className="modal-back">
      <div className="modal" data-testid="master-import-preview">
        <div className="panel-h"><span>Import Master Units</span></div>
        <div className="panel-b">
          {preview.fileError && <div className="banner error">{preview.fileError}</div>}
          <p data-testid="master-import-summary">{summary}</p>
          <p>{preview.valid.length} valid · {preview.invalid.length} invalid</p>
          <ul>
            {Object.entries(preview.countsByType).map(([type, count]) => (
              <li key={type}>{UNIT_TYPE_LABELS[type as UnitType] || type}: {count}</li>
            ))}
          </ul>
          {preview.invalid.length > 0 && (
            <div className="banner error">
              {preview.invalid.slice(0, 12).map((issue) => (
                <div key={issue.index}>{issue.name}: {issue.errors.join(' ')}</div>
              ))}
            </div>
          )}
          {preview.skipped.length > 0 && (
            <div>
              <button className="btn" data-testid="master-import-skipped-toggle" onClick={() => setShowSkipped((open) => !open)}>
                {showSkipped ? 'Hide skipped names' : 'Show skipped names'}
              </button>
              {showSkipped && (
                <ul data-testid="master-import-skipped">
                  {preview.skipped.map((item) => (
                    <li key={`${item.index}-${item.name}`}>{item.name} ({item.reason === 'existing-name' ? 'already in the Master List' : 'repeated earlier in this file'})</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="toolbar" style={{ marginTop: 10 }}>
            <button
              className="btn primary"
              data-testid="master-import-confirm"
              disabled={preview.toAdd.length === 0}
              onClick={() => onImport(
                applyMasterUnitsImport(existing, preview.toAdd),
                importResultSummary(preview.toAdd.length, preview.skipped.length)
              )}
            >
              Import Units
            </button>
            <button className="btn" onClick={onCancel}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  )
}
