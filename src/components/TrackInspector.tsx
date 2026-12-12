import {
    Disc3,
    FolderOpen,
    ImagePlus,
    Pencil,
    Save,
    Trash2,
    X,
} from "lucide-react"
import { useEffect, useState } from "react"
import type { Track, TrackUpdate } from "../types"
import { AlbumArtwork } from "./AlbumArtwork"
import { DeleteTrackDialog } from "./DeleteTrackDialog"
import { Button } from "./ui/button"
import { Card } from "./ui/card"
import { Input } from "./ui/input"
import { Label } from "./ui/label"

type Props = {
    track: Track | null
    coverDataUrl?: string | null
    saving: boolean
    deleting: boolean
    onSave: (update: TrackUpdate) => void
    onChooseCover: (trackId: number) => void
    onDelete: (trackId: number) => void
    onReveal: (path: string) => void
}

const time = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

export function TrackInspector({
    track,
    coverDataUrl,
    saving,
    deleting,
    onSave,
    onChooseCover,
    onDelete,
    onReveal,
}: Props) {
    const [editing, setEditing] = useState(false)
    const [deleteOpen, setDeleteOpen] = useState(false)
    const [draft, setDraft] = useState<Track | null>(track)

    useEffect(() => {
        setDraft(track)
        setEditing(false)
        setDeleteOpen(false)
    }, [track])

    if (!track || !draft)
        return (
            <aside className="mac-inspector flex w-[clamp(280px,22vw,320px)] shrink-0 flex-col items-center justify-center border-l border-slate-800 p-6 text-center">
                <Disc3
                    className="mb-4 h-10 w-10 text-slate-700"
                    strokeWidth={1.25}
                />
                <strong className="text-sm text-slate-200">
                    Select a track
                </strong>
                <p className="mt-1 max-w-48 text-xs text-slate-500">
                    Metadata and artwork will appear here.
                </p>
            </aside>
        )

    const update = (key: keyof Track, value: unknown) =>
        setDraft({ ...draft, [key]: value })
    const preview = `~/Music/Pomelo/${safe(draft.albumArtist)}/${safe(draft.album)}/${draft.trackNum ? `${String(draft.trackNum).padStart(2, "0")} - ` : ""}${safe(draft.title)}.${track.format.split(" ")[0].toLowerCase()}`

    return (
        <aside className="mac-inspector flex w-[clamp(280px,22vw,320px)] shrink-0 flex-col overflow-hidden border-l border-slate-800">
            <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="flex min-h-full flex-col px-4 pb-4 pt-4">
                    <div className="mb-4 flex flex-col items-center text-center">
                        <AlbumArtwork
                            album={track.album}
                            coverDataUrl={coverDataUrl}
                            className="mb-4 h-44 w-44"
                        />
                        <h2 className="text-sm font-medium text-white">
                            {track.title}
                        </h2>
                        <p className="mt-1 text-xs text-slate-400">
                            {track.artist}
                        </p>
                        {editing && (
                            <Button
                                type="button"
                                size="sm"
                                className="mt-3"
                                disabled={saving}
                                onClick={() => onChooseCover(track.id)}
                            >
                                <ImagePlus />
                                Choose cover
                            </Button>
                        )}
                    </div>
                    {!editing ? (
                        <>
                            <Card className="divide-y divide-slate-700/70 overflow-hidden text-[13px]">
                                <Meta label="Album" value={track.album} />
                                <Meta
                                    label="Album artist"
                                    value={track.albumArtist}
                                />
                                <div className="flex min-h-11 items-center justify-between gap-3 px-3.5">
                                    <span className="text-slate-500">
                                        Track
                                    </span>
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono text-xs text-slate-300">
                                            {track.trackNum
                                                ? String(
                                                      track.trackNum,
                                                  ).padStart(2, "0")
                                                : "—"}
                                        </span>
                                        <span className="text-slate-600">
                                            •
                                        </span>
                                        <span className="font-mono text-xs text-slate-400">
                                            {track.format}
                                        </span>
                                    </div>
                                </div>
                                <Meta
                                    label="Duration"
                                    value={time(track.durationSecs)}
                                    mono
                                />
                            </Card>
                            <div className="mt-auto grid gap-2 pt-4">
                                <Button
                                    className="bg-transparent hover:bg-slate-800/60"
                                    onClick={() => setEditing(true)}
                                >
                                    <Pencil />
                                    Edit metadata
                                </Button>
                                <Button
                                    className="bg-transparent hover:bg-slate-800/60"
                                    onClick={() => onReveal(track.filePath)}
                                >
                                    <FolderOpen />
                                    Reveal in Finder
                                </Button>
                                <Button
                                    variant="destructive"
                                    onClick={() => setDeleteOpen(true)}
                                >
                                    <Trash2 />
                                    Delete track
                                </Button>
                            </div>
                        </>
                    ) : (
                        <form
                            className="flex flex-1 flex-col gap-3"
                            onSubmit={(event) => {
                                event.preventDefault()
                                onSave({
                                    id: draft.id,
                                    title: draft.title,
                                    artist: draft.artist,
                                    albumArtist: draft.albumArtist,
                                    album: draft.album,
                                    trackNum: draft.trackNum,
                                    tags: draft.tags,
                                })
                            }}
                        >
                            <Field
                                label="Track title"
                                value={draft.title}
                                onChange={(value) => update("title", value)}
                            />
                            <Field
                                label="Artist"
                                value={draft.artist}
                                onChange={(value) => update("artist", value)}
                            />
                            <div className="grid grid-cols-[1fr_96px] gap-2">
                                <Field
                                    label="Album artist"
                                    value={draft.albumArtist}
                                    onChange={(value) =>
                                        update("albumArtist", value)
                                    }
                                />
                                <Field
                                    label="Track number"
                                    type="number"
                                    value={draft.trackNum?.toString() ?? ""}
                                    onChange={(value) =>
                                        update(
                                            "trackNum",
                                            value ? Number(value) : null,
                                        )
                                    }
                                />
                            </div>
                            <Field
                                label="Album"
                                value={draft.album}
                                onChange={(value) => update("album", value)}
                            />
                            <Field
                                label="Tags"
                                value={draft.tags.join(", ")}
                                onChange={(value) =>
                                    update(
                                        "tags",
                                        value
                                            .split(",")
                                            .map((tag) => tag.trim())
                                            .filter(Boolean),
                                    )
                                }
                            />
                            <Card className="p-3">
                                <div className="mb-1 text-xs font-medium text-slate-500">
                                    New file location
                                </div>
                                <code className="block break-all font-mono text-xs leading-relaxed text-slate-300">
                                    {preview}
                                </code>
                            </Card>
                            <div className="mt-auto grid grid-cols-2 gap-2 pt-2">
                                <Button
                                    type="button"
                                    onClick={() => {
                                        setDraft(track)
                                        setEditing(false)
                                    }}
                                >
                                    <X />
                                    Cancel
                                </Button>
                                <Button variant="primary" disabled={saving}>
                                    <Save />
                                    {saving ? "Saving..." : "Save"}
                                </Button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
            <DeleteTrackDialog
                track={track}
                coverDataUrl={coverDataUrl}
                open={deleteOpen}
                deleting={deleting}
                onOpenChange={setDeleteOpen}
                onDelete={onDelete}
            />
        </aside>
    )
}

function Meta({
    label,
    value,
    mono,
}: {
    label: string
    value: string
    mono?: boolean
}) {
    return (
        <div className="flex min-h-11 items-center justify-between gap-3 px-3.5">
            <span className="text-slate-500">{label}</span>
            <span
                className={
                    mono
                        ? "font-mono text-xs text-slate-300"
                        : "truncate font-medium text-slate-100"
                }
            >
                {value || "—"}
            </span>
        </div>
    )
}

function Field({
    label,
    value,
    onChange,
    type = "text",
}: {
    label: string
    value: string
    onChange: (value: string) => void
    type?: string
}) {
    return (
        <div className="space-y-1">
            <Label>{label}</Label>
            <Input
                type={type}
                min={type === "number" ? 1 : undefined}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            />
        </div>
    )
}

function safe(value: string) {
    return value.replace(/[\\/:*?"<>|]/g, "-").trim() || "Unknown"
}
