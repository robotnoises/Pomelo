import type { LibraryFilter, Track } from '../types';
import { Card, CardContent } from './ui/card';
import { ScrollArea } from './ui/scroll-area';
import { cn } from '../lib/utils';

type Props = { tracks: Track[]; filter: LibraryFilter; onFilter: (filter: LibraryFilter) => void };
const active = (filter: LibraryFilter, type: LibraryFilter['type'], value?: string) => filter.type === type && (!value || ('value' in filter && filter.value === value));

export function Sidebar({ tracks, filter, onFilter }: Props) {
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
      </nav>
      <SectionLabel className="mt-6">Album Artists</SectionLabel>
      <nav className="space-y-0.5 pb-4">
        {artists.map((artist) => <SideButton key={artist} label={artist} selected={active(filter, 'artist', artist)} onClick={() => onFilter({ type: 'artist', value: artist })}/>) }
      </nav>
    </ScrollArea>
    <Card className="mt-3 bg-slate-800/80"><CardContent className="p-3"><div className="flex items-center gap-2 text-[11px] font-semibold text-slate-200"><span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,.55)]"/>M0 Pura Sync Ready</div><p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">Covers auto-scaled to <span className="font-mono text-slate-300">500×500</span> JPEG + <span className="font-mono text-slate-300">cover.jpg</span> per album.</p></CardContent></Card>
  </aside>;
}

function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) { return <h3 className={cn('mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500', className)}>{children}</h3>; }
function SideButton({ label, count, selected, warning, onClick }: { label: string; count?: number; selected: boolean; warning?: boolean; onClick: () => void }) { return <button onClick={onClick} className={cn('flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-left text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200', selected && (warning ? 'bg-gradient-to-b from-amber-500 to-amber-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3)] hover:text-white' : 'bg-gradient-to-b from-blue-500 to-blue-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)] hover:text-white'))}><span className="truncate">{label}</span>{count !== undefined && <span className={cn('font-mono text-[10px]', warning && !selected && count > 0 && 'rounded-full bg-amber-500/20 px-1.5 py-0.5 text-amber-300')}>{count}</span>}</button>; }
