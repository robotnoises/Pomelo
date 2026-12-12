import { ChevronRight, LoaderCircle } from "lucide-react"
import { useEffect, useState } from "react"
import type { DownloadJob } from "../types"

const sourceHost = (source: string) => {
    try {
        return new URL(source).hostname.replace(/^www\./, "")
    } catch {
        return "link"
    }
}

export function DownloadToast({
    jobs,
    onOpen,
}: {
    jobs: DownloadJob[]
    onOpen: () => void
}) {
    const activeJobs = jobs.filter(
        (job) => job.status === "preparing" || job.status === "downloading",
    )
    const activeKey = activeJobs.map((job) => job.id).join(":")
    const [visible, setVisible] = useState(Boolean(activeKey))

    useEffect(() => {
        if (!activeKey) {
            setVisible(false)
            return
        }

        setVisible(true)

        const timer = window.setTimeout(() => setVisible(false), 5000)

        return () => window.clearTimeout(timer)
    }, [activeKey])

    if (!activeJobs.length || !visible) return null

    const current = activeJobs[activeJobs.length - 1]
    const detail =
        activeJobs.length === 1
            ? current.playlist
                ? `${current.status === "preparing" ? "Preparing" : "Downloading"} ${current.entryCount ? `${current.entryCount} tracks` : "playlist"} from ${sourceHost(current.source)}`
                : `${current.status === "preparing" ? "Preparing" : "Downloading"} from ${sourceHost(current.source)}`
            : `${activeJobs.length} downloads in progress`

    return (
        <button
            type="button"
            onClick={onOpen}
            className="group flex w-[360px] items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-950/95 p-3 text-left shadow-xl backdrop-blur transition-colors hover:border-slate-600 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
        >
            <LoaderCircle
                className="h-4 w-4 shrink-0 animate-spin text-blue-400"
                strokeWidth={1.75}
            />
            <span className="min-w-0 flex-1">
                <strong className="block text-[13px] font-medium text-slate-100">
                    {current.playlist
                        ? "Processing playlist"
                        : "Processing music"}
                </strong>
                <span className="mt-0.5 block truncate text-xs text-slate-400">
                    {detail}
                </span>
            </span>
            <span className="flex items-center gap-1 text-xs text-slate-500 transition-colors group-hover:text-slate-300">
                View
                <ChevronRight className="h-3.5 w-3.5" />
            </span>
        </button>
    )
}
