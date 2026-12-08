import { useEffect, useRef, useState } from 'react';
import { backupName, downloadData } from '../backup';
import { TextField } from './Fields';

/** Names the export file in browsers that have no Save dialog of their own for web pages. */
export function ExportDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(() => backupName().replace(/\.json$/, ''));
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    d?.querySelector('input')?.select();
  }, []);
  return (
    <dialog ref={ref} className="library export-dialog" aria-label="Export data" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); downloadData(name); onClose(); }}>
        <h3>Export data</h3>
        <TextField label="File name" value={name} onChange={setName} />
        <p className="muted small">
          Saved as a .json file in your browser's download folder. To pick the folder each time, turn on
          "ask where to save" in your browser's download settings, or use Chrome or Edge.
        </p>
        <div className="export-actions">
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={!name.trim()}>Save</button>
        </div>
      </form>
    </dialog>
  );
}
