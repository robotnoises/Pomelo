import { Check, FolderOpen, Pencil, Save, Tag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Track, TrackUpdate } from '../types';
import { AlbumArtwork } from './AlbumArtwork';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Checkbox } from './ui/checkbox';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { ScrollArea } from './ui/scroll-area';

type Props = { track: Track | null; saving: boolean; onSave: (update: TrackUpdate) => void; onReveal: (path: string) => void };
const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function TrackInspector({ track, saving, onSave, onReveal }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Track | null>(track);
  useEffect(() => { setDraft(track); setEditing(false); }, [track]);
  if (!track || !draft) return <aside className="mac-inspector flex w-[340px] shrink-0 flex-col items-center justify-center border-l border-slate-800 p-6 text-center"><div className="empty-record mb-4"><div/></div><strong className="text-sm text-slate-200">Select a track</strong><p className="mt-1 max-w-48 text-xs text-slate-500">Metadata and artwork will appear here.</p></aside>;
  const update = (key: keyof Track, value: unknown) => setDraft({ ...draft, [key]: value });
  const preview = `~/Music/JukeJamz/${safe(draft.albumArtist)}/${safe(draft.album)}/${draft.trackNum ? `${String(draft.trackNum).padStart(2,'0')} - ` : ''}${safe(draft.title)}.${track.format.split(' ')[0].toLowerCase()}`;
  return <aside className="mac-inspector flex w-[340px] shrink-0 flex-col overflow-hidden border-l border-slate-800">
    <div className="flex h-12 shrink-0 items-center justify-between px-4"><span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Track Inspector</span><Badge variant={track.needsReview ? 'warning' : 'success'}>{track.needsReview ? 'Needs Review' : 'Organized'}</Badge></div>
    <ScrollArea className="min-h-0 flex-1"><div className="flex min-h-full flex-col px-4 pb-4">
      <div className="mb-4 flex flex-col items-center text-center"><AlbumArtwork album={track.album} className="mb-4 h-44 w-44"/><h2 className="text-sm font-bold text-white">{track.title}</h2><p className="mt-1 text-xs text-slate-400">{track.artist}</p></div>
      {!editing ? <>
        <Card className="divide-y divide-slate-700/70 overflow-hidden text-xs"><Meta label="Album" value={track.album}/><Meta label="Album Artist" value={track.albumArtist}/><div className="flex min-h-11 items-center justify-between gap-3 px-3.5"><span className="text-slate-500">Track & Audio</span><div className="flex items-center gap-2"><span className="font-mono text-[10px] text-slate-300">Track {track.trackNum ? String(track.trackNum).padStart(2,'0') : '—'}</span><span className="text-slate-600">•</span><span className="rounded bg-slate-700 px-1.5 py-1 font-mono text-[9px] text-slate-300">{track.format}</span></div></div><Meta label="Duration" value={time(track.durationSecs)} mono/></Card>
        <Card className="mt-3 p-3"><div className="mb-1 flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-slate-500"><span>Location on MacBook</span><span className="font-mono normal-case tracking-normal">500×500 Art</span></div><code className="block break-all font-mono text-[10px] leading-relaxed text-slate-300">{track.filePath}</code></Card>
        <div className="mt-auto grid gap-2 pt-4"><Button variant="primary" onClick={() => setEditing(true)}><Pencil/>Edit Info</Button><Button onClick={() => onReveal(track.filePath)}><FolderOpen className="text-blue-400"/>Reveal in Finder</Button></div>
      </> : <form className="flex flex-1 flex-col gap-3" onSubmit={(event) => { event.preventDefault(); onSave({ id: draft.id, title: draft.title, artist: draft.artist, albumArtist: draft.albumArtist, album: draft.album, trackNum: draft.trackNum, tags: draft.tags, needsReview: draft.needsReview }); }}>
        <Field label="Track Title" value={draft.title} onChange={(value) => update('title', value)}/><Field label="Artist" value={draft.artist} onChange={(value) => update('artist', value)}/><div className="grid grid-cols-[1fr_72px] gap-2"><Field label="Album Artist" value={draft.albumArtist} onChange={(value) => update('albumArtist', value)}/><Field label="Track #" type="number" value={draft.trackNum?.toString() ?? ''} onChange={(value) => update('trackNum', value ? Number(value) : null)}/></div><Field label="Album" value={draft.album} onChange={(value) => update('album', value)}/><Field label="Tags" value={draft.tags.join(', ')} onChange={(value) => update('tags', value.split(',').map((tag) => tag.trim()).filter(Boolean))}/>
        <label className="flex items-center gap-2 text-xs text-slate-300"><Checkbox checked={draft.needsReview} onCheckedChange={(checked) => update('needsReview', checked === true)}/><span>Keep flagged as <span className="text-amber-400">Needs Review</span></span></label>
        <Card className="p-3"><div className="mb-1 text-[9px] font-semibold uppercase tracking-wider text-slate-500">New Folder Path</div><code className="block break-all font-mono text-[10px] leading-relaxed text-slate-300">{preview}</code></Card>
        <div className="mt-auto grid grid-cols-2 gap-2 pt-2"><Button type="button" onClick={() => { setDraft(track); setEditing(false); }}><X/>Cancel</Button><Button variant="primary" disabled={saving}><Save/>{saving ? 'Saving...' : 'Save & Move'}</Button></div>
      </form>}
    </div></ScrollArea>
  </aside>;
}
function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) { return <div className="flex min-h-11 items-center justify-between gap-3 px-3.5"><span className="text-slate-500">{label}</span><span className={mono ? 'font-mono text-[10px] text-slate-300' : 'truncate font-medium text-slate-100'}>{value}</span></div>; }
function Field({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; type?: string }) { return <div className="space-y-1"><Label>{label}</Label><Input type={type} min={type === 'number' ? 1 : undefined} value={value} onChange={(event) => onChange(event.target.value)}/></div>; }
function safe(value: string) { return value.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Unknown'; }
