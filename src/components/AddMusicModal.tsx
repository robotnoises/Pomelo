import { Download, FileAudio } from 'lucide-react';
import { useState } from 'react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';

type Props = { open: boolean; busy: boolean; onOpenChange: (open: boolean) => void; onUrl: (url: string) => void; onLocal: () => void };
export function AddMusicModal({ open, busy, onOpenChange, onUrl, onLocal }: Props) {
  const [url, setUrl] = useState('');
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>Add Music to JukeJamz</DialogTitle><DialogDescription>Download from a URL or import audio already on your Mac.</DialogDescription></DialogHeader><div className="space-y-4 p-5">
    <div><label className="mb-2 block text-xs font-medium text-slate-300">Paste YouTube, SoundCloud, or Bandcamp URL</label><div className="flex gap-2"><Input autoFocus value={url} onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && !busy && onUrl(url)} placeholder="https://www.youtube.com/watch?v=..."/><Button variant="primary" disabled={busy} onClick={() => onUrl(url)}><Download/>{busy ? 'Preparing...' : 'Fetch MP3'}</Button></div><p className="mt-2 text-[10px] leading-relaxed text-slate-500">First use downloads and verifies JukeJamz’s private yt-dlp and FFmpeg runtime. No Homebrew setup is required.</p></div>
    <div className="border-t border-slate-800 pt-4"><div className="mb-2 text-xs font-medium text-slate-300">Or import local files</div><button disabled={busy} onClick={onLocal} className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-700 px-4 py-6 text-xs text-slate-400 transition-colors hover:border-blue-500 hover:text-blue-400 disabled:opacity-50"><FileAudio className="h-5 w-5"/><span className="font-medium">Choose MP3, M4A, FLAC, WAV, OGG, or AAC files</span><span className="text-[10px] text-slate-500">Tags are preserved and artwork is normalized</span></button></div>
    <p className="text-[10px] text-slate-600">Only download audio you have permission to use.</p>
  </div></DialogContent></Dialog>;
}
