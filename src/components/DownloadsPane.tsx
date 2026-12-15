import {
    AlertCircle,
    CheckCircle2,
    Clock3,
    Download,
    FileText,
    LoaderCircle,
    RotateCcw,
    X,
} from "lucide-react"
import { useEffect, useState } from "react"
import type { DownloadJob } from "../types"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "./ui/table"

const statusLabel = (job: DownloadJob) => {
    if (job.status === "preparing")
        return job.playlist ? "Preparing playlist" : "Preparing tools"

    if (job.status === "downloading")
        return job.playlist ? "Downloading playlist" : "Downloading audio"

    if (job.status === "completed")
        return job.playlist
            ? `Added ${job.importedCount ?? 0} ${job.importedCount === 1 ? "track" : "tracks"}`
            : "Added to Recent Imports"

    return "Download failed"
}

const elapsed = (job: DownloadJob, now: number) => {
    const end = job.finishedAt ?? now
    const seconds = Math.max(0, Math.floor((end - job.startedAt) / 1000))
    const minutes = Math.floor(seconds / 60)
    return `${minutes}:${String(seconds % 60).padStart(2, "0")}`
}

const sourceHost = (source: string) => {
    try {
        return new URL(source).hostname.replace(/^www\./, "")
    } catch {
        return "Link"
    }
}

type Props = {
    jobs: DownloadJob[]
    onRetry?: (job: DownloadJob) => void
    onDismiss?: (id: string) => void
    onRevealLog?: () => void
}

export function DownloadsPane({
    jobs,
    onRetry,
    onDismiss,
    onRevealLog,
}: Props) {
    const [now, setNow] = useState(Date.now())
    const activeCount = jobs.filter(
        (job) => job.status === "preparing" || job.status === "downloading",
    ).length

    useEffect(() => {
        if (!activeCount) return

        const timer = window.setInterval(() => setNow(Date.now()), 1000)

        return () => window.clearInterval(timer)
    }, [activeCount])

    return (
        <section className="mac-content relative flex min-w-[420px] flex-1 flex-col overflow-hidden">
            <div className="flex h-12 shrink-0 items-center border-b border-slate-800 px-4">
                <div className="flex items-baseline gap-2">
                    <strong className="text-[13px] font-medium text-slate-100">
                        Downloads
                    </strong>
                    <span className="font-mono text-xs text-slate-500">
                        {activeCount
                            ? `${activeCount} active`
                            : `${jobs.length} recent`}
                    </span>
                </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
                <Table className="min-w-[840px] table-fixed">
                    <colgroup>
                        <col className="w-[22%]" />
                        <col className="w-[42%]" />
                        <col className="w-[14%]" />
                        <col className="w-[10%]" />
                        <col className="w-[12%]" />
                    </colgroup>
                    <TableHeader className="sticky top-0 z-10 bg-slate-800/95 backdrop-blur">
                        <TableRow className="border-slate-800 hover:bg-transparent">
                            <TableHead>Status</TableHead>
                            <TableHead>Source</TableHead>
                            <TableHead>Started</TableHead>
                            <TableHead className="text-right">
                                Elapsed
                            </TableHead>
                            <TableHead className="text-right">
                                Actions
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {jobs.map((job) => (
                            <TableRow
                                key={job.id}
                                className="text-slate-400 hover:bg-slate-800/45"
                            >
                                <TableCell>
                                    <div className="flex items-center gap-2.5">
                                        {job.status === "preparing" ||
                                        job.status === "downloading" ? (
                                            <LoaderCircle
                                                className="h-4 w-4 shrink-0 animate-spin text-blue-400"
                                                strokeWidth={1.75}
                                            />
                                        ) : job.status === "completed" ? (
                                            <CheckCircle2
                                                className="h-4 w-4 shrink-0 text-emerald-400"
                                                strokeWidth={1.75}
                                            />
                                        ) : (
                                            <AlertCircle
                                                className="h-4 w-4 shrink-0 text-red-400"
                                                strokeWidth={1.75}
                                            />
                                        )}
                                        <span className="truncate font-medium text-slate-200">
                                            {statusLabel(job)}
                                        </span>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div className="min-w-0">
                                        {job.title ? (
                                            <>
                                                <span className="block truncate font-medium text-slate-100">
                                                    {job.title}
                                                </span>
                                                <span className="mt-0.5 block truncate text-xs text-slate-500">
                                                    {job.playlist
                                                        ? [
                                                              job.entryCount
                                                                  ? `${job.entryCount} tracks`
                                                                  : undefined,
                                                              sourceHost(
                                                                  job.source,
                                                              ),
                                                          ]
                                                              .filter(Boolean)
                                                              .join(" · ")
                                                        : [
                                                              job.artist,
                                                              job.album,
                                                          ]
                                                              .filter(Boolean)
                                                              .join(" · ") ||
                                                          sourceHost(
                                                              job.source,
                                                          )}
                                                </span>
                                            </>
                                        ) : (
                                            <div className="flex items-center gap-2 text-slate-200">
                                                <Download className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                                                <span className="truncate">
                                                    {sourceHost(job.source)}
                                                </span>
                                            </div>
                                        )}
                                        <span
                                            className="mt-0.5 block truncate font-mono text-[11px] text-slate-600"
                                            title={job.source}
                                        >
                                            {job.source}
                                        </span>
                                        {job.error && (
                                            <span
                                                className="mt-1 block max-h-10 overflow-hidden whitespace-pre-wrap break-words text-xs leading-5 text-red-300"
                                                title={job.error}
                                            >
                                                {job.error}
                                            </span>
                                        )}
                                    </div>
                                </TableCell>
                                <TableCell className="font-mono text-xs text-slate-500">
                                    {new Date(job.startedAt).toLocaleTimeString(
                                        [],
                                        { hour: "2-digit", minute: "2-digit" },
                                    )}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs tabular-nums text-slate-500">
                                    {elapsed(job, now)}
                                </TableCell>
                                <TableCell>
                                    <div className="flex justify-end gap-1">
                                        {job.status === "failed" &&
                                            onRevealLog && (
                                                <button
                                                    type="button"
                                                    onClick={onRevealLog}
                                                    className="flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                                                >
                                                    <FileText className="h-3.5 w-3.5" />
                                                    Open log
                                                </button>
                                            )}
                                        {job.status === "failed" && onRetry && (
                                            <button
                                                type="button"
                                                onClick={() => onRetry(job)}
                                                className="flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                                            >
                                                <RotateCcw className="h-3.5 w-3.5" />
                                                Retry
                                            </button>
                                        )}
                                        {(job.status === "failed" ||
                                            job.status === "completed") &&
                                            onDismiss && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onDismiss(job.id)
                                                    }
                                                    aria-label={`Dismiss ${job.title || sourceHost(job.source)}`}
                                                    className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
            {!jobs.length && (
                <div className="absolute inset-x-0 bottom-0 top-[88px] flex flex-col items-center justify-center text-center">
                    <Clock3
                        className="mb-4 h-10 w-10 text-slate-700"
                        strokeWidth={1.25}
                    />
                    <strong className="text-sm font-medium text-slate-200">
                        No active downloads
                    </strong>
                    <span className="mt-1 text-xs text-slate-500">
                        Completed tracks appear in Recent Imports
                    </span>
                </div>
            )}
        </section>
    )
}
