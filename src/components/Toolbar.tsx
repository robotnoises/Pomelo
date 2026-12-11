import { FolderOpen, Plus, Search } from 'lucide-react';

type Props = {
  search: string;
  onSearch: (value: string) => void;
  onAdd: () => void;
  onReveal: () => void;
};

export function Toolbar({ search, onSearch, onAdd, onReveal }: Props) {
  return (
    <header className="toolbar" data-tauri-drag-region>
      <div className="brand" data-tauri-drag-region>
        <div className="brand-mark">JJ</div>
        <div>
          <strong>JukeJamz</strong>
          <span className="library-path">~/Music/JukeJamz</span>
        </div>
      </div>
      <div className="toolbar-actions">
        <label className="search-box">
          <Search size={15} />
          <input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search your library" />
        </label>
        <button className="button primary" onClick={onAdd}><Plus size={16} /> Add Music</button>
        <button className="button" onClick={onReveal}><FolderOpen size={16} /> Reveal</button>
      </div>
    </header>
  );
}
