import { Trash2 } from "lucide-react"
import type { Track } from "../types"
import { AlbumArtwork } from "./AlbumArtwork"
import { Button } from "./ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "./ui/dialog"

type Props = {
    track: Track
    coverDataUrl?: string | null
    open: boolean
    deleting: boolean
    onOpenChange: (open: boolean) => void
    onDelete: (trackId: number) => void
}

export function DeleteTrackDialog({
    track,
    coverDataUrl,
    open,
    deleting,
    onOpenChange,
    onDelete,
}: Props) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-[640px] rounded-2xl">
                <DialogHeader className="px-6 py-5">
                    <DialogTitle className="text-lg font-medium">
                        Permanently delete track?
                    </DialogTitle>
                    <DialogDescription className="mt-2 text-sm leading-5">
                        This removes the track from Pomelo and deletes its
                        managed audio file from disk
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 p-6">
                    <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
                        <AlbumArtwork
                            album={track.album}
                            coverDataUrl={coverDataUrl}
                            className="h-20 w-20 shrink-0"
                        />
                        <div className="min-w-0">
                            <div className="truncate text-base font-medium text-slate-100">
                                {track.title}
                            </div>
                            <div className="mt-1 truncate text-sm text-slate-400">
                                {track.artist || "Unknown artist"}
                            </div>
                            <div className="mt-2 truncate text-xs text-slate-500">
                                {track.albumArtist || "Unknown album artist"} ·{" "}
                                {track.album || "Unknown album"}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-xl border border-red-900/60 bg-red-950/15 p-4 text-sm text-red-200">
                        <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                        <div>
                            <div className="font-medium">
                                This action cannot be undone
                            </div>
                            <p className="mt-1 leading-5 text-red-300/70">
                                The audio file will no longer be available in
                                Finder or Pomelo
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex justify-end gap-3 border-t border-slate-800 px-6 py-5">
                    <Button
                        className="h-10 bg-transparent px-5 hover:bg-slate-800/60"
                        disabled={deleting}
                        onClick={() => onOpenChange(false)}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="destructive"
                        className="h-10 px-5"
                        disabled={deleting}
                        onClick={() => onDelete(track.id)}
                    >
                        <Trash2 />
                        {deleting ? "Deleting…" : "Delete track"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
