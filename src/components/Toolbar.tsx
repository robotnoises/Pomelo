import { FolderOpen, Plus, Search } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Button } from './ui/button';
import { Input } from './ui/input';

type Props = { search: string; onSearch: (value: string) => void; onAdd: () => void; onReveal: () => void };

export function Toolbar({ search, onSearch, onAdd, onReveal }: Props) {
  const isTauri = '__TAURI_INTERNALS__' in window;
  const handleMouseDown = (event: React.MouseEvent<HTMLElement>) => {
    if (!isTauri || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, input, label')) return;
    void getCurrentWindow().startDragging();
  };
  return <header className="mac-toolbar flex h-[76px] shrink-0 items-center gap-6 border-b border-slate-800 px-5" data-tauri-drag-region onMouseDown={handleMouseDown}>
    <div className="flex h-full min-w-[72px] flex-1 items-center" data-tauri-drag-region>
      {!isTauri && <div className="flex items-center gap-2" aria-label="Window controls" data-tauri-drag-region><span className="h-3 w-3 rounded-full bg-rose-500"/><span className="h-3 w-3 rounded-full bg-amber-400"/><span className="h-3 w-3 rounded-full bg-emerald-400"/></div>}
    </div>
    <div className="flex min-w-0 items-center justify-end gap-3">
      <label className="relative w-full max-w-[320px]"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"/><Input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search title, artist, album..." className="pl-9"/></label>
      <Button variant="primary" onClick={onAdd}><Plus/>Add Music</Button>
      <Button onClick={onReveal}><FolderOpen className="text-blue-400"/>Reveal in Finder</Button>
    </div>
  </header>;
}
