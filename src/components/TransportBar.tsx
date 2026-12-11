import { Pause, Play, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import type { Track } from '../types';

type Props = { track: Track | null; playing: boolean; elapsed: number; volume: number; onToggle: () => void; onPrev: () => void; onNext: () => void; onSeek: (value: number) => void; onVolume: (value: number) => void };
const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function TransportBar({ track, playing, elapsed, volume, onToggle, onPrev, onNext, onSeek, onVolume }: Props) {
  const duration = track?.durationSecs || 0;
  return <footer className="transport">
    <div className="now-playing"><div className="mini-art">{track ? track.album.slice(0, 1) : '♪'}</div><div><strong>{track?.title || 'Nothing playing'}</strong><span>{track ? `${track.artist} · ${track.album}` : 'Choose a track to begin'}</span></div></div>
    <div className="transport-center"><div className="player-buttons"><button onClick={onPrev}><SkipBack size={17} fill="currentColor"/></button><button className="play-button" onClick={onToggle} disabled={!track}>{playing ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}</button><button onClick={onNext}><SkipForward size={17} fill="currentColor"/></button></div><div className="timeline"><span>{time(elapsed)}</span><input type="range" min="0" max={duration || 1} value={Math.min(elapsed, duration)} onChange={(event) => onSeek(Number(event.target.value))}/><span>{time(duration)}</span></div></div>
    <div className="volume"><Volume2 size={16}/><input type="range" min="0" max="1" step="0.01" value={volume} onChange={(event) => onVolume(Number(event.target.value))}/></div>
  </footer>;
}
