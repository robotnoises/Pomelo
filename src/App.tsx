import { convertFileSrc } from '@tauri-apps/api/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AddMusicModal } from './components/AddMusicModal';
import { Sidebar } from './components/Sidebar';
import { Toolbar } from './components/Toolbar';
import { TrackInspector } from './components/TrackInspector';
import { TrackTable } from './components/TrackTable';
import { TransportBar } from './components/TransportBar';
import { DownloadsPane } from './components/DownloadsPane';
import { DownloadToast } from './components/DownloadToast';
import { chooseAlbumCover, deleteTrack, importLocalMusic, ingestUrl, listTracks, revealInFinder, saveTrack } from './api';
import type { DownloadJob, LibraryFilter, Track, TrackUpdate } from './types';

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
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');
  const [downloads, setDownloads] = useState<DownloadJob[]>([]);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => { listTracks().then((items) => { setTracks(items); const initial = items.find((track) => track.id === 1) ?? items[0]; setSelectedId(initial?.id ?? null); setPlayingId(initial?.id ?? null); }); }, []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 3000); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => { if (audioRef.current) audioRef.current.volume = volume; }, [volume]);

  const selected = tracks.find((track) => track.id === selectedId) ?? null;
  const current = tracks.find((track) => track.id === playingId) ?? null;
  const filtered = useMemo(() => tracks.filter((track) => {
    if (filter.type === 'recent' && Date.now() / 1000 - track.updatedAt >= 86400 * 7) return false;
    if (filter.type === 'unsorted' && track.artist.trim() && track.albumArtist.trim()) return false;
    if (filter.type === 'artist' && track.albumArtist !== filter.value) return false;
    if (filter.type === 'album' && (track.albumArtist !== filter.albumArtist || track.album !== filter.album)) return false;
    if (filter.type === 'tag' && !track.tags.includes(filter.value)) return false;
    const haystack = `${track.title} ${track.artist} ${track.album} ${track.albumArtist} ${track.tags.join(' ')}`.toLowerCase();
    return haystack.includes(search.toLowerCase());
  }).sort((a, b) => {
    const artistOrder = a.albumArtist.localeCompare(b.albumArtist, undefined, { sensitivity: 'base' });
    if (artistOrder) return artistOrder;
    const albumOrder = a.album.localeCompare(b.album, undefined, { sensitivity: 'base' });
    if (albumOrder) return albumOrder;
    const trackOrder = (a.trackNum ?? Number.MAX_SAFE_INTEGER) - (b.trackNum ?? Number.MAX_SAFE_INTEGER);
    return trackOrder || a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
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
  const handleChooseCover = async (trackId: number) => {
    setSaving(true);
    try {
      const items = await chooseAlbumCover(trackId);
      if (items) { setTracks(items); setToast('Cover updated'); }
    } catch (error) { setToast(error instanceof Error ? error.message : 'Could not update cover'); }
    finally { setSaving(false); }
  };
  const handleDelete = async (trackId: number) => {
    setDeleting(true);
    try {
      const deletedIndex = tracks.findIndex((track) => track.id === trackId);
      const items = await deleteTrack(trackId);
      setTracks(items);
      setSelectedId(items[Math.min(Math.max(deletedIndex, 0), items.length - 1)]?.id ?? null);
      if (playingId === trackId) { audioRef.current?.pause(); setPlaying(false); setPlayingId(null); setElapsed(0); }
      setToast('Track deleted');
    } catch (error) { setToast(error instanceof Error ? error.message : 'Could not delete track'); }
    finally { setDeleting(false); }
  };
  const handleUrl = async (url: string) => {
    if (!url.trim()) { setToast('Paste a URL first'); return; }
    const id = crypto.randomUUID();
    setModalOpen(false);
    setDownloads((jobs) => [...jobs, { id, source: url, status: 'preparing', startedAt: Date.now() }]);
    const stageTimer = window.setTimeout(() => setDownloads((jobs) => jobs.map((job) => job.id === id ? { ...job, status: 'downloading' } : job)), 1200);
    try {
      const items = await ingestUrl(url);
      setTracks(items);
      setToast('Download complete — added to Unsorted Tracks');
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Download failed');
    } finally {
      window.clearTimeout(stageTimer);
      setDownloads((jobs) => jobs.filter((job) => job.id !== id));
      setFilter((currentFilter) => currentFilter.type === 'downloads' ? { type: 'all' } : currentFilter);
    }
  };
  const handleLocal = async () => {
    setImporting(true);
    try { const items = await importLocalMusic(); if (items.length) setTracks(items); setModalOpen(false); setToast('Music imported'); }
    catch (error) { setToast(error instanceof Error ? error.message : 'Import failed'); }
    finally { setImporting(false); }
  };
  const handleRevealLibrary = async () => {
    try { await revealInFinder(); }
    catch (error) { setToast(error instanceof Error ? error.message : 'Could not open the music folder'); }
  };

  const audioSrc = current && '__TAURI_INTERNALS__' in window ? convertFileSrc(current.filePath) : undefined;
  const filterLabel = filter.type === 'all' ? 'All Tracks' : filter.type === 'recent' ? 'Recent Imports' : filter.type === 'unsorted' ? 'Unsorted Tracks' : filter.type === 'downloads' ? 'Downloads' : filter.type === 'album' ? `${filter.albumArtist} / ${filter.album}` : filter.value;
  return <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
    <Toolbar search={search} onSearch={setSearch} onAdd={() => setModalOpen(true)} onRevealLibrary={handleRevealLibrary} />
    <main className="flex min-h-0 flex-1 overflow-hidden"><Sidebar tracks={tracks} filter={filter} activeDownloads={downloads.length} onFilter={setFilter}/>{filter.type === 'downloads' ? <DownloadsPane jobs={downloads}/> : <TrackTable tracks={filtered} filterLabel={filterLabel} selectedId={selectedId} playingId={playingId} isPlaying={playing} onSelect={(track) => setSelectedId(track.id)} onPlay={playTrack}/>}<TrackInspector track={selected} saving={saving} deleting={deleting} onSave={handleSave} onChooseCover={handleChooseCover} onDelete={handleDelete} onReveal={revealInFinder}/></main>
    <TransportBar track={current} playing={playing} elapsed={elapsed} volume={volume} onToggle={togglePlay} onPrev={() => stepTrack(-1)} onNext={() => stepTrack(1)} onSeek={(value) => { setElapsed(value); if (audioRef.current) audioRef.current.currentTime = value; }} onVolume={setVolume}/>
    <audio ref={audioRef} src={audioSrc} onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => stepTrack(1)}/>
    <AddMusicModal open={modalOpen} importing={importing} onOpenChange={setModalOpen} onUrl={handleUrl} onLocal={handleLocal}/><DownloadToast jobs={downloads} onOpen={() => setFilter({ type: 'downloads' })}/>{toast && <div className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-xl border border-slate-700 bg-slate-950/95 px-4 py-2 text-xs font-medium text-slate-100 shadow-xl">{toast}</div>}
  </div>;
}
