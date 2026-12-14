import {
    ArrowLeft,
    ArrowRight,
    Check,
    ChevronRight,
    Database,
    Disc3,
    ExternalLink,
    Image,
    LoaderCircle,
    Music2,
    PencilLine,
    WandSparkles,
} from "lucide-react"
import { useEffect, useState } from "react"
import { Button } from "./ui/button"
import { Checkbox } from "./ui/checkbox"
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "./ui/collapsible"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "./ui/dialog"
import { Input } from "./ui/input"
import type { MusicCleanupHints } from "../types"

export type CleanupTrack = {
    id: number
    title: string
    artist: string
    duration: string
    selected?: boolean
}

export type CleanupSuggestion = {
    album: string
    albumArtist: string
    release: string
    sourceUrl?: string
    artworkUrl?: string | null
    libraryMatchCount: number
    confidence: "Strong match" | "Likely match"
    alternatives?: Array<{
        releaseId: string
        release: string
        matchedTrackCount: number
        averageScore: number
    }>
    tracks: Array<{
        id: number
        beforeTitle: string
        title: string
        artist: string
        trackNumber: number | null
    }>
}

export type CleanupHintSuggestion = {
    albumArtist: string
    album: string
    supportCount: number
}

type ConfirmationProps = {
    open: boolean
    scopeLabel: string
    trackCount: number
    initialHints?: CleanupHintSuggestion | null
    onOpenChange: (open: boolean) => void
    onConfirm: (hints: MusicCleanupHints) => void
}

export function AbracadabraButton({
    disabled,
    onClick,
}: {
    disabled?: boolean
    onClick?: () => void
}) {
    return (
        <Button
            variant="ghost"
            size="icon"
            aria-label="Find metadata suggestions"
            title="Find metadata suggestions"
            disabled={disabled}
            onClick={onClick}
        >
            <WandSparkles />
        </Button>
    )
}

export function CleanupConfirmationDialog({
    open,
    scopeLabel,
    trackCount,
    initialHints,
    onOpenChange,
    onConfirm,
}: ConfirmationProps) {
    const [refineOpen, setRefineOpen] = useState(false)
    const [albumArtist, setAlbumArtist] = useState("")
    const [album, setAlbum] = useState("")
    const [releaseUrl, setReleaseUrl] = useState("")

    useEffect(() => {
        if (!open) return

        setRefineOpen(Boolean(initialHints))
        setAlbumArtist(initialHints?.albumArtist ?? "")
        setAlbum(initialHints?.album ?? "")
        setReleaseUrl("")
    }, [open, initialHints?.albumArtist, initialHints?.album])

    const usingSuggestedPair = Boolean(
        initialHints &&
        albumArtist === initialHints.albumArtist &&
        album === initialHints.album,
    )
    const musicBrainzSearchUrl = `https://musicbrainz.org/search?query=${encodeURIComponent(
        [album, albumArtist].filter((value) => value.trim()).join(" "),
    )}&type=release&method=indexed`

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader className="px-6 py-5">
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <WandSparkles className="h-5 w-5 text-blue-400" />
                        Abracadabra?
                    </DialogTitle>
                    <DialogDescription className="mt-2 leading-5">
                        Find cleaner metadata and artwork for the selected
                        tracks
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-5 p-6">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                        <span className="block text-xs text-slate-500">
                            Cleanup scope
                        </span>
                        <div className="mt-1 flex items-baseline justify-between gap-4">
                            <strong className="text-sm font-medium text-slate-100">
                                {scopeLabel}
                            </strong>
                            <span className="font-mono text-xs text-slate-400">
                                {trackCount}{" "}
                                {trackCount === 1 ? "track" : "tracks"}
                            </span>
                        </div>
                    </div>
                    <p className="text-[13px] leading-5 text-slate-400">
                        Review each suggestion before applying any changes
                    </p>
                    <Collapsible
                        open={refineOpen}
                        onOpenChange={setRefineOpen}
                        className="text-[13px] text-slate-400"
                    >
                        <CollapsibleTrigger asChild>
                            <button
                                type="button"
                                className="flex items-center gap-1.5 rounded text-left hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                            >
                                <ChevronRight
                                    className={`h-4 w-4 transition-transform ${refineOpen ? "rotate-90" : ""}`}
                                />
                                Refine
                            </button>
                        </CollapsibleTrigger>
                        <CollapsibleContent className="mt-4 space-y-4">
                            {usingSuggestedPair && initialHints && (
                                <p className="text-xs text-slate-500">
                                    Suggested from {initialHints.supportCount}{" "}
                                    of {trackCount} selected tracks
                                </p>
                            )}
                            <label className="block space-y-2">
                                <span>Album Artist (optional)</span>
                                <Input
                                    value={albumArtist}
                                    onChange={(event) =>
                                        setAlbumArtist(event.target.value)
                                    }
                                    placeholder="Album artist"
                                />
                            </label>
                            <label className="block space-y-2">
                                <span>Album (optional)</span>
                                <Input
                                    value={album}
                                    onChange={(event) =>
                                        setAlbum(event.target.value)
                                    }
                                    placeholder="Album title"
                                />
                            </label>
                            <label className="block space-y-2">
                                <span className="flex items-center justify-between gap-3">
                                    <span>
                                        MusicBrainz release URL or ID (optional)
                                    </span>
                                    <a
                                        href={musicBrainzSearchUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex shrink-0 items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
                                    >
                                        Search MusicBrainz
                                        <ExternalLink className="h-3 w-3" />
                                    </a>
                                </span>
                                <Input
                                    value={releaseUrl}
                                    onChange={(event) =>
                                        setReleaseUrl(event.target.value)
                                    }
                                    placeholder="https://musicbrainz.org/release/…"
                                />
                            </label>
                        </CollapsibleContent>
                    </Collapsible>
                    <div className="flex justify-end gap-2">
                        <Button onClick={() => onOpenChange(false)}>
                            Cancel
                        </Button>
                        <Button
                            variant="primary"
                            onClick={() =>
                                onConfirm({
                                    albumArtist: albumArtist.trim(),
                                    album: album.trim(),
                                    releaseUrl: releaseUrl.trim(),
                                })
                            }
                        >
                            <WandSparkles />
                            Find suggestions
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}

type ProgressProps = {
    open: boolean
    scopeLabel: string
    currentTrack?: string
    completed?: number
    totalTracks?: number
    onOpenChange: (open: boolean) => void
    onCancel: () => void
}

export function CleanupProgressDialog({
    open,
    scopeLabel,
    currentTrack,
    completed = 0,
    totalTracks = 0,
    onOpenChange,
    onCancel,
}: ProgressProps) {
    const determinate = totalTracks > 1 && completed > 0

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg" showClose={false}>
                <DialogHeader className="px-6 py-5">
                    <DialogTitle className="text-base">
                        Finding suggestions
                    </DialogTitle>
                    <DialogDescription>
                        Checking {scopeLabel} against MusicBrainz
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-5 p-6">
                    <div>
                        <div className="mb-2 truncate text-xs text-slate-400">
                            {currentTrack || "Searching MusicBrainz…"}
                        </div>
                        <div
                            className="h-1.5 overflow-hidden rounded-full bg-slate-800"
                            role="progressbar"
                            aria-label="Finding metadata suggestions"
                            aria-valuemin={0}
                            aria-valuemax={
                                determinate ? totalTracks : undefined
                            }
                            aria-valuenow={determinate ? completed : undefined}
                        >
                            {determinate ? (
                                <div
                                    className="h-full rounded-full bg-blue-500 transition-[width] duration-300"
                                    style={{
                                        width: `${Math.min(100, (completed / totalTracks) * 100)}%`,
                                    }}
                                />
                            ) : (
                                <div className="cleanup-progress-indeterminate h-full w-1/3 rounded-full bg-blue-500" />
                            )}
                        </div>
                        {totalTracks > 0 && (
                            <div className="mt-2 text-right font-mono text-[11px] text-slate-600">
                                {Math.min(completed, totalTracks)} /{" "}
                                {totalTracks}
                            </div>
                        )}
                    </div>
                    <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
                        <Database className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                        <p className="text-xs leading-5 text-slate-500">
                            Matching albums already in your library are
                            preferred
                        </p>
                    </div>
                    <div className="flex justify-end">
                        <Button onClick={onCancel}>Cancel</Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}

type SuggestionProps = {
    open: boolean
    suggestion: CleanupSuggestion
    position: number
    total: number
    decision?: "accepted" | "skipped"
    onOpenChange: (open: boolean) => void
    onPrevious: () => void
    onNext: () => void
    onAccept: () => void
    onSkip: () => void
    onReview: () => void
    excludedTrackIds?: Set<number>
    onToggleTrack?: (trackId: number) => void
    onChooseRelease?: (releaseId: string) => void
}

export function SuggestionReviewDialog({
    open,
    suggestion,
    position,
    total,
    decision,
    onOpenChange,
    onPrevious,
    onNext,
    onAccept,
    onSkip,
    onReview,
    excludedTrackIds = new Set(),
    onToggleTrack,
    onChooseRelease,
}: SuggestionProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl" showClose={false}>
                <ReviewHeader
                    position={position}
                    total={total}
                    approved={decision === "accepted" ? 1 : 0}
                />
                <div className="p-6">
                    <div className="flex gap-5">
                        <ArtworkPreview
                            album={suggestion.album}
                            artworkUrl={suggestion.artworkUrl}
                        />
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300">
                                    {suggestion.confidence}
                                </span>
                                {suggestion.libraryMatchCount > 0 && (
                                    <span className="rounded-md border border-blue-500/25 bg-blue-500/10 px-2 py-1 text-[11px] text-blue-300">
                                        {suggestion.libraryMatchCount} library
                                        tracks agree
                                    </span>
                                )}
                            </div>
                            <h2 className="mt-3 text-xl font-semibold tracking-tight text-slate-50">
                                Set album to “{suggestion.album}”
                            </h2>
                            <p className="mt-1 text-[13px] text-slate-400">
                                {suggestion.albumArtist} · {suggestion.release}
                            </p>
                            <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
                                <span className="flex items-center gap-1.5">
                                    <Music2 className="h-3.5 w-3.5" />
                                    {suggestion.tracks.length} tracks
                                </span>
                                {suggestion.artworkUrl && (
                                    <span className="flex items-center gap-1.5">
                                        <Image className="h-3.5 w-3.5" />
                                        Replace artwork
                                    </span>
                                )}
                                {suggestion.sourceUrl && (
                                    <a
                                        href={suggestion.sourceUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex items-center gap-1 text-blue-400 hover:text-blue-300"
                                    >
                                        MusicBrainz
                                        <ExternalLink className="h-3 w-3" />
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>
                    {suggestion.alternatives &&
                        suggestion.alternatives.length > 0 && (
                            <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/35 p-4">
                                <span className="text-xs font-medium text-slate-300">
                                    Other editions
                                </span>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {suggestion.alternatives.map(
                                        (alternative) => (
                                            <button
                                                key={alternative.releaseId}
                                                type="button"
                                                className="rounded-md border border-slate-700 px-2.5 py-1.5 text-left text-xs text-slate-400 hover:border-slate-600 hover:text-slate-200"
                                                onClick={() =>
                                                    onChooseRelease?.(
                                                        alternative.releaseId,
                                                    )
                                                }
                                            >
                                                {alternative.release}
                                                {alternative.matchedTrackCount >
                                                    0 && (
                                                    <span className="ml-1.5 text-slate-600">
                                                        {
                                                            alternative.matchedTrackCount
                                                        }{" "}
                                                        matched
                                                    </span>
                                                )}
                                            </button>
                                        ),
                                    )}
                                </div>
                            </div>
                        )}
                    <div className="mt-6 overflow-hidden rounded-xl border border-slate-800">
                        <div className="grid grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)] border-b border-slate-800 bg-slate-950/50 px-3 py-2 text-[11px] font-medium text-slate-500">
                            <span>#</span>
                            <span>Current</span>
                            <span>Suggested</span>
                        </div>
                        <div className="max-h-56 overflow-y-auto">
                            {suggestion.tracks.map((track) => (
                                <div
                                    key={track.id}
                                    className="grid grid-cols-[64px_minmax(0,1fr)_minmax(0,1fr)] items-center border-b border-slate-800/70 px-3 py-3 text-[13px] last:border-0"
                                >
                                    <span className="flex items-center gap-2 font-mono text-slate-500">
                                        <Checkbox
                                            aria-label={`Include ${track.title}`}
                                            checked={
                                                !excludedTrackIds.has(track.id)
                                            }
                                            onCheckedChange={() =>
                                                onToggleTrack?.(track.id)
                                            }
                                        />
                                        {track.trackNumber === null
                                            ? "—"
                                            : String(
                                                  track.trackNumber,
                                              ).padStart(2, "0")}
                                    </span>
                                    <span className="truncate pr-5 text-slate-500 line-through decoration-slate-700">
                                        {track.beforeTitle}
                                    </span>
                                    <span className="truncate text-slate-200">
                                        {track.title}
                                        <span className="ml-2 text-xs text-slate-500">
                                            {track.artist}
                                        </span>
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
                <ReviewFooter
                    position={position}
                    total={total}
                    decision={decision}
                    onPrevious={onPrevious}
                    onNext={onNext}
                    onAccept={onAccept}
                    onSkip={onSkip}
                    onReview={onReview}
                />
            </DialogContent>
        </Dialog>
    )
}

export type BulkCleanupEdit = {
    trackIds: number[]
    album: string
    albumArtist: string
}

type UnmatchedProps = {
    open: boolean
    tracks: CleanupTrack[]
    position: number
    total: number
    value?: BulkCleanupEdit
    onOpenChange: (open: boolean) => void
    onPrevious: () => void
    onAccept: (values: BulkCleanupEdit) => void
    onSkip: () => void
    onReview: () => void
}

export function UnmatchedTracksDialog({
    open,
    tracks,
    position,
    total,
    value,
    onOpenChange,
    onPrevious,
    onAccept,
    onSkip,
    onReview,
}: UnmatchedProps) {
    const [selected, setSelected] = useState(
        () => value?.trackIds ?? tracks.map((track) => track.id),
    )
    const [album, setAlbum] = useState(value?.album ?? "")
    const [albumArtist, setAlbumArtist] = useState(value?.albumArtist ?? "")

    useEffect(() => {
        setSelected(value?.trackIds ?? tracks.map((track) => track.id))
        setAlbum(value?.album ?? "")
        setAlbumArtist(value?.albumArtist ?? "")
    }, [tracks, value])

    const toggleTrack = (id: number) => {
        setSelected((ids) =>
            ids.includes(id)
                ? ids.filter((trackId) => trackId !== id)
                : [...ids, id],
        )
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl" showClose={false}>
                <ReviewHeader
                    position={position}
                    total={total}
                    approved={value ? 1 : 0}
                />
                <div className="p-6">
                    <div className="flex items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-300">
                            <PencilLine className="h-5 w-5" />
                        </div>
                        <div>
                            <h2 className="text-xl font-semibold tracking-tight text-slate-50">
                                {tracks.length} tracks need your help
                            </h2>
                            <p className="mt-1 max-w-xl text-[13px] leading-5 text-slate-400">
                                We couldn’t match these tracks to an album.
                                Select related tracks and add their shared album
                                details
                            </p>
                        </div>
                    </div>
                    <div className="mt-6 grid grid-cols-[minmax(0,1fr)_280px] gap-5">
                        <div className="overflow-hidden rounded-xl border border-slate-800">
                            {tracks.map((track) => (
                                <label
                                    key={track.id}
                                    className="flex cursor-pointer items-center gap-3 border-b border-slate-800 px-3 py-3 last:border-0 hover:bg-slate-800/30"
                                >
                                    <Checkbox
                                        checked={selected.includes(track.id)}
                                        onCheckedChange={() =>
                                            toggleTrack(track.id)
                                        }
                                    />
                                    <span className="min-w-0 flex-1">
                                        <strong className="block truncate text-[13px] font-medium text-slate-200">
                                            {track.title}
                                        </strong>
                                        <span className="block truncate text-xs text-slate-500">
                                            {track.artist || "Unknown artist"}
                                        </span>
                                    </span>
                                    <span className="font-mono text-xs text-slate-600">
                                        {track.duration}
                                    </span>
                                </label>
                            ))}
                        </div>
                        <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
                            <div>
                                <label
                                    htmlFor="bulk-album"
                                    className="mb-1.5 block text-xs font-medium text-slate-400"
                                >
                                    Album
                                </label>
                                <Input
                                    id="bulk-album"
                                    value={album}
                                    onChange={(event) =>
                                        setAlbum(event.target.value)
                                    }
                                    placeholder="Album name"
                                />
                            </div>
                            <div>
                                <label
                                    htmlFor="bulk-album-artist"
                                    className="mb-1.5 block text-xs font-medium text-slate-400"
                                >
                                    Album artist
                                </label>
                                <Input
                                    id="bulk-album-artist"
                                    value={albumArtist}
                                    onChange={(event) =>
                                        setAlbumArtist(event.target.value)
                                    }
                                    placeholder="Album artist"
                                />
                            </div>
                            <Button
                                className="w-full"
                                variant="primary"
                                disabled={
                                    selected.length === 0 ||
                                    !album.trim() ||
                                    !albumArtist.trim()
                                }
                                onClick={() => {
                                    onAccept({
                                        trackIds: selected,
                                        album,
                                        albumArtist,
                                    })
                                    if (position === total) onReview()
                                }}
                            >
                                <Check />
                                {value ? "Accepted" : "Accept"} for{" "}
                                {selected.length} tracks
                            </Button>
                        </div>
                    </div>
                </div>
                <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/30 px-6 py-4">
                    <Button onClick={onPrevious} disabled={position === 1}>
                        <ArrowLeft />
                        Previous
                    </Button>
                    <Button
                        variant="ghost"
                        onClick={() => {
                            onSkip()
                            if (position === total) onReview()
                        }}
                    >
                        Skip
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}

type FinalReviewProps = {
    open: boolean
    changeGroups: number
    trackCount: number
    artworkCount: number
    onOpenChange: (open: boolean) => void
    onBack: () => void
    applying?: boolean
    onApply: () => void
}

export function FinalReviewDialog({
    open,
    changeGroups,
    trackCount,
    artworkCount,
    onOpenChange,
    onBack,
    applying = false,
    onApply,
}: FinalReviewProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-xl" showClose={false}>
                <DialogHeader className="px-6 py-5">
                    <DialogTitle className="text-base">
                        Review accepted changes
                    </DialogTitle>
                    <DialogDescription>
                        Applying these changes will update your music files
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-5 p-6">
                    <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-slate-800">
                        <SummaryStat value={changeGroups} label="Suggestions" />
                        <SummaryStat value={trackCount} label="Tracks" />
                        <SummaryStat value={artworkCount} label="Covers" />
                    </div>
                    <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4 text-[13px]">
                        <SummaryRow
                            icon={<Disc3 />}
                            label="Album metadata and track numbers"
                            value={`${trackCount} tracks`}
                        />
                        <SummaryRow
                            icon={<Image />}
                            label="Album artwork"
                            value={`${artworkCount} albums`}
                        />
                    </div>
                    <p className="text-xs leading-5 text-slate-500">
                        Pomelo will update file metadata and organize the
                        accepted tracks. File conflicts are checked first
                    </p>
                    <div className="flex justify-between">
                        <Button onClick={onBack} disabled={applying}>
                            <ArrowLeft />
                            Back to suggestions
                        </Button>
                        <Button
                            variant="primary"
                            disabled={applying}
                            onClick={() => {
                                if (trackCount === 0) onOpenChange(false)
                                else onApply()
                            }}
                        >
                            {applying && (
                                <LoaderCircle className="animate-spin" />
                            )}
                            {trackCount === 0
                                ? "Done"
                                : applying
                                  ? "Applying…"
                                  : "Apply changes"}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}

function ReviewHeader({
    position,
    total,
    approved,
}: {
    position: number
    total: number
    approved: number
}) {
    return (
        <DialogHeader className="flex-row items-center justify-between px-6 py-4">
            <div>
                <DialogTitle>Metadata suggestions</DialogTitle>
                <DialogDescription>
                    Review each suggestion before applying changes
                </DialogDescription>
            </div>
            <div className="text-right">
                <span className="block font-mono text-xs text-slate-300">
                    {position} of {total}
                </span>
                <span className="mt-1 block text-[11px] text-slate-600">
                    {approved > 0 ? "Accepted" : "Not accepted"}
                </span>
            </div>
        </DialogHeader>
    )
}

function ReviewFooter({
    position,
    total,
    decision,
    onPrevious,
    onNext,
    onAccept,
    onSkip,
    onReview,
}: {
    position: number
    total: number
    decision?: "accepted" | "skipped"
    onPrevious: () => void
    onNext: () => void
    onAccept: () => void
    onSkip: () => void
    onReview: () => void
}) {
    return (
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/30 px-6 py-4">
            <Button onClick={onPrevious} disabled={position === 1}>
                <ArrowLeft />
                Previous
            </Button>
            <div className="flex items-center gap-2">
                <Button
                    variant="ghost"
                    onClick={() => {
                        onSkip()
                        if (position === total) onReview()
                    }}
                >
                    {decision === "skipped" ? "Skipped" : "Skip"}
                </Button>
                <Button
                    variant={decision === "accepted" ? "default" : "primary"}
                    onClick={() => {
                        onAccept()
                        if (position === total) onReview()
                    }}
                >
                    {decision === "accepted" && <Check />}
                    {decision === "accepted" ? "Accepted" : "Accept changes"}
                </Button>
                {position < total && (
                    <Button onClick={onNext}>
                        Next
                        <ArrowRight />
                    </Button>
                )}
            </div>
        </div>
    )
}

function ArtworkPreview({
    album,
    artworkUrl,
}: {
    album: string
    artworkUrl?: string | null
}) {
    const [imageFailed, setImageFailed] = useState(false)

    useEffect(() => setImageFailed(false), [artworkUrl])

    return (
        <div className="cover-bezel relative flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-700 bg-slate-800">
            {artworkUrl && !imageFailed ? (
                <img
                    src={artworkUrl}
                    alt={`${album} cover`}
                    className="h-full w-full object-cover"
                    onError={() => setImageFailed(true)}
                />
            ) : (
                <Disc3 className="h-12 w-12 text-slate-600" />
            )}
        </div>
    )
}

function SummaryStat({ value, label }: { value: number; label: string }) {
    return (
        <div className="border-r border-slate-800 px-4 py-4 text-center last:border-r-0">
            <strong className="block font-mono text-xl font-semibold text-slate-100">
                {value}
            </strong>
            <span className="mt-1 block text-xs text-slate-500">{label}</span>
        </div>
    )
}

function SummaryRow({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode
    label: string
    value: string
}) {
    return (
        <div className="flex items-center gap-3">
            <span className="text-slate-500 [&_svg]:h-4 [&_svg]:w-4">
                {icon}
            </span>
            <span className="flex-1 text-slate-300">{label}</span>
            <span className="text-slate-500">{value}</span>
        </div>
    )
}
