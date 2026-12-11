import { Download, FileAudio, Link, X } from 'lucide-react';
import { useState } from 'react';

type Props = { busy: boolean; onClose: () => void; onUrl: (url: string) => void; onLocal: () => void };

export function AddMusicModal({ busy, onClose, onUrl, onLocal }: Props) {
  const [url, setUrl] = useState('');
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <div className="modal">
      <div className="modal-header"><div><span className="eyebrow">Add to library</span><h2>Bring in some music</h2></div><button className="icon-button" onClick={onClose}><X size={18}/></button></div>
      <div className="source-card featured"><div className="source-icon"><Link size={20}/></div><div><h3>Rip from a link</h3><p>Paste a YouTube URL. JukeJamz will fetch the audio as an MP3 and flag messy metadata for review.</p></div><div className="url-row"><input autoFocus value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://youtube.com/watch?v=…" onKeyDown={(event) => event.key === 'Enter' && !busy && onUrl(url)} /><button className="button primary" disabled={busy} onClick={() => onUrl(url)}><Download size={15}/>{busy ? 'Preparing…' : 'Fetch MP3'}</button></div><p className="runtime-note">On first use, JukeJamz securely downloads and verifies its private yt-dlp and FFmpeg runtime (about 50 MB). No Homebrew setup is required.</p></div>
      <button className="source-card local-source" disabled={busy} onClick={onLocal}><div className="source-icon"><FileAudio size={20}/></div><div><h3>Import downloaded music</h3><p>Select MP3, M4A, FLAC, WAV, OGG, or AAC files from your Mac.</p></div><span>Choose files</span></button>
      <p className="legal-note">Only download audio you have permission to use.</p>
    </div>
  </div>;
}
