import { Clock3, Disc3, ListMusic, Tag, TriangleAlert } from 'lucide-react';
import type { LibraryFilter, Track } from '../types';

type Props = { tracks: Track[]; filter: LibraryFilter; onFilter: (filter: LibraryFilter) => void };

const active = (filter: LibraryFilter, type: LibraryFilter['type'], value?: string) =>
  filter.type === type && (!value || ('value' in filter && filter.value === value));

export function Sidebar({ tracks, filter, onFilter }: Props) {
  const artists = [...new Set(tracks.map((track) => track.albumArtist))].sort();
  const tags = [...new Set(tracks.flatMap((track) => track.tags))].sort();
  const reviewCount = tracks.filter((track) => track.needsReview).length;
  const recentCount = tracks.filter((track) => Date.now() / 1000 - track.updatedAt < 86400 * 7).length;

  return (
    <aside className="sidebar">
      <SidebarHeading>Library</SidebarHeading>
      <nav>
        <SideButton selected={active(filter, 'all')} onClick={() => onFilter({ type: 'all' })} icon={<ListMusic size={15} />} label="All Tracks" count={tracks.length} />
        <SideButton selected={active(filter, 'review')} onClick={() => onFilter({ type: 'review' })} icon={<TriangleAlert size={15} />} label="Needs Review" count={reviewCount} warm />
        <SideButton selected={active(filter, 'recent')} onClick={() => onFilter({ type: 'recent' })} icon={<Clock3 size={15} />} label="Recent Imports" count={recentCount} />
      </nav>

      <SidebarHeading>Album Artists</SidebarHeading>
      <nav className="scroll-nav">
        {artists.map((artist) => <SideButton key={artist} selected={active(filter, 'artist', artist)} onClick={() => onFilter({ type: 'artist', value: artist })} icon={<Disc3 size={14} />} label={artist} />)}
      </nav>

      <SidebarHeading>Tags</SidebarHeading>
      <nav className="scroll-nav tags-nav">
        {tags.map((tag) => <SideButton key={tag} selected={active(filter, 'tag', tag)} onClick={() => onFilter({ type: 'tag', value: tag })} icon={<Tag size={13} />} label={tag} />)}
      </nav>

      <div className="device-card">
        <div><span className="status-dot" /> Shanling ready</div>
        <p>Artwork and folders are prepared for quick drag-and-drop to your M0 Pura.</p>
      </div>
    </aside>
  );
}

function SidebarHeading({ children }: { children: React.ReactNode }) { return <h3 className="sidebar-heading">{children}</h3>; }

function SideButton({ selected, onClick, icon, label, count, warm }: { selected: boolean; onClick: () => void; icon: React.ReactNode; label: string; count?: number; warm?: boolean }) {
  return <button className={`side-button ${selected ? 'selected' : ''} ${warm ? 'warm' : ''}`} onClick={onClick}><span>{icon}{label}</span>{count !== undefined && <b>{count}</b>}</button>;
}
