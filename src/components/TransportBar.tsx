import {
    Music2,
    Pause,
    Play,
    SkipBack,
    SkipForward,
    Volume2,
} from "lucide-react"
import type { Track } from "../types"
import { AlbumArtwork } from "./AlbumArtwork"
import { Button } from "./ui/button"
import { Slider } from "./ui/slider"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "./ui/tooltip"

type Props = {
    track: Track | null
    playing: boolean
    elapsed: number
    volume: number
    onToggle: () => void
    onPrev: () => void
    onNext: () => void
    onSeek: (value: number) => void
    onVolume: (value: number) => void
}

const time = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`

export function TransportBar({
    track,
    playing,
    elapsed,
    volume,
    onToggle,
    onPrev,
    onNext,
    onSeek,
    onVolume,
}: Props) {
    const duration = track?.durationSecs ?? 0

    return (
        <TooltipProvider>
            <footer className="mac-transport grid h-[88px] shrink-0 grid-cols-[260px_minmax(280px,1fr)_180px] items-center gap-4 border-t border-slate-800 px-5">
                <div className="flex min-w-0 items-center gap-3">
                    {track ? (
                        <AlbumArtwork
                            album={track.album}
                            coverDataUrl={track.coverDataUrl}
                            className="h-[52px] w-[52px] shrink-0 rounded-lg"
                        />
                    ) : (
                        <div className="cover-bezel flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-500">
                            <Music2 className="h-4 w-4" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-100">
                            {track?.title ?? "Nothing playing"}
                        </div>
                        <div className="mt-1 truncate text-xs text-slate-400">
                            {track
                                ? [track.artist, track.album]
                                      .filter(Boolean)
                                      .join(" • ") || "Unsorted Tracks"
                                : "Choose a track to begin"}
                        </div>
                    </div>
                </div>
                <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-2">
                    <div className="flex items-center gap-3">
                        <TransportButton label="Previous" onClick={onPrev}>
                            <SkipBack className="fill-current" />
                        </TransportButton>
                        <Button
                            variant="ghost"
                            size="transport"
                            className="h-10 w-10 bg-slate-100 text-slate-950 hover:bg-white hover:text-slate-950"
                            onClick={onToggle}
                            disabled={!track}
                        >
                            {playing ? (
                                <Pause className="fill-current" />
                            ) : (
                                <Play className="ml-0.5 fill-current" />
                            )}
                        </Button>
                        <TransportButton label="Next" onClick={onNext}>
                            <SkipForward className="fill-current" />
                        </TransportButton>
                    </div>
                    <div className="grid w-full grid-cols-[38px_1fr_38px] items-center gap-2 font-mono text-[11px] text-slate-500">
                        <span className="text-right">{time(elapsed)}</span>
                        <Slider
                            min={0}
                            max={duration || 1}
                            step={1}
                            value={[Math.min(elapsed, duration)]}
                            onValueChange={([value]) => onSeek(value)}
                        />
                        <span>{time(duration)}</span>
                    </div>
                </div>
                <div className="flex items-center justify-end gap-2 text-slate-400">
                    <Volume2 className="h-4 w-4" />
                    <Slider
                        className="w-28"
                        min={0}
                        max={1}
                        step={0.01}
                        value={[volume]}
                        onValueChange={([value]) => onVolume(value)}
                    />
                </div>
            </footer>
        </TooltipProvider>
    )
}

function TransportButton({
    label,
    onClick,
    children,
}: {
    label: string
    onClick: () => void
    children: React.ReactNode
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onClick}>
                    {children}
                </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    )
}
