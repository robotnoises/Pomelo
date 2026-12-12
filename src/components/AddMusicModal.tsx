import { Download, FolderOpen } from "lucide-react"
import { useEffect, useState } from "react"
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
    onUrl: (url: string) => void
    onLocal: () => void
}

export function AddMusicModal({
    open,
    importing,
    onOpenChange,
    onUrl,
    onLocal,
}: Props) {
    const [url, setUrl] = useState("")

    useEffect(() => {
        if (!open) setUrl("")
    }, [open])

    const submitUrl = () => {
        const source = url.trim()

        if (!source) return

        setUrl("")
        onUrl(source)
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
                                onChange={(event) => setUrl(event.target.value)}
                                onKeyDown={(event) =>
                                    event.key === "Enter" && submitUrl()
                                }
                                placeholder="YouTube, SoundCloud, or Bandcamp URL"
                                className="h-12 text-sm"
                            />
                            <Button
                                variant="primary"
                                className="h-12 px-5"
                                disabled={!url.trim()}
                                onClick={submitUrl}
                            >
                                <Download />
                                Download
                            </Button>
                        </div>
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
