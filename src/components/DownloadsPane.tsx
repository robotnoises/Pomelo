import { AlertCircle, CheckCircle2, Clock3, Download, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DownloadJob } from '../types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

const statusLabel = (status: DownloadJob['status']) => ({
  preparing: 'Preparing tools',
  downloading: 'Downloading audio',
  completed: 'Added to library',
  failed: 'Download failed',
})[status];

const elapsed = (job: DownloadJob, now: number) => {
  const end = job.finishedAt ?? now;
  const seconds = Math.max(0, Math.floor((end - job.startedAt) / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
};

const sourceHost = (source: string) => {
  try { return new URL(source).hostname.replace(/^www\./, ''); }
  catch { return 'Link'; }
};

export function DownloadsPane({ jobs }: { jobs: DownloadJob[] }) {
  const [now, setNow] = useState(Date.now());
  const activeCount = jobs.filter((job) => job.status === 'preparing' || job.status === 'downloading').length;
  useEffect(() => {
    if (!activeCount) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeCount]);

  return <section className="mac-content relative flex min-w-0 flex-1 flex-col overflow-hidden">
    <div className="flex h-12 shrink-0 items-center border-b border-slate-800 px-4">
      <div className="flex items-baseline gap-2"><strong className="text-[13px] font-medium text-slate-100">Downloads</strong><span className="font-mono text-xs text-slate-500">{activeCount ? `${activeCount} active` : `${jobs.length} recent`}</span></div>
    </div>
    <div className="min-h-0 flex-1 overflow-auto">
      <Table className="min-w-[760px] table-fixed">
        <colgroup><col className="w-[23%]"/><col className="w-[49%]"/><col className="w-[16%]"/><col className="w-[12%]"/></colgroup>
        <TableHeader className="sticky top-0 z-10 bg-slate-800/95 backdrop-blur"><TableRow className="border-slate-800 hover:bg-transparent"><TableHead>Status</TableHead><TableHead>Source URL</TableHead><TableHead>Started</TableHead><TableHead className="text-right">Elapsed</TableHead></TableRow></TableHeader>
        <TableBody>{jobs.map((job) => <TableRow key={job.id} className="text-slate-400 hover:bg-slate-800/45">
          <TableCell><div className="flex items-center gap-2.5">{job.status === 'preparing' || job.status === 'downloading' ? <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-blue-400" strokeWidth={1.75}/> : job.status === 'completed' ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" strokeWidth={1.75}/> : <AlertCircle className="h-4 w-4 shrink-0 text-red-400" strokeWidth={1.75}/>}<span className="truncate font-medium text-slate-200">{statusLabel(job.status)}</span></div></TableCell>
          <TableCell><div className="min-w-0"><div className="flex items-center gap-2 text-slate-200"><Download className="h-3.5 w-3.5 shrink-0 text-slate-500"/><span className="truncate">{sourceHost(job.source)}</span></div><span className="mt-0.5 block truncate font-mono text-[11px] text-slate-500" title={job.source}>{job.source}</span>{job.error && <span className="mt-1 block truncate text-xs text-red-300" title={job.error}>{job.error}</span>}</div></TableCell>
          <TableCell className="font-mono text-xs text-slate-500">{new Date(job.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</TableCell>
          <TableCell className="text-right font-mono text-xs tabular-nums text-slate-500">{elapsed(job, now)}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </div>
    {!jobs.length && <div className="absolute inset-x-0 bottom-0 top-[88px] flex flex-col items-center justify-center text-center"><Clock3 className="mb-4 h-10 w-10 text-slate-700" strokeWidth={1.25}/><strong className="text-sm font-medium text-slate-200">No recent downloads</strong><span className="mt-1 text-xs text-slate-500">Downloads from links will appear here</span></div>}
  </section>;
}
