import { Download, FolderOpen, ListMusic, LoaderCircle } from "lucide-react"
import { useEffect, useState } from "react"
import type { UrlIngestRequest, UrlInspection } from "../types"
import { Button } from "./ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "./ui/dialog"
import { Input } from "./ui/input"

type Props = {
    open: boolean
    importing: boolean
    onOpenChange: (open: boolean) => void
    onInspectUrl: (url: string) => Promise<UrlInspection>
    onUrl: (request: UrlIngestRequest) => void
    onLocal: () => void
}

export function AddMusicModal({
    open,
    importing,
    onOpenChange,
    onInspectUrl,
    onUrl,
    onLocal,
}: Props) {
    const [url, setUrl] = useState("")
    const [inspection, setInspection] = useState<UrlInspection | null>(null)
    const [inspecting, setInspecting] = useState(false)
    const [inspectionError, setInspectionError] = useState<string | null>(null)

    useEffect(() => {
        if (open) return

        setUrl("")
        setInspection(null)
        setInspectionError(null)
        setInspecting(false)
    }, [open])

    const startDownload = (playlist: boolean) => {
        const request: UrlIngestRequest = {
            url: url.trim(),
            playlist,
            title: inspection?.title,
            entryCount: playlist ? inspection?.entryCount : undefined,
        }

        setUrl("")
        setInspection(null)
        setInspectionError(null)
        onUrl(request)
    }

    const submitUrl = async () => {
        const source = url.trim()

        if (!source || inspecting) return

        setInspecting(true)
        setInspection(null)
        setInspectionError(null)

        try {
            const result = await onInspectUrl(source)

            if (result.kind === "playlist") {
                setInspection(result)
            } else {
                setUrl("")
                onUrl({ url: source, playlist: false, title: result.title })
            }
        } catch (error) {
            setInspectionError(
                error instanceof Error ? error.message : String(error),
            )
        } finally {
            setInspecting(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl rounded-2xl">
                <DialogHeader className="px-7 py-5">
                    <DialogTitle className="text-lg font-medium">
                        Add music
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        Download audio from a supported link or choose files
                        from your Mac
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-6 p-7">
                    <div className="space-y-3">
                        <label className="block text-[13px] font-medium text-slate-400">
                            Download from a link
                        </label>
                        <div className="flex gap-3">
                            <Input
                                autoFocus
                                value={url}
                                onChange={(event) => {
                                    setUrl(event.target.value)
                                    setInspection(null)
                                    setInspectionError(null)
                                }}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") void submitUrl()
                                }}
                                placeholder="YouTube, SoundCloud, or Bandcamp URL"
                                className="h-12 text-sm"
                            />
                            <Button
                                variant="primary"
                                className="h-12 px-5"
                                disabled={!url.trim() || inspecting}
                                onClick={() => void submitUrl()}
                            >
                                {inspecting ? (
                                    <LoaderCircle className="animate-spin" />
                                ) : (
                                    <Download />
                                )}
                                {inspecting ? "Checking…" : "Download"}
                            </Button>
                        </div>

                        {inspection && (
                            <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4">
                                <div className="flex items-start gap-3">
                                    <ListMusic className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
                                    <div className="min-w-0 flex-1">
                                        <strong className="block truncate text-sm font-medium text-slate-100">
                                            {inspection.title ||
                                                "Playlist detected"}
                                        </strong>
                                        <span className="mt-1 block text-xs text-slate-400">
                                            {inspection.entryCount
                                                ? `${inspection.entryCount} tracks found`
                                                : "Multiple tracks found"}
                                        </span>
                                    </div>
                                </div>
                                <div className="mt-4 flex justify-end gap-2">
                                    {inspection.canDownloadSingle && (
                                        <Button
                                            type="button"
                                            onClick={() => startDownload(false)}
                                        >
                                            This track only
                                        </Button>
                                    )}
                                    <Button
                                        type="button"
                                        variant="primary"
                                        onClick={() => startDownload(true)}
                                    >
                                        <ListMusic />
                                        Download playlist
                                    </Button>
                                </div>
                            </div>
                        )}

                        {inspectionError && (
                            <p
                                role="alert"
                                className="text-[13px] leading-5 text-red-300"
                            >
                                {inspectionError}
                            </p>
                        )}
                    </div>

                    <div className="flex items-center gap-4 text-xs text-slate-600">
                        <span className="h-px flex-1 bg-slate-800" />
                        <span>or</span>
                        <span className="h-px flex-1 bg-slate-800" />
                    </div>

                    <div className="space-y-3">
                        <Button
                            className="h-12 w-full text-sm"
                            disabled={importing}
                            onClick={onLocal}
                        >
                            <FolderOpen className="text-slate-500" />
                            {importing
                                ? "Choosing files…"
                                : "Choose audio files"}
                        </Button>
                        <p className="text-center text-[13px] text-slate-500">
                            MP3, M4A, FLAC, WAV, OGG, and AAC
                        </p>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
