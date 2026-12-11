import { Check, FolderOpen, Pencil, RotateCcw, Save, Tag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Track, TrackUpdate } from '../types';

type Props = { track: Track | null; saving: boolean; onSave: (update: TrackUpdate) => void; onReveal: (path: string) => void };

export function TrackInspector({ track, saving, onSave, onReveal }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Track | null>(track);
  useEffect(() => { setDraft(track); setEditing(false); }, [track]);

  if (!track || !draft) return <aside className="inspector empty-inspector"><div className="record-placeholder"><div/></div><strong>Select a track</strong><p>Metadata, artwork, and file details will appear here.</p></aside>;

  const update = (key: keyof Track, value: unknown) => setDraft({ ...draft, [key]: value });
  const pathPreview = `~/Music/JukeJamz/${safe(draft.albumArtist)}/${safe(draft.album)}/${draft.trackNum ? `${String(draft.trackNum).padStart(2, '0')} - ` : ''}${safe(draft.title)}.${track.format.toLowerCase()}`;

  return <aside className="inspector">
    <div className="inspector-top"><span className="eyebrow">Track Inspector</span><span className={`review-state ${track.needsReview ? 'needs-review' : ''}`}>{track.needsReview ? 'Needs review' : <><Check size={11}/> Organized</>}</span></div>
    <div className="cover-art"><div className="cover-initial">{track.album.slice(0, 1)}</div><span>{track.album}</span></div>

    {!editing ? <>
      <div className="track-identity"><h2>{track.title}</h2><p>{track.artist}</p></div>
      <dl className="metadata-list">
        <Meta label="Album" value={track.album}/><Meta label="Album Artist" value={track.albumArtist}/><Meta label="Track" value={track.trackNum ? String(track.trackNum).padStart(2, '0') : '—'}/><Meta label="Format" value={track.format}/>
      </dl>
      <div className="tag-block"><span><Tag size={13}/> Tags</span><div>{track.tags.length ? track.tags.map((tag) => <b key={tag}>{tag}</b>) : <i>No tags</i>}</div></div>
      <div className="path-card"><span>File location</span><code>{track.filePath}</code></div>
      <div className="inspector-actions"><button className="button primary wide" onClick={() => setEditing(true)}><Pencil size={15}/> Edit Info</button><button className="button wide" onClick={() => onReveal(track.filePath)}><FolderOpen size={15}/> Reveal in Finder</button></div>
    </> : <form className="edit-form" onSubmit={(event) => { event.preventDefault(); onSave({ id: draft.id, title: draft.title, artist: draft.artist, albumArtist: draft.albumArtist, album: draft.album, trackNum: draft.trackNum, tags: draft.tags, needsReview: draft.needsReview }); }}>
      <Field label="Title" value={draft.title} onChange={(value) => update('title', value)}/>
      <Field label="Artist" value={draft.artist} onChange={(value) => update('artist', value)}/>
      <div className="field-row"><Field label="Album artist" value={draft.albumArtist} onChange={(value) => update('albumArtist', value)}/><Field label="Track #" type="number" value={draft.trackNum?.toString() || ''} onChange={(value) => update('trackNum', value ? Number(value) : null)}/></div>
      <Field label="Album" value={draft.album} onChange={(value) => update('album', value)}/>
      <Field label="Tags" value={draft.tags.join(', ')} hint="Comma separated" onChange={(value) => update('tags', value.split(',').map((tag) => tag.trim()).filter(Boolean))}/>
      <label className="checkbox-row"><input type="checkbox" checked={draft.needsReview} onChange={(event) => update('needsReview', event.target.checked)}/><span>Keep flagged for review</span></label>
      <div className="path-card preview"><span>New file location</span><code>{pathPreview}</code></div>
      <div className="form-actions"><button type="button" className="button" onClick={() => { setDraft(track); setEditing(false); }}><X size={15}/> Cancel</button><button className="button primary" disabled={saving}><Save size={15}/>{saving ? 'Saving…' : 'Save & Move'}</button></div>
    </form>}
  </aside>;
}

function Meta({ label, value }: { label: string; value: string }) { return <div><dt>{label}</dt><dd>{value}</dd></div>; }
function Field({ label, value, onChange, hint, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; hint?: string; type?: string }) { return <label className="field"><span>{label}{hint && <small>{hint}</small>}</span><input type={type} value={value} min={type === 'number' ? 1 : undefined} onChange={(event) => onChange(event.target.value)}/></label>; }
function safe(value: string) { return value.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Unknown'; }
