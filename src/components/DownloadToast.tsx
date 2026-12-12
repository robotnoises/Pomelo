import { Download } from 'lucide-react';
import type { DownloadJob } from '../types';

export function DownloadToast({ jobs, onOpen }: { jobs: DownloadJob[]; onOpen: () => void }) {
  if (!jobs.length) return null;
  return <button onClick={onOpen} className="fixed bottom-24 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-700 bg-slate-950/95 px-4 py-3 text-left shadow-2xl backdrop-blur transition-colors hover:bg-slate-900"><span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-blue-400"><Download className="h-4 w-4"/><span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-slate-950 bg-blue-400"/></span><span><strong className="block text-[13px] font-medium text-slate-100">Downloading {jobs.length === 1 ? 'track' : `${jobs.length} tracks`}</strong><span className="mt-0.5 block text-xs text-slate-400">JukeJamz will notify you when it’s ready</span></span></button>;
}
