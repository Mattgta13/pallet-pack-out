import type { PackOutResult } from '@packout/engine';
import { directionLabel, PATTERN_LABEL, resultKey } from '../describe';
import { Check } from './Fields';
import { fmtInt, fmtLen, fmtPct, type UnitSystem } from '../units';

interface Props {
  results: PackOutResult[];
  selected: PackOutResult | undefined;
  onSelect: (key: string) => void;
  isSheet: boolean;
  busy: boolean;
  ms: number | null;
  /** Show the solver's optimization notes (also on the spec sheet). */
  showNotes: boolean;
  onShowNotes: (v: boolean) => void;
}

/** The pack-out options the solver found; the selected one is what the spec sheet shows. */
export function Options({ results, selected, onSelect, isSheet, busy, ms, showNotes, onShowNotes }: Props) {
  const r = selected ?? results[0];
  const unitWord = isSheet ? 'sheets' : 'cases';
  const best = results[0].total;
  return (
    <section className="card options-card">
      <div className="card-head">
        <h3>Options</h3>
        <span className="muted small">{busy ? 'Recalculating…' : ms != null ? `Solved in ${ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`}` : ''}</span>
      </div>
      <p className="muted small options-hint">Click an option to put it on the spec sheet.</p>
      <table className="options compact">
        <thead>
          <tr>
            <th>Pack-out</th>
            <th className="r">Total {unitWord}</th>
            <th className="r">Cube</th>
          </tr>
        </thead>
        <tbody>
          {results.map((x) => {
            const k = resultKey(x);
            const on = resultKey(r) === k;
            return (
              <tr key={k} className={on ? 'on' : ''} onClick={() => onSelect(k)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onSelect(k)} aria-selected={on}>
                <td>
                  <div className="opt-main">{x.perLayer} × {isSheet ? x.sheetsPerStack : x.layers} · {PATTERN_LABEL[x.pattern]}</div>
                  <div className="opt-sub">
                    {x.orientation} · {x.stacking === 'interlock' ? `Patterned, ${Math.round(x.bridging * 100)}% tied` : 'All same'}
                    {x.direction !== 'mixed' && ` · ${directionLabel(x)}`}
                  </div>
                </td>
                <td className="r num"><b>{fmtInt(x.total)}</b>{x.total < best && <div className="delta">−{fmtInt(best - x.total)}</div>}</td>
                <td className="r num">{fmtPct(x.cubeEfficiency)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="notes-toggle">
        <Check label="Show optimization notes on the spec sheet" checked={showNotes} onChange={onShowNotes} />
      </div>
      {showNotes && r.notes.map((n) => <p key={n} className="note small">{n}</p>)}
    </section>
  );
}

/** The result is the most this search can fit: no direction lock is costing units. */
export const isOptimized = (r: PackOutResult) => !r.mixedPerLayer;

/** The optimization comment: the actual result of the search, nothing theoretical. */
export function bestFound(r: PackOutResult, isSheet: boolean, stackWord = 'stacks'): string {
  const per = isSheet ? `${stackWord} per pallet` : 'per layer';
  // A locked direction that costs units is not the best found: say what it gives up.
  if (r.mixedPerLayer) return `Not optimized: ${r.perLayer} ${per} with all ${r.direction}. Mixing directions would fit ${r.mixedPerLayer}.`;
  return `Best found: ${r.perLayer} ${per}${r.pattern === 'nested' ? ', nesting the die-cut shapes' : ''}.`;
}

export const signed = (v: number, u: UnitSystem) => `${v > 0.00005 ? '+' : ''}${fmtLen(v, u)}`;
