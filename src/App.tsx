import { convertFileSrc } from '@tauri-apps/api/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AddMusicModal } from './components/AddMusicModal';
import { Sidebar } from './components/Sidebar';
import { Toolbar } from './components/Toolbar';
import { TrackInspector } from './components/TrackInspector';
import { TrackTable } from './components/TrackTable';
import { TransportBar } from './components/TransportBar';
import { importLocalMusic, ingestUrl, listTracks, revealInFinder, saveTrack } from './api';
import type { LibraryFilter, Track, TrackUpdate } from './types';

export default function App() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [filter, setFilter] = useState<LibraryFilter>({ type: 'all' });
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => { listTracks().then((items) => { setTracks(items); setSelectedId(items[0]?.id ?? null); }); }, []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 3000); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => { if (audioRef.current) audioRef.current.volume = volume; }, [volume]);

  const selected = tracks.find((track) => track.id === selectedId) ?? null;
  const current = tracks.find((track) => track.id === playingId) ?? null;
  const filtered = useMemo(() => tracks.filter((track) => {
    if (filter.type === 'review' && !track.needsReview) return false;
    if (filter.type === 'recent' && Date.now() / 1000 - track.updatedAt >= 86400 * 7) return false;
    if (filter.type === 'artist' && track.albumArtist !== filter.value) return false;
    if (filter.type === 'tag' && !track.tags.includes(filter.value)) return false;
    const haystack = `${track.title} ${track.artist} ${track.album} ${track.albumArtist} ${track.tags.join(' ')}`.toLowerCase();
    return haystack.includes(search.toLowerCase());
  }), [tracks, filter, search]);

  const playTrack = (track: Track) => {
    setPlayingId(track.id); setSelectedId(track.id); setElapsed(0); setPlaying(true);
    requestAnimationFrame(() => audioRef.current?.play().catch(() => undefined));
  };
  const togglePlay = () => {
    if (!current && selected) return playTrack(selected);
    if (!current) return;
    if (playing) audioRef.current?.pause(); else audioRef.current?.play().catch(() => undefined);
    setPlaying(!playing);
  };
  const stepTrack = (direction: number) => {
    if (!tracks.length) return;
    const index = Math.max(0, tracks.findIndex((track) => track.id === playingId));
    playTrack(tracks[(index + direction + tracks.length) % tracks.length]);
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.code === 'Space' && !['INPUT', 'TEXTAREA', 'BUTTON'].includes(target.tagName)) { event.preventDefault(); togglePlay(); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });

  const handleSave = async (update: TrackUpdate) => {
    setSaving(true);
    try { const saved = await saveTrack(update); setTracks((items) => items.map((item) => item.id === saved.id ? saved : item)); setToast('Metadata saved and file organized'); }
    catch (error) { setToast(error instanceof Error ? error.message : 'Could not save metadata'); }
    finally { setSaving(false); }
  };
  const handleUrl = async (url: string) => {
    setBusy(true);
    try { const items = await ingestUrl(url); setTracks(items); setModalOpen(false); setToast('Download complete — check Needs Review'); }
    catch (error) { setToast(error instanceof Error ? error.message : 'Download failed'); }
    finally { setBusy(false); }
  };
  const handleLocal = async () => {
    setBusy(true);
    try { const items = await importLocalMusic(); if (items.length) setTracks(items); setModalOpen(false); setToast('Music imported'); }
    catch (error) { setToast(error instanceof Error ? error.message : 'Import failed'); }
    finally { setBusy(false); }
  };

  const audioSrc = current && '__TAURI_INTERNALS__' in window ? convertFileSrc(current.filePath) : undefined;
  return <div className="app-shell">
    <div className="window-frame">
      <Toolbar search={search} onSearch={setSearch} onAdd={() => setModalOpen(true)} onReveal={() => revealInFinder(selected?.filePath)} />
      <main className="workspace"><Sidebar tracks={tracks} filter={filter} onFilter={setFilter}/><TrackTable tracks={filtered} selectedId={selectedId} playingId={playingId} isPlaying={playing} onSelect={(track) => setSelectedId(track.id)} onPlay={playTrack}/><TrackInspector track={selected} saving={saving} onSave={handleSave} onReveal={revealInFinder}/></main>
      <TransportBar track={current} playing={playing} elapsed={elapsed} volume={volume} onToggle={togglePlay} onPrev={() => stepTrack(-1)} onNext={() => stepTrack(1)} onSeek={(value) => { setElapsed(value); if (audioRef.current) audioRef.current.currentTime = value; }} onVolume={setVolume}/>
      <audio ref={audioRef} src={audioSrc} onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => stepTrack(1)}/>
    </div>
    {modalOpen && <AddMusicModal busy={busy} onClose={() => setModalOpen(false)} onUrl={handleUrl} onLocal={handleLocal}/>} {toast && <div className="toast">{toast}</div>}
  </div>;
}
