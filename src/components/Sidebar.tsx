import { ChevronRight, FolderOpen, Plus, Search } from "lucide-react"
import { useEffect, useState } from "react"
import type { LibraryFilter, Track } from "../types"
import { ScrollArea } from "./ui/scroll-area"
import { Button } from "./ui/button"
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "./ui/collapsible"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "./ui/tooltip"
import { cn } from "../lib/utils"

type Props = {
    tracks: Track[]
    filter: LibraryFilter
    width?: number
    downloadCount?: number
    downloadsActive?: boolean
    searching?: boolean
    onFilter: (filter: LibraryFilter) => void
    onOpenSearch?: () => void
    onRevealLibrary?: () => void
    onAdd?: () => void
}

const active = (
    filter: LibraryFilter,
    type: LibraryFilter["type"],
    value?: string,
) =>
    filter.type === type &&
    (!value || ("value" in filter && filter.value === value))

export function Sidebar({
    tracks,
    filter,
    width,
    downloadCount = 0,
    downloadsActive = false,
    searching = false,
    onFilter,
    onOpenSearch,
    onRevealLibrary,
    onAdd,
}: Props) {
    const artists = [
        ...new Set(tracks.map((track) => track.albumArtist).filter(Boolean)),
    ].sort()
    const artistAlbums = artists.map((artist) => ({
        artist,
        albums: [
            ...new Set(
                tracks
                    .filter((track) => track.albumArtist === artist)
                    .map((track) => track.album)
                    .filter(Boolean),
            ),
        ].sort(),
    }))
    const [expandedArtists, setExpandedArtists] = useState<Set<string>>(() =>
        readExpandedArtists(),
    )

    useEffect(() => {
        localStorage.setItem(
            "pomelo.expandedAlbumArtists",
            JSON.stringify([...expandedArtists]),
        )
    }, [expandedArtists])

    const unsortedCount = tracks.filter(
        (track) => !track.artist.trim() || !track.albumArtist.trim(),
    ).length
    const recentCount = tracks.filter(
        (track) => Date.now() / 1000 - track.importedAt < 86400 * 7,
    ).length
    const isMac = navigator.platform.toLowerCase().includes("mac")

    return (
        <aside
            className="mac-sidebar flex w-[280px] shrink-0 flex-col overflow-hidden"
            style={width ? { width } : undefined}
        >
            <div className="flex h-12 shrink-0 items-center border-b border-slate-800 px-4">
                {onOpenSearch && onRevealLibrary && onAdd && (
                    <TooltipProvider delayDuration={900}>
                        <div className="grid h-9 w-full grid-cols-3 gap-px overflow-hidden rounded-lg border border-slate-800 bg-slate-800">
                            <SidebarAction
                                label="Search library"
                                shortcut={isMac ? "⌘F" : "Ctrl F"}
                                keyShortcuts="Meta+F Control+F"
                                active={searching}
                                onClick={onOpenSearch}
                            >
                                <Search />
                            </SidebarAction>
                            <SidebarAction
                                label="Reveal library in Finder"
                                shortcut={isMac ? "⌘O" : "Ctrl O"}
                                keyShortcuts="Meta+O Control+O"
                                onClick={onRevealLibrary}
                            >
                                <FolderOpen />
                            </SidebarAction>
                            <SidebarAction
                                label="Add music"
                                shortcut={isMac ? "⌘A" : "Ctrl A"}
                                keyShortcuts="Meta+A Control+A"
                                accent
                                onClick={onAdd}
                            >
                                <Plus />
                            </SidebarAction>
                        </div>
                    </TooltipProvider>
                )}
            </div>
            <ScrollArea className="min-h-0 flex-1">
                <div className="p-4">
                    <SectionLabel>Library</SectionLabel>
                    <nav className="space-y-1">
                        <SideButton
                            label="All Tracks"
                            count={tracks.length}
                            selected={active(filter, "all")}
                            onClick={() => onFilter({ type: "all" })}
                        />
                        <SideButton
                            label="Unsorted Tracks"
                            count={unsortedCount}
                            selected={active(filter, "unsorted")}
                            onClick={() => onFilter({ type: "unsorted" })}
                        />
                        <SideButton
                            label="Recent Imports"
                            count={recentCount}
                            selected={active(filter, "recent")}
                            onClick={() => onFilter({ type: "recent" })}
                        />
                        {downloadCount > 0 && (
                            <SideButton
                                label="Downloads"
                                count={downloadCount}
                                live={downloadsActive}
                                selected={active(filter, "downloads")}
                                onClick={() => onFilter({ type: "downloads" })}
                            />
                        )}
                    </nav>
                    <SectionLabel className="mt-6">Album artists</SectionLabel>
                    <nav className="space-y-0.5 pb-4">
                        {artistAlbums.map(({ artist, albums }) => (
                            <ArtistAlbums
                                key={artist}
                                artist={artist}
                                albums={albums}
                                open={expandedArtists.has(artist)}
                                filter={filter}
                                onOpenChange={(open) =>
                                    setExpandedArtists((current) => {
                                        const next = new Set(current)
                                        if (open) next.add(artist)
                                        else next.delete(artist)
                                        return next
                                    })
                                }
                                onFilter={onFilter}
                            />
                        ))}
                    </nav>
                </div>
            </ScrollArea>
        </aside>
    )
}

function SidebarAction({
    label,
    shortcut,
    keyShortcuts,
    active,
    accent,
    onClick,
    children,
}: {
    label: string
    shortcut: string
    keyShortcuts: string
    active?: boolean
    accent?: boolean
    onClick: () => void
    children: React.ReactNode
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <button
                    type="button"
                    onClick={onClick}
                    aria-label={label}
                    aria-keyshortcuts={keyShortcuts}
                    aria-pressed={
                        label === "Search library" ? active : undefined
                    }
                    className={cn(
                        "flex items-center justify-center bg-slate-950 text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-200 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500/60 [&_svg]:h-4 [&_svg]:w-4",
                        active && "bg-slate-800 text-blue-400",
                        accent && "text-blue-400 hover:text-blue-300",
                    )}
                >
                    {children}
                </button>
            </TooltipTrigger>
            <TooltipContent
                side="top"
                sideOffset={10}
                className="flex items-center gap-3 bg-slate-900/95 backdrop-blur-sm"
            >
                <span>{label}</span>
                <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-400">
                    {shortcut}
                </kbd>
            </TooltipContent>
        </Tooltip>
    )
}

function SectionLabel({
    children,
    className,
}: {
    children: React.ReactNode
    className?: string
}) {
    return (
        <h3
            className={cn(
                "mb-2 px-2 text-xs font-medium text-slate-500",
                className,
            )}
        >
            {children}
        </h3>
    )
}

function SideButton({
    label,
    count,
    selected,
    live,
    onClick,
}: {
    label: string
    count?: number
    selected: boolean
    live?: boolean
    onClick: () => void
}) {
    return (
        <button
            onClick={onClick}
            className={cn(
                "flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-left text-sm text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200",
                selected && "bg-slate-800 text-slate-100 hover:text-white",
            )}
        >
            <span className="flex min-w-0 items-center gap-2">
                {live && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                )}
                <span className="truncate">{label}</span>
            </span>
            {count !== undefined && (
                <span className="font-mono text-xs text-slate-500">
                    {count}
                </span>
            )}
        </button>
    )
}

function ArtistAlbums({
    artist,
    albums,
    open,
    filter,
    onOpenChange,
    onFilter,
}: {
    artist: string
    albums: string[]
    open: boolean
    filter: LibraryFilter
    onOpenChange: (open: boolean) => void
    onFilter: (filter: LibraryFilter) => void
}) {
    const artistSelected = filter.type === "artist" && filter.value === artist
    const containsSelectedAlbum =
        filter.type === "album" && filter.albumArtist === artist

    return (
        <Collapsible open={open} onOpenChange={onOpenChange}>
            <div
                className={cn(
                    "flex h-8 items-center rounded-lg transition-colors hover:bg-slate-800",
                    artistSelected && "bg-slate-800 text-slate-100",
                    containsSelectedAlbum && "bg-slate-800/70",
                )}
            >
                <CollapsibleTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon"
                        className={cn(
                            "h-8 w-7 shrink-0 rounded-lg text-slate-500 hover:bg-transparent hover:text-slate-200",
                            artistSelected && "text-white hover:text-white",
                        )}
                        aria-label={`${open ? "Collapse" : "Expand"} ${artist}`}
                    >
                        <ChevronRight
                            className={cn(
                                "h-3.5 w-3.5 transition-transform",
                                open && "rotate-90",
                            )}
                        />
                    </Button>
                </CollapsibleTrigger>
                <button
                    className={cn(
                        "min-w-0 flex-1 truncate pr-2 text-left text-sm text-slate-400",
                        artistSelected && "text-slate-100",
                        containsSelectedAlbum && "text-slate-200",
                    )}
                    onClick={() => onFilter({ type: "artist", value: artist })}
                >
                    {artist}
                </button>
            </div>
            <CollapsibleContent className="ml-3 border-l border-slate-800 pb-1 pl-3 pt-1">
                {albums.map((album) => {
                    const selected =
                        filter.type === "album" &&
                        filter.albumArtist === artist &&
                        filter.album === album

                    return (
                        <button
                            key={album}
                            onClick={() =>
                                onFilter({
                                    type: "album",
                                    albumArtist: artist,
                                    album,
                                })
                            }
                            className={cn(
                                "flex h-8 w-full items-center truncate rounded-md px-2 text-left text-[13px] text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-200",
                                selected && "bg-slate-800 text-slate-100",
                            )}
                        >
                            {album}
                        </button>
                    )
                })}
            </CollapsibleContent>
        </Collapsible>
    )
}

function readExpandedArtists(): Set<string> {
    try {
        const stored =
            localStorage.getItem("pomelo.expandedAlbumArtists") ??
            localStorage.getItem("jukejamz.expandedAlbumArtists") ??
            "[]"

        return new Set(JSON.parse(stored) as string[])
    } catch {
        return new Set()
    }
}
