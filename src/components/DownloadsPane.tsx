import { Download, Link } from 'lucide-react';
import type { DownloadJob } from '../types';
import { Card } from './ui/card';

export function DownloadsPane({ jobs }: { jobs: DownloadJob[] }) {
  return <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-900">
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-slate-800 px-4"><strong className="text-[13px] font-medium text-slate-100">Downloads</strong><span className="font-mono text-xs text-slate-500">{jobs.length} {jobs.length === 1 ? 'track' : 'tracks'}</span></div>
    <div className="flex-1 overflow-auto p-4"><div className="mx-auto max-w-2xl space-y-3">{jobs.map((job) => <Card key={job.id} className="flex items-center gap-4 p-4"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-950 text-blue-400"><Download className="h-5 w-5"/></div><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-3"><strong className="text-[13px] font-medium text-slate-100">Downloading audio</strong><span className="text-xs text-slate-500">{job.status === 'preparing' ? 'Preparing tools' : 'In progress'}</span></div><div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><Link className="h-3 w-3 shrink-0"/><span className="truncate">{job.source}</span></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-950"><div className="download-progress h-full w-1/3 rounded-full bg-blue-500"/></div></div></Card>)}</div></div>
  </section>;
}
