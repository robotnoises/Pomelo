import { Disc3, Play, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { Track } from "../types"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "./ui/table"
import { cn } from "../lib/utils"
import { AbracadabraButton } from "./MusicCleanup"
import { Button } from "./ui/button"
import { Checkbox } from "./ui/checkbox"

type Props = {
    tracks: Track[]
    selectedId: number | null
    selectedTrackIds: Set<number>
    playingId: number | null
    isPlaying: boolean
    filterLabel?: string
    onSelect: (track: Track) => void
    onSelectionChange: (trackIds: number[]) => void
    onPlay: (track: Track) => void
    onCleanup?: () => void
    onClearSearch?: () => void
}

const time = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
const ROW_HEIGHT = 48
const HEADER_HEIGHT = 40
const OVERSCAN = 8
const COLUMN_LABELS = [
    "Track number",
    "Title",
    "Artist",
    "Album",
    "Format",
    "Time",
]
const DEFAULT_COLUMN_WIDTHS = [6, 24, 23, 23, 14, 10]
const MIN_COLUMN_WIDTHS = [48, 140, 120, 120, 88, 72]

export function TrackTable({
    tracks,
    selectedId,
    selectedTrackIds,
    playingId,
    isPlaying,
    filterLabel = "All Tracks",
    onSelect,
    onSelectionChange,
    onPlay,
    onCleanup,
    onClearSearch,
}: Props) {
    const scrollRef = useRef<HTMLDivElement>(null)
    const tableRef = useRef<HTMLTableElement>(null)
    const lastSelectedTrackId = useRef<number | null>(null)
    const resizeRef = useRef<{
        index: number
        startX: number
        startWidths: number[]
        tableWidth: number
    } | null>(null)

    const [scrollTop, setScrollTop] = useState(0)
    const [viewportHeight, setViewportHeight] = useState(480)
    const [columnWidths, setColumnWidths] = useState<number[]>(readColumnWidths)

    useEffect(() => {
        const element = scrollRef.current

        if (!element) return

        const updateHeight = () => setViewportHeight(element.clientHeight)

        updateHeight()

        const observer = new ResizeObserver(updateHeight)

        observer.observe(element)

        return () => observer.disconnect()
    }, [])

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = 0
        setScrollTop(0)

        if (
            lastSelectedTrackId.current !== null &&
            !tracks.some((track) => track.id === lastSelectedTrackId.current)
        ) {
            lastSelectedTrackId.current = null
        }
    }, [tracks])

    useEffect(() => {
        localStorage.setItem(
            "pomelo.trackColumnWidths",
            JSON.stringify(columnWidths),
        )
    }, [columnWidths])

    const startResize = (
        event: React.PointerEvent<HTMLDivElement>,
        index: number,
    ) => {
        event.preventDefault()

        const tableWidth = tableRef.current?.getBoundingClientRect().width ?? 1

        resizeRef.current = {
            index,
            startX: event.clientX,
            startWidths: columnWidths,
            tableWidth,
        }

        event.currentTarget.setPointerCapture(event.pointerId)
        document.body.style.cursor = "ew-resize"
        document.body.style.userSelect = "none"
    }

    const moveResize = (event: React.PointerEvent<HTMLDivElement>) => {
        const resize = resizeRef.current

        if (!resize) return

        const deltaPercent =
            ((event.clientX - resize.startX) / resize.tableWidth) * 100

        setColumnWidths(
            resizeColumns(
                resize.startWidths,
                resize.index,
                deltaPercent,
                resize.tableWidth,
            ),
        )
    }

    const finishResize = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId)

        resizeRef.current = null
        document.body.style.cursor = ""
        document.body.style.userSelect = ""
    }

    const nudgeResize = (index: number, direction: number) => {
        const tableWidth = tableRef.current?.getBoundingClientRect().width ?? 1
        setColumnWidths((widths) =>
            resizeColumns(widths, index, direction, tableWidth),
        )
    }

    const selectedCount = tracks.filter((track) =>
        selectedTrackIds.has(track.id),
    ).length
    const allSelected = tracks.length > 0 && selectedCount === tracks.length
    const someSelected = selectedCount > 0 && !allSelected

    const toggleAll = () => {
        onSelectionChange(allSelected ? [] : tracks.map((track) => track.id))
        lastSelectedTrackId.current = null
    }

    const toggleTrack = (track: Track, shiftKey: boolean) => {
        const next = new Set(selectedTrackIds)
        const shouldSelect = !next.has(track.id)
        const previousIndex = tracks.findIndex(
            (item) => item.id === lastSelectedTrackId.current,
        )
        const currentIndex = tracks.findIndex((item) => item.id === track.id)

        if (shiftKey && previousIndex >= 0 && currentIndex >= 0) {
            const first = Math.min(previousIndex, currentIndex)
            const last = Math.max(previousIndex, currentIndex)

            for (const item of tracks.slice(first, last + 1)) {
                if (shouldSelect) next.add(item.id)
                else next.delete(item.id)
            }
        } else if (shouldSelect) {
            next.add(track.id)
        } else {
            next.delete(track.id)
        }

        lastSelectedTrackId.current = track.id
        onSelectionChange([...next])
    }

    const start = Math.max(
        0,
        Math.floor(Math.max(0, scrollTop - HEADER_HEIGHT) / ROW_HEIGHT) -
            OVERSCAN,
    )
    const end = Math.min(
        tracks.length,
        Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN,
    )
    const visibleTracks = tracks.slice(start, end)
    const topSpacer = start * ROW_HEIGHT
    const bottomSpacer = (tracks.length - end) * ROW_HEIGHT

    return (
        <section className="mac-content relative flex min-w-[420px] flex-1 flex-col overflow-hidden">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 px-4">
                <div className="flex items-baseline gap-2">
                    <strong className="text-[13px] font-medium text-slate-100">
                        {filterLabel}
                    </strong>
                    <span className="font-mono text-xs text-slate-500">
                        {tracks.length}{" "}
                        {tracks.length === 1 ? "track" : "tracks"}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    {onClearSearch && (
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-slate-400"
                            onClick={onClearSearch}
                        >
                            <X />
                            Clear search
                        </Button>
                    )}
                    {selectedCount > 0 && (
                        <div className="flex items-center gap-1">
                            <span className="mr-1 font-mono text-xs text-slate-400">
                                {selectedCount} selected
                            </span>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2 text-xs text-slate-400"
                                onClick={() => onSelectionChange([])}
                            >
                                Clear
                            </Button>
                            {onCleanup && (
                                <AbracadabraButton onClick={onCleanup} />
                            )}
                        </div>
                    )}
                </div>
            </div>
            <div
                ref={scrollRef}
                className="min-h-0 flex-1 overflow-auto"
                onScroll={(event) =>
                    setScrollTop(event.currentTarget.scrollTop)
                }
            >
                <Table ref={tableRef} className="min-w-[760px] table-fixed">
                    <colgroup>
                        <col className="w-10" />
                        {columnWidths.map((width, index) => (
                            <col
                                key={COLUMN_LABELS[index]}
                                style={{ width: `${width}%` }}
                            />
                        ))}
                    </colgroup>
                    <TableHeader className="sticky top-0 z-10 bg-slate-800/95 backdrop-blur">
                        <TableRow className="border-slate-800 hover:bg-transparent">
                            <TableHead className="w-10 px-3">
                                <Checkbox
                                    aria-label="Select all tracks in this view"
                                    checked={
                                        allSelected
                                            ? true
                                            : someSelected
                                              ? "indeterminate"
                                              : false
                                    }
                                    className="border-slate-600/70 bg-slate-900/60"
                                    onClick={(event) => {
                                        event.stopPropagation()
                                        toggleAll()
                                    }}
                                />
                            </TableHead>
                            <ResizableHead
                                index={0}
                                label="#"
                                columnWidths={columnWidths}
                                onPointerDown={startResize}
                                onPointerMove={moveResize}
                                onPointerEnd={finishResize}
                                onNudge={nudgeResize}
                            />
                            <ResizableHead
                                index={1}
                                label="Title"
                                columnWidths={columnWidths}
                                onPointerDown={startResize}
                                onPointerMove={moveResize}
                                onPointerEnd={finishResize}
                                onNudge={nudgeResize}
                            />
                            <ResizableHead
                                index={2}
                                label="Artist"
                                columnWidths={columnWidths}
                                onPointerDown={startResize}
                                onPointerMove={moveResize}
                                onPointerEnd={finishResize}
                                onNudge={nudgeResize}
                            />
                            <ResizableHead
                                index={3}
                                label="Album"
                                columnWidths={columnWidths}
                                onPointerDown={startResize}
                                onPointerMove={moveResize}
                                onPointerEnd={finishResize}
                                onNudge={nudgeResize}
                            />
                            <ResizableHead
                                index={4}
                                label="Format"
                                columnWidths={columnWidths}
                                onPointerDown={startResize}
                                onPointerMove={moveResize}
                                onPointerEnd={finishResize}
                                onNudge={nudgeResize}
                            />
                            <TableHead className="text-right">Time</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {topSpacer > 0 && (
                            <tr aria-hidden="true">
                                <td
                                    colSpan={7}
                                    style={{
                                        height: topSpacer,
                                        padding: 0,
                                        border: 0,
                                    }}
                                />
                            </tr>
                        )}
                        {visibleTracks.map((track, index) => {
                            const selectedRow = selectedId === track.id
                            const current = playingId === track.id

                            return (
                                <TableRow
                                    key={track.id}
                                    aria-rowindex={start + index + 2}
                                    onClick={() => onSelect(track)}
                                    onDoubleClick={() => onPlay(track)}
                                    className={cn(
                                        "cursor-default text-slate-400 hover:bg-slate-800/45",
                                        selectedRow &&
                                            "bg-slate-800/70 text-slate-100 hover:bg-slate-800",
                                    )}
                                >
                                    <TableCell className="w-10 px-3">
                                        <Checkbox
                                            aria-label={`Select ${track.title}`}
                                            checked={selectedTrackIds.has(
                                                track.id,
                                            )}
                                            className="border-slate-600/60 bg-slate-900/50 opacity-60 transition-opacity hover:opacity-100 data-[state=checked]:opacity-100"
                                            onClick={(event) => {
                                                event.stopPropagation()
                                                toggleTrack(
                                                    track,
                                                    event.shiftKey,
                                                )
                                            }}
                                        />
                                    </TableCell>
                                    <TableCell className="font-mono text-xs text-slate-500">
                                        {current ? (
                                            isPlaying ? (
                                                <span className="equalizer">
                                                    <i />
                                                    <i />
                                                    <i />
                                                </span>
                                            ) : (
                                                <Play className="h-3 w-3 fill-blue-400 text-blue-400" />
                                            )
                                        ) : track.trackNum ? (
                                            String(track.trackNum).padStart(
                                                2,
                                                "0",
                                            )
                                        ) : (
                                            "—"
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <span className="block truncate font-medium text-slate-100">
                                            {track.title}
                                        </span>
                                    </TableCell>
                                    <TableCell className="truncate">
                                        {track.artist || "—"}
                                    </TableCell>
                                    <TableCell className="truncate">
                                        {track.album || "—"}
                                    </TableCell>
                                    <TableCell>
                                        <span className="font-mono text-xs text-slate-500">
                                            {track.format.split(/\s+/, 1)[0]}
                                        </span>
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs text-slate-500">
                                        {time(track.durationSecs)}
                                    </TableCell>
                                </TableRow>
                            )
                        })}
                        {bottomSpacer > 0 && (
                            <tr aria-hidden="true">
                                <td
                                    colSpan={7}
                                    style={{
                                        height: bottomSpacer,
                                        padding: 0,
                                        border: 0,
                                    }}
                                />
                            </tr>
                        )}
                    </TableBody>
                </Table>
            </div>
            {!tracks.length && (
                <div className="absolute inset-x-0 bottom-0 top-[88px] flex flex-col items-center justify-center text-center">
                    <Disc3
                        className="mb-4 h-10 w-10 text-slate-700"
                        strokeWidth={1.25}
                    />
                    <strong className="text-sm font-semibold text-slate-200">
                        No tracks found
                    </strong>
                    <span className="mt-1 text-xs text-slate-500">
                        Try another filter or add music to your library.
                    </span>
                </div>
            )}
        </section>
    )
}

function ResizableHead({
    index,
    label,
    columnWidths,
    onPointerDown,
    onPointerMove,
    onPointerEnd,
    onNudge,
}: {
    index: number
    label: string
    columnWidths: number[]
    onPointerDown: (
        event: React.PointerEvent<HTMLDivElement>,
        index: number,
    ) => void
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void
    onPointerEnd: (event: React.PointerEvent<HTMLDivElement>) => void
    onNudge: (index: number, direction: number) => void
}) {
    return (
        <TableHead className="relative select-none">
            {label}
            {index < columnWidths.length - 1 && (
                <div
                    role="separator"
                    aria-label={`Resize ${COLUMN_LABELS[index]} and ${COLUMN_LABELS[index + 1]} columns`}
                    aria-orientation="vertical"
                    tabIndex={0}
                    className="group absolute -right-1 top-0 z-20 flex h-full w-2 cursor-ew-resize touch-none items-center justify-center outline-none"
                    onPointerDown={(event) => onPointerDown(event, index)}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerEnd}
                    onPointerCancel={onPointerEnd}
                    onLostPointerCapture={onPointerEnd}
                    onKeyDown={(event) => {
                        if (event.key === "ArrowLeft") {
                            event.preventDefault()
                            onNudge(index, -1)
                        }
                        if (event.key === "ArrowRight") {
                            event.preventDefault()
                            onNudge(index, 1)
                        }
                    }}
                >
                    <span className="h-4 w-px bg-slate-500/35 transition-colors group-hover:bg-slate-400/70 group-focus-visible:bg-blue-400" />
                </div>
            )}
        </TableHead>
    )
}

function resizeColumns(
    widths: number[],
    index: number,
    deltaPercent: number,
    tableWidth: number,
): number[] {
    const next = [...widths]
    const minimumCurrent = (MIN_COLUMN_WIDTHS[index] / tableWidth) * 100
    const minimumNext = (MIN_COLUMN_WIDTHS[index + 1] / tableWidth) * 100
    const clampedDelta = Math.max(
        minimumCurrent - widths[index],
        Math.min(widths[index + 1] - minimumNext, deltaPercent),
    )

    next[index] = widths[index] + clampedDelta
    next[index + 1] = widths[index + 1] - clampedDelta
    return next
}

function readColumnWidths(): number[] {
    try {
        const value =
            localStorage.getItem("pomelo.trackColumnWidths") ??
            localStorage.getItem("jukejamz.trackColumnWidths") ??
            "null"
        const stored = JSON.parse(value) as unknown
        if (
            Array.isArray(stored) &&
            stored.length === DEFAULT_COLUMN_WIDTHS.length &&
            stored.every(
                (width) => typeof width === "number" && Number.isFinite(width),
            )
        )
            return stored
    } catch {
        /* Use defaults when saved widths are unavailable. */
    }

    return DEFAULT_COLUMN_WIDTHS
}
