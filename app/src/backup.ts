/**
 * Moving saved data between computers: everything the app keeps in this
 * browser (libraries, current job, logo, settings) as one JSON file.
 */
const PREFIX = 'ppo.';
const FORMAT = 'pallet-pack-out-backup';

type SavePicker = (o: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

function backupBlob() {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(PREFIX)) data[k] = localStorage.getItem(k) ?? '';
  }
  const file = { format: FORMAT, version: 1, saved: new Date().toISOString(), data };
  return new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' });
}

/** Suggested file name, with today's local date. */
export function backupName() {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `pallet-pack-out-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json`;
}

/**
 * Save through the computer's own Save dialog (folder and name). Returns 'unsupported' when
 * the browser has none (Safari, Firefox): ask for a name and use downloadData instead.
 */
export async function saveDataAs(): Promise<'done' | 'cancelled' | 'unsupported' | 'failed'> {
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  if (!picker) return 'unsupported';
  let handle: FileSystemFileHandle;
  try {
    handle = await picker.call(window, {
      suggestedName: backupName(),
      types: [{ description: 'Pallet Pack-Out data', accept: { 'application/json': ['.json'] } }],
    });
  } catch (e) {
    return (e as DOMException)?.name === 'AbortError' ? 'cancelled' : 'unsupported';
  }
  try {
    const out = await handle.createWritable();
    await out.write(backupBlob());
    await out.close();
    return 'done';
  } catch {
    return 'failed';
  }
}

/** Save as an ordinary browser download with the given name. */
export function downloadData(name: string) {
  const base = name.trim().replace(/\.json$/i, '').replace(/[\\/:*?"<>|]/g, '-').trim();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(backupBlob());
  a.download = base ? `${base}.json` : backupName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Replace this browser's data with a backup file, then reload. Returns an error message on failure. */
export async function importData(f: File): Promise<string | null> {
  let file: { format?: string; data?: Record<string, unknown> };
  try {
    file = JSON.parse(await f.text());
  } catch {
    return 'That file is not a Pallet Pack-Out backup.';
  }
  if (file.format !== FORMAT || !file.data || typeof file.data !== 'object') return 'That file is not a Pallet Pack-Out backup.';
  const entries = Object.entries(file.data).filter(([k, v]) => k.startsWith(PREFIX) && typeof v === 'string') as [string, string][];
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
    for (const [k, v] of entries) localStorage.setItem(k, v);
  } catch {
    return 'The backup could not be saved in this browser (storage full or blocked).';
  }
  location.reload();
  return null;
}
