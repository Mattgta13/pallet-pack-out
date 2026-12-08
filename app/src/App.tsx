import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLogo } from './logo';
import { importData, saveDataAs } from './backup';
import { ExportDialog } from './components/ExportDialog';
import { InputPanel } from './components/InputPanel';
import { Options } from './components/Results';
import { SheetPages } from './components/SheetPages';
import { ColumnResizer, useInputWidth } from './components/ColumnResizer';
import { SpecSheet } from './components/SpecSheet';
import { LibraryEditor, type LibraryTab } from './components/LibraryEditor';
import { TruckSheet } from './components/TruckSheet';
import { ConfirmButton, Segmented } from './components/Fields';
import { toInput, useJob } from './job';
import { useFlutes, usePallets, useTrailers } from './library';
import { useSolver } from './useSolver';
import { resultKey } from './describe';
import type { UnitSystem } from './units';

const UNITS_KEY = 'ppo.units.v1';
const NOTES_KEY = 'ppo.showNotes.v1';

export default function App() {
  const { job, set, reset } = useJob();
  const pallets = usePallets();
  const flutes = useFlutes();
  const trailers = useTrailers();
  const [units, setUnits] = useState<UnitSystem>(() => {
    try {
      return (localStorage.getItem(UNITS_KEY) as UnitSystem) || 'imperial';
    } catch {
      return 'imperial';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(UNITS_KEY, units);
    } catch {
      /* ignore */
    }
  }, [units]);

  // Optimization notes: one setting for the results panel and the spec sheet.
  const [showNotes, setShowNotes] = useState(() => {
    try { return localStorage.getItem(NOTES_KEY) !== '0'; } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem(NOTES_KEY, showNotes ? '1' : '0'); } catch { /* ignore */ }
  }, [showNotes]);

  const [inputW, setInputW] = useInputWidth();
  const logo = useLogo();
  const logoInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const [naming, setNaming] = useState(false);
  const exportData = async () => {
    const r = await saveDataAs();
    if (r === 'unsupported') setNaming(true);
    else if (r === 'failed') alert('The file could not be saved there. Try another folder.');
  };

  const [library, setLibrary] = useState<null | LibraryTab>(null);
  const [selKey, setSelKey] = useState<string | null>(null);

  const pallet = pallets.rows.find((p) => p.id === job.palletId) ?? pallets.rows[0];
  // Keep the job pointing at a pallet that exists.
  useEffect(() => {
    if (pallet && pallet.id !== job.palletId && pallet.id) set('palletId', pallet.id);
  }, [pallet, job.palletId, set]);

  const input = useMemo(() => toInput(job, pallet, flutes.rows), [job, pallet, flutes.rows]);
  const { results, error, busy, ms } = useSolver(input);
  const selected = results.find((r) => resultKey(r) === selKey) ?? results[0];

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand-mark">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <rect x="3" y="13" width="18" height="3" rx="0.5" fill="var(--pallet)" />
            <rect x="4" y="5" width="7.5" height="7.5" rx="0.5" fill="var(--kraft)" stroke="var(--kraft-dark)" />
            <rect x="12.5" y="5" width="7.5" height="7.5" rx="0.5" fill="var(--rot)" stroke="var(--rot-dark)" />
            <rect x="4" y="17" width="2" height="3" fill="var(--pallet-dark)" /><rect x="11" y="17" width="2" height="3" fill="var(--pallet-dark)" /><rect x="18" y="17" width="2" height="3" fill="var(--pallet-dark)" />
          </svg>
          <span>Pallet Pack-Out</span>
        </div>
        <div className="topbar-right">
          <Segmented ariaLabel="Units" value={units} onChange={setUnits} options={[{ value: 'imperial', label: 'in / lb' }, { value: 'metric', label: 'mm / kg' }]} />
          <input ref={backupInput} type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const err = await importData(f); if (err) alert(err); } }} />
          <input ref={logoInput} type="file" accept="image/*,.svg" hidden onChange={(e) => { logo.upload(e.target.files?.[0]); e.target.value = ''; }} />
          <button className="ghost" onClick={exportData} title="Choose a folder and name, then save your pallets, flutes, trailers, current job, logo and settings to a file, to use on another computer">Export data</button>
          <ConfirmButton label="Import data" confirmLabel="Replace all data here?" title="Load a file saved with Export data; it replaces everything saved in this browser" onConfirm={() => backupInput.current?.click()} />
          <ConfirmButton label="New" confirmLabel="Clear all inputs?" title="Start a new pack-out; the current inputs will be cleared" onConfirm={reset} />
          <button className="ghost" onClick={() => logoInput.current?.click()}>{logo.logo ? 'Change logo' : 'Upload logo'}</button>
          {logo.logo && <ConfirmButton label="Remove logo" confirmLabel="Click again to remove" title="Remove the logo from all spec sheets" onConfirm={logo.remove} />}
          <button className="primary" disabled={!selected || !pallet} onClick={() => window.print()}>Print / Save PDF</button>
        </div>
      </header>

      <main className="calc" style={{ '--input-w': `${inputW}px` } as React.CSSProperties}>
        <div className="input-col">
          <InputPanel job={job} set={set} units={units} pallets={pallets.rows} flutes={flutes.rows} trailers={trailers.rows} onManage={setLibrary}
            afterLimits={pallet && !error && selected && (
              <Options results={results} selected={selected} onSelect={setSelKey} isSheet={job.productType === 'sheet'} busy={busy} ms={ms} showNotes={showNotes} onShowNotes={setShowNotes} singleView={job.singleView} onSingleView={(v) => set('singleView', v)} />
            )}
          />
        </div>
        <ColumnResizer width={inputW} onWidth={setInputW} />
        <div className="sheet-col">
          {logo.error && <p className="note logo-error" role="alert">{logo.error} <button type="button" className="link" onClick={logo.clearError}>Dismiss</button></p>}
          {!pallet ? (
            <div className="empty card">Add a pallet to get started.</div>
          ) : error ? (
            <div className="empty card"><b>Can't calculate yet.</b> {error}</div>
          ) : !selected ? (
            <div className="empty card">{busy ? 'Calculating…' : 'Nothing fits within these limits. Check the dimensions, max height and weight.'}</div>
          ) : (
            <SheetPages>
              <SpecSheet job={job} result={selected} pallet={pallet} flutes={flutes.rows} units={units} showNotes={showNotes} isBest={selected.total >= results[0].total} logo={logo.logo} onPickLogo={() => logoInput.current?.click()} pages={job.truckPage && trailers.rows.length ? 2 : 1} />
              {job.truckPage && <TruckSheet job={job} result={selected} pallet={pallet} trailers={trailers.rows} units={units} showNotes={showNotes} logo={logo.logo} onPickLogo={() => logoInput.current?.click()} />}
            </SheetPages>
          )}
        </div>
      </main>

      {naming && <ExportDialog onClose={() => setNaming(false)} />}
      {library && (
        <LibraryEditor
          tab={library}
          onTab={setLibrary}
          pallets={pallets}
          flutes={flutes}
          trailers={trailers}
          units={units}
          onClose={() => setLibrary(null)}
          inUse={{ palletId: job.palletId, fluteIds: [job.fluteId, job.caseFluteId].filter(Boolean), trailerId: job.trailerId }}
        />
      )}
    </div>
  );
}
