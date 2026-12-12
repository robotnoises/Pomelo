import { Disc3, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Track } from '../types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { cn } from '../lib/utils';

type Props = { tracks: Track[]; selectedId: number | null; playingId: number | null; isPlaying: boolean; filterLabel?: string; onSelect: (track: Track) => void; onPlay: (track: Track) => void };
const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const ROW_HEIGHT = 48;
const HEADER_HEIGHT = 40;
const OVERSCAN = 8;

export function TrackTable({ tracks, selectedId, playingId, isPlaying, filterLabel = 'All Tracks', onSelect, onPlay }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(480);
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const updateHeight = () => setViewportHeight(element.clientHeight);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = 0; setScrollTop(0); }, [tracks]);
  const start = Math.max(0, Math.floor(Math.max(0, scrollTop - HEADER_HEIGHT) / ROW_HEIGHT) - OVERSCAN);
  const end = Math.min(tracks.length, Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN);
  const visibleTracks = tracks.slice(start, end);
  const topSpacer = start * ROW_HEIGHT;
  const bottomSpacer = (tracks.length - end) * ROW_HEIGHT;
  return <section className="mac-content relative flex min-w-0 flex-1 flex-col overflow-hidden">
    <div className="flex h-12 shrink-0 items-center border-b border-slate-800 px-4"><div className="flex items-baseline gap-2"><strong className="text-[13px] font-medium text-slate-100">{filterLabel}</strong><span className="font-mono text-xs text-slate-500">{tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}</span></div></div>
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto" onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
      <Table className="table-fixed">
        <TableHeader className="sticky top-0 z-10 bg-slate-800/95 backdrop-blur"><TableRow className="border-slate-800 hover:bg-transparent"><TableHead className="w-14">#</TableHead><TableHead className="w-[calc((100%_-_15.5rem)/3)]">Title</TableHead><TableHead className="w-[calc((100%_-_15.5rem)/3)]">Artist</TableHead><TableHead className="w-[calc((100%_-_15.5rem)/3)]">Album</TableHead><TableHead className="w-28">Format</TableHead><TableHead className="w-20 text-right">Time</TableHead></TableRow></TableHeader>
        <TableBody>{topSpacer > 0 && <tr aria-hidden="true"><td colSpan={6} style={{ height: topSpacer, padding: 0, border: 0 }}/></tr>}{visibleTracks.map((track, index) => { const selectedRow = selectedId === track.id; const current = playingId === track.id; return <TableRow key={track.id} aria-rowindex={start + index + 2} onClick={() => onSelect(track)} onDoubleClick={() => onPlay(track)} className={cn('cursor-default text-slate-400 hover:bg-slate-800/45', selectedRow && 'bg-slate-800/70 text-slate-100 hover:bg-slate-800')}>
          <TableCell className="font-mono text-xs text-slate-500">{current ? (isPlaying ? <span className="equalizer"><i/><i/><i/></span> : <Play className="h-3 w-3 fill-blue-400 text-blue-400"/>) : track.trackNum ? String(track.trackNum).padStart(2,'0') : '—'}</TableCell>
          <TableCell><span className="block truncate font-medium text-slate-100">{track.title}</span></TableCell>
          <TableCell className="truncate">{track.artist || '—'}</TableCell><TableCell className="truncate">{track.album || '—'}</TableCell><TableCell><span className="font-mono text-xs text-slate-500">{track.format}</span></TableCell><TableCell className="text-right font-mono text-xs text-slate-500">{time(track.durationSecs)}</TableCell>
        </TableRow>; })}{bottomSpacer > 0 && <tr aria-hidden="true"><td colSpan={6} style={{ height: bottomSpacer, padding: 0, border: 0 }}/></tr>}</TableBody>
      </Table>
    </div>
    {!tracks.length && <div className="absolute inset-x-0 bottom-0 top-[88px] flex flex-col items-center justify-center text-center"><Disc3 className="mb-4 h-10 w-10 text-slate-700" strokeWidth={1.25}/><strong className="text-sm font-semibold text-slate-200">No tracks found</strong><span className="mt-1 text-xs text-slate-500">Try another filter or add music to your library.</span></div>}
  </section>;
}
