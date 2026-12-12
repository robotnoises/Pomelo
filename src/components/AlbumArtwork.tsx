import { Disc3 } from "lucide-react"
import { cn } from "../lib/utils"

type Props = { album: string; coverDataUrl?: string | null; className?: string }

export function AlbumArtwork({ album, coverDataUrl, className }: Props) {
    if (coverDataUrl) {
        return (
            <div
                className={cn(
                    "cover-bezel relative overflow-hidden rounded-xl border border-slate-700 bg-slate-800",
                    className,
                )}
            >
                <img
                    src={coverDataUrl}
                    alt={`${album || "Album"} cover`}
                    className="h-full w-full object-cover"
                />
            </div>
        )
    }

    return (
        <div
            role="img"
            aria-label={`${album || "Album"} has no cover`}
            className={cn(
                "cover-bezel relative flex items-center justify-center overflow-hidden rounded-xl border border-slate-700 bg-slate-800",
                className,
            )}
        >
            <Disc3 className="h-1/3 w-1/3 text-slate-600" strokeWidth={1.25} />
        </div>
    )
}
