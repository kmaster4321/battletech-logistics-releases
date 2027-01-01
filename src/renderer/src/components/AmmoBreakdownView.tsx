import { ammoBreakdownRows, ammoBreakdownTotal, roundTons } from '@shared/totals'
import type { AmmoBreakdown } from '@shared/types'

export function AmmoBreakdownView({ breakdown, testId }: { breakdown: AmmoBreakdown | undefined; testId?: string }) {
  const rows = ammoBreakdownRows(breakdown)
  if (rows.length === 0) {
    return <div className="ammo-empty" data-testid={testId}>No ammo listed</div>
  }
  return (
    <div className="ammo-scroll">
      <table className="ammo-table" data-testid={testId}>
        <tbody>
          {rows.map((row) => (
            <tr key={row.type}>
              <td>{row.type}</td>
              <td className="num">{roundTons(row.tons)} t</td>
            </tr>
          ))}
          <tr className="ammo-total">
            <td>Total</td>
            <td className="num">{roundTons(ammoBreakdownTotal(breakdown))} t</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
