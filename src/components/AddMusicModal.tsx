import { Download, FolderOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';

type Props = { open: boolean; importing: boolean; onOpenChange: (open: boolean) => void; onUrl: (url: string) => void; onLocal: () => void };

export function AddMusicModal({ open, importing, onOpenChange, onUrl, onLocal }: Props) {
  const [url, setUrl] = useState('');
  useEffect(() => { if (!open) setUrl(''); }, [open]);
  const submitUrl = () => {
    const source = url.trim();
    if (!source) return;
    setUrl('');
    onUrl(source);
  };
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle className="text-base font-medium">Add music</DialogTitle>
        <DialogDescription className="sr-only">Download audio from a supported link or choose files from your Mac</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 p-5">
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">Download from a link</label>
          <div className="flex gap-2">
            <Input autoFocus value={url} onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && submitUrl()} placeholder="YouTube, SoundCloud, or Bandcamp URL"/>
            <Button variant="primary" disabled={!url.trim()} onClick={submitUrl}><Download/>Download</Button>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-600"><span className="h-px flex-1 bg-slate-800"/><span>or</span><span className="h-px flex-1 bg-slate-800"/></div>

        <div className="space-y-2">
          <Button className="w-full" disabled={importing} onClick={onLocal}><FolderOpen className="text-slate-500"/>{importing ? 'Choosing files…' : 'Choose audio files'}</Button>
          <p className="text-center text-xs text-slate-500">MP3, M4A, FLAC, WAV, OGG, and AAC</p>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
