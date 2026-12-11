import type { LibraryFilter, Track } from '../types';
import { ScrollArea } from './ui/scroll-area';
import { cn } from '../lib/utils';

type Props = { tracks: Track[]; filter: LibraryFilter; activeDownloads?: number; onFilter: (filter: LibraryFilter) => void };
const active = (filter: LibraryFilter, type: LibraryFilter['type'], value?: string) => filter.type === type && (!value || ('value' in filter && filter.value === value));

export function Sidebar({ tracks, filter, activeDownloads = 0, onFilter }: Props) {
  const artists = [...new Set(tracks.map((track) => track.albumArtist))].sort();
  const reviewCount = tracks.filter((track) => track.needsReview).length;
  const recentCount = tracks.filter((track) => Date.now() / 1000 - track.updatedAt < 86400 * 7).length;
  return <aside className="mac-sidebar flex w-52 shrink-0 flex-col border-r border-slate-800 p-3">
    <ScrollArea className="min-h-0 flex-1">
      <SectionLabel>Library</SectionLabel>
      <nav className="space-y-1">
        <SideButton label="All Tracks" count={tracks.length} selected={active(filter, 'all')} onClick={() => onFilter({ type: 'all' })}/>
        <SideButton label="Needs Review" count={reviewCount} warning selected={active(filter, 'review')} onClick={() => onFilter({ type: 'review' })}/>
        <SideButton label="Recent Imports" count={recentCount} selected={active(filter, 'recent')} onClick={() => onFilter({ type: 'recent' })}/>
        {activeDownloads > 0 && <SideButton label="Downloads" count={activeDownloads} live selected={active(filter, 'downloads')} onClick={() => onFilter({ type: 'downloads' })}/>} 
      </nav>
      <SectionLabel className="mt-6">Album Artists</SectionLabel>
      <nav className="space-y-0.5 pb-4">
        {artists.map((artist) => <SideButton key={artist} label={artist} selected={active(filter, 'artist', artist)} onClick={() => onFilter({ type: 'artist', value: artist })}/>) }
      </nav>
    </ScrollArea>
  </aside>;
}

function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) { return <h3 className={cn('mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500', className)}>{children}</h3>; }
function SideButton({ label, count, selected, warning, live, onClick }: { label: string; count?: number; selected: boolean; warning?: boolean; live?: boolean; onClick: () => void }) { return <button onClick={onClick} className={cn('flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-left text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200', selected && (warning ? 'bg-gradient-to-b from-amber-500 to-amber-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3)] hover:text-white' : 'bg-gradient-to-b from-blue-500 to-blue-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)] hover:text-white'))}><span className="flex min-w-0 items-center gap-2">{live && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400"/>}<span className="truncate">{label}</span></span>{count !== undefined && <span className={cn('font-mono text-[10px]', warning && !selected && count > 0 && 'rounded-full bg-amber-500/20 px-1.5 py-0.5 text-amber-300')}>{count}</span>}</button>; }
