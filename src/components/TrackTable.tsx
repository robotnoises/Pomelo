import { Play } from 'lucide-react';
import type { Track } from '../types';
import { Badge } from './ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { cn } from '../lib/utils';

type Props = { tracks: Track[]; selectedId: number | null; playingId: number | null; isPlaying: boolean; filterLabel?: string; onSelect: (track: Track) => void; onPlay: (track: Track) => void };
const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function TrackTable({ tracks, selectedId, playingId, isPlaying, filterLabel = 'All Tracks', onSelect, onPlay }: Props) {
  const selected = tracks.find((track) => track.id === selectedId) ?? tracks[0];
  const folder = selected ? `~/Music/JukeJamz/${selected.albumArtist}/${selected.album}/` : '~/Music/JukeJamz/';
  return <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-900">
    <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/95 px-4"><div className="flex items-center gap-2"><strong className="text-xs font-semibold text-slate-100">{filterLabel}</strong><span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">{tracks.length}</span></div><div className="min-w-0 truncate font-mono text-[10px] text-slate-500"><span>Path: </span><span className="text-slate-300">{folder}</span></div></div>
    <div className="min-h-0 flex-1 overflow-auto">
      <Table className="table-fixed">
        <TableHeader className="sticky top-0 z-10 bg-slate-800/95 backdrop-blur"><TableRow className="border-slate-800 hover:bg-transparent"><TableHead className="w-14">#</TableHead><TableHead>Title</TableHead><TableHead className="w-[21%]">Artist</TableHead><TableHead className="w-[23%]">Album</TableHead><TableHead className="w-28">Format</TableHead><TableHead className="w-20 text-right">Time</TableHead></TableRow></TableHeader>
        <TableBody>{tracks.map((track) => { const selectedRow = selectedId === track.id; const current = playingId === track.id; return <TableRow key={track.id} onClick={() => onSelect(track)} onDoubleClick={() => onPlay(track)} className={cn('cursor-default text-slate-400 hover:bg-slate-800/45', selectedRow && 'bg-blue-950/55 text-blue-100 hover:bg-blue-950/65')}>
          <TableCell className="font-mono text-[10px] text-slate-500">{current ? (isPlaying ? <span className="equalizer"><i/><i/><i/></span> : <Play className="h-3 w-3 fill-blue-400 text-blue-400"/>) : track.trackNum ? String(track.trackNum).padStart(2,'0') : '—'}</TableCell>
          <TableCell><div className="flex min-w-0 items-center gap-2"><span className="truncate font-medium text-slate-100">{track.title}</span>{track.needsReview && <Badge variant="warning" className="shrink-0">Needs Review</Badge>}</div></TableCell>
          <TableCell className="truncate">{track.artist}</TableCell><TableCell className="truncate">{track.album}</TableCell><TableCell><span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 font-mono text-[9px] text-slate-400">{track.format}</span></TableCell><TableCell className="text-right font-mono text-[10px] text-slate-500">{time(track.durationSecs)}</TableCell>
        </TableRow>; })}</TableBody>
      </Table>
    </div>
    {!tracks.length && <div className="absolute inset-x-0 bottom-0 top-[88px] flex flex-col items-center justify-center text-center"><div className="empty-record mb-4"><div/></div><strong className="text-sm font-semibold text-slate-200">No tracks found</strong><span className="mt-1 text-xs text-slate-500">Try another filter or add music to your library.</span></div>}
  </section>;
}
