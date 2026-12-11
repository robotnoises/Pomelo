import { Play, Tags } from 'lucide-react';
import type { Track } from '../types';

type Props = { tracks: Track[]; selectedId: number | null; playingId: number | null; isPlaying: boolean; onSelect: (track: Track) => void; onPlay: (track: Track) => void };

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function TrackTable({ tracks, selectedId, playingId, isPlaying, onSelect, onPlay }: Props) {
  return (
    <section className="track-pane">
      <div className="pane-heading"><div><strong>Tracks</strong><span>{tracks.length} songs</span></div><span className="hint">Double-click to play</span></div>
      <div className="table-scroll">
        <table>
          <thead><tr><th className="number">#</th><th>Title</th><th>Artist</th><th>Album</th><th>Tags</th><th>Format</th><th className="duration">Time</th></tr></thead>
          <tbody>
            {tracks.map((track) => (
              <tr key={track.id} className={selectedId === track.id ? 'selected-row' : ''} onClick={() => onSelect(track)} onDoubleClick={() => onPlay(track)}>
                <td className="number">{playingId === track.id ? (isPlaying ? <span className="equalizer"><i/><i/><i/></span> : <Play size={12} fill="currentColor" />) : track.trackNum ?? '—'}</td>
                <td><div className="title-cell"><strong>{track.title}</strong>{track.needsReview && <em>Review</em>}</div></td>
                <td>{track.artist}</td><td>{track.album}</td>
                <td><span className="tag-summary"><Tags size={12}/>{track.tags.slice(0, 2).join(', ') || '—'}</span></td>
                <td><span className="format">{track.format}</span></td><td className="duration">{time(track.durationSecs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!tracks.length && <div className="empty-state"><DiscEmpty /><strong>No tracks found</strong><span>Try another filter or add music to your library.</span></div>}
      </div>
    </section>
  );
}

function DiscEmpty() { return <div className="empty-disc"><div /></div>; }
