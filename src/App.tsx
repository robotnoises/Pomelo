import { convertFileSrc } from "@tauri-apps/api/core"
import { useEffect, useMemo, useRef, useState } from "react"
import { AddMusicModal } from "./components/AddMusicModal"
import { Sidebar } from "./components/Sidebar"
import { SearchDialog } from "./components/SearchDialog"
import { Toolbar } from "./components/Toolbar"
import { TrackInspector } from "./components/TrackInspector"
import { TrackTable } from "./components/TrackTable"
import { TransportBar } from "./components/TransportBar"
import { DownloadsPane } from "./components/DownloadsPane"
import { DownloadToast } from "./components/DownloadToast"
import { AppToast, type ToastTone } from "./components/AppToast"
import {
    chooseAlbumCover,
    deleteTrack,
    getTrackCover,
    importLocalMusic,
    ingestUrl,
    listTracks,
    revealInFinder,
    revealIngestLog,
    saveTrack,
} from "./api"
import type {
    DownloadJob,
    LibraryFilter,
    Track,
    TrackUpdate,
    UrlIngestRequest,
} from "./types"

const coverKey = (track: Track) =>
    track.albumArtist.trim() && track.album !== "Unsorted Tracks"
        ? `album:${track.albumArtist}\u0000${track.album}`
        : `track:${track.id}`

export default function App() {
    const [tracks, setTracks] = useState<Track[]>([])
    const [selectedId, setSelectedId] = useState<number | null>(null)
    const [playingId, setPlayingId] = useState<number | null>(null)
    const [playing, setPlaying] = useState(false)
    const [elapsed, setElapsed] = useState(0)
    const [volume, setVolume] = useState(0.85)
    const [filter, setFilter] = useState<LibraryFilter>({ type: "all" })
    const [search, setSearch] = useState("")
    const [searchOpen, setSearchOpen] = useState(false)
    const [modalOpen, setModalOpen] = useState(false)
    const [importing, setImporting] = useState(false)
    const [saving, setSaving] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [toast, setToast] = useState<{
        message: string
        tone: ToastTone
        actionLabel?: string
        onAction?: () => void
    } | null>(null)
    const [downloads, setDownloads] = useState<DownloadJob[]>([])
    const [coverCache, setCoverCache] = useState<Record<string, string | null>>(
        {},
    )
    const requestedCovers = useRef(new Set<string>())
    const audioRef = useRef<HTMLAudioElement>(null)

    useEffect(() => {
        listTracks().then((items) => {
            setTracks(items)

            const initial = items.find((track) => track.id === 1) ?? items[0]

            setSelectedId(initial?.id ?? null)
            setPlayingId(initial?.id ?? null)
        })
    }, [])

    useEffect(() => {
        if (!toast) return

        const timer = setTimeout(() => setToast(null), 5000)

        return () => clearTimeout(timer)
    }, [toast])

    const showToast = (
        message: string,
        tone: ToastTone = "info",
        action?: { label: string; run: () => void },
    ) =>
        setToast({
            message,
            tone,
            actionLabel: action?.label,
            onAction: action?.run,
        })

    useEffect(() => {
        if (audioRef.current) audioRef.current.volume = volume
    }, [volume])

    useEffect(() => {
        if (filter.type === "downloads" && downloads.length === 0)
            setFilter({ type: "recent" })
    }, [downloads.length, filter.type])

    const selected = tracks.find((track) => track.id === selectedId) ?? null
    const current = tracks.find((track) => track.id === playingId) ?? null
    const selectedCover = selected ? coverCache[coverKey(selected)] : undefined
    const currentCover = current ? coverCache[coverKey(current)] : undefined
    const currentWithCover = useMemo(
        () => (current ? { ...current, coverDataUrl: currentCover } : null),
        [current, currentCover],
    )

    useEffect(() => {
        for (const track of [selected, current]) {
            if (!track) continue

            const key = coverKey(track)
            if (
                Object.prototype.hasOwnProperty.call(coverCache, key) ||
                requestedCovers.current.has(key)
            )
                continue

            requestedCovers.current.add(key)

            void getTrackCover(track.id)
                .then((cover) =>
                    setCoverCache((cached) => {
                        const next = { ...cached, [key]: cover }
                        const keys = Object.keys(next)

                        if (keys.length > 64) delete next[keys[0]]

                        return next
                    }),
                )
                .catch(() =>
                    setCoverCache((cached) => ({ ...cached, [key]: null })),
                )
                .finally(() => requestedCovers.current.delete(key))
        }
    }, [selected, current, coverCache])

    const filtered = useMemo(
        () =>
            tracks
                .filter((track) => {
                    if (
                        filter.type === "recent" &&
                        Date.now() / 1000 - track.updatedAt >= 86400 * 7
                    )
                        return false

                    if (
                        filter.type === "unsorted" &&
                        track.artist.trim() &&
                        track.albumArtist.trim()
                    )
                        return false

                    if (
                        filter.type === "artist" &&
                        track.albumArtist !== filter.value
                    )
                        return false

                    if (
                        filter.type === "album" &&
                        (track.albumArtist !== filter.albumArtist ||
                            track.album !== filter.album)
                    )
                        return false

                    if (
                        filter.type === "tag" &&
                        !track.tags.includes(filter.value)
                    )
                        return false

                    const haystack =
                        `${track.title} ${track.artist} ${track.album} ${track.albumArtist} ${track.tags.join(" ")}`.toLowerCase()

                    return haystack.includes(search.toLowerCase())
                })
                .sort((a, b) => {
                    if (filter.type === "recent")
                        return b.updatedAt - a.updatedAt

                    const artistOrder = a.albumArtist.localeCompare(
                        b.albumArtist,
                        undefined,
                        { sensitivity: "base" },
                    )

                    if (artistOrder) return artistOrder

                    const albumOrder = a.album.localeCompare(
                        b.album,
                        undefined,
                        { sensitivity: "base" },
                    )

                    if (albumOrder) return albumOrder

                    const trackOrder =
                        (a.trackNum ?? Number.MAX_SAFE_INTEGER) -
                        (b.trackNum ?? Number.MAX_SAFE_INTEGER)

                    return (
                        trackOrder ||
                        a.title.localeCompare(b.title, undefined, {
                            sensitivity: "base",
                        })
                    )
                }),
        [tracks, filter, search],
    )

    const playTrack = (track: Track) => {
        setPlayingId(track.id)
        setSelectedId(track.id)
        setElapsed(0)
        setPlaying(true)
        requestAnimationFrame(() =>
            audioRef.current?.play().catch(() => undefined),
        )
    }

    const togglePlay = () => {
        if (!current && selected) return playTrack(selected)
        if (!current) return

        if (playing) audioRef.current?.pause()
        else audioRef.current?.play().catch(() => undefined)

        setPlaying(!playing)
    }

    const stepTrack = (direction: number) => {
        if (!tracks.length) return

        const index = Math.max(
            0,
            tracks.findIndex((track) => track.id === playingId),
        )
        playTrack(tracks[(index + direction + tracks.length) % tracks.length])
    }

    useEffect(() => {
        const key = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement
            const modifier = event.metaKey || event.ctrlKey
            const editable =
                ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
                target.isContentEditable
            const pressed = event.key.toLowerCase()

            if (modifier && pressed === "f") {
                event.preventDefault()
                setSearchOpen(true)
                return
            }

            if (modifier && !editable && pressed === "o") {
                event.preventDefault()
                void handleRevealLibrary()
                return
            }

            if (modifier && !editable && pressed === "a") {
                event.preventDefault()
                setModalOpen(true)
                return
            }

            if (
                event.code === "Space" &&
                !["INPUT", "TEXTAREA", "BUTTON"].includes(target.tagName)
            ) {
                event.preventDefault()
                togglePlay()
            }
        }

        window.addEventListener("keydown", key)

        return () => window.removeEventListener("keydown", key)
    })

    const handleSave = async (update: TrackUpdate) => {
        setSaving(true)

        try {
            const saved = await saveTrack(update)

            setTracks((items) =>
                items.map((item) => (item.id === saved.id ? saved : item)),
            )
            showToast("Metadata saved and file organized", "success")
        } catch (error) {
            showToast(
                error instanceof Error
                    ? error.message
                    : "Could not save metadata",
                "error",
            )
        } finally {
            setSaving(false)
        }
    }

    const handleChooseCover = async (trackId: number) => {
        setSaving(true)

        try {
            const target = tracks.find((track) => track.id === trackId)
            const items = await chooseAlbumCover(trackId)

            if (items) {
                setTracks(items)
                if (target)
                    setCoverCache((cached) => {
                        const next = { ...cached }

                        delete next[coverKey(target)]

                        return next
                    })

                showToast("Cover updated", "success")
            }
        } catch (error) {
            showToast(
                error instanceof Error
                    ? error.message
                    : "Could not update cover",
                "error",
            )
        } finally {
            setSaving(false)
        }
    }

    const handleDelete = async (trackId: number) => {
        setDeleting(true)

        try {
            const deletedIndex = tracks.findIndex(
                (track) => track.id === trackId,
            )
            const target = tracks[deletedIndex]
            const items = await deleteTrack(trackId)

            setTracks(items)
            if (target)
                setCoverCache((cached) => {
                    const next = { ...cached }

                    delete next[coverKey(target)]

                    return next
                })

            setSelectedId(
                items[Math.min(Math.max(deletedIndex, 0), items.length - 1)]
                    ?.id ?? null,
            )

            if (playingId === trackId) {
                audioRef.current?.pause()
                setPlaying(false)
                setPlayingId(null)
                setElapsed(0)
            }

            showToast("Track deleted", "success")
        } catch (error) {
            showToast(
                error instanceof Error
                    ? error.message
                    : "Could not delete track",
                "error",
            )
        } finally {
            setDeleting(false)
        }
    }

    const handleUrl = async (request: UrlIngestRequest) => {
        if (!request.url.trim()) {
            showToast("Paste a URL first", "error")
            return
        }

        const id = crypto.randomUUID()
        const knownTrackIds = new Set(tracks.map((track) => track.id))

        setModalOpen(false)
        setDownloads((jobs) => [
            ...jobs,
            {
                id,
                source: request.url,
                status: "preparing",
                startedAt: Date.now(),
                title: request.title,
                playlist: request.playlist,
                entryCount: request.entryCount,
            },
        ])
        const stageTimer = window.setTimeout(
            () =>
                setDownloads((jobs) =>
                    jobs.map((job) =>
                        job.id === id && job.status === "preparing"
                            ? { ...job, status: "downloading" }
                            : job,
                    ),
                ),
            1200,
        )

        try {
            const items = await ingestUrl(request)
            const importedTracks = items
                .filter((track) => !knownTrackIds.has(track.id))
                .sort((a, b) => b.id - a.id)
            const imported = importedTracks[0]

            setTracks(items)
            setDownloads((jobs) =>
                jobs.map((job) =>
                    job.id === id
                        ? {
                              ...job,
                              status: "completed",
                              finishedAt: Date.now(),
                              title: request.playlist
                                  ? request.title
                                  : imported?.title,
                              artist: request.playlist
                                  ? undefined
                                  : imported?.artist,
                              album: request.playlist
                                  ? undefined
                                  : imported?.album,
                              importedCount: importedTracks.length,
                          }
                        : job,
                ),
            )

            window.setTimeout(
                () =>
                    setDownloads((jobs) => jobs.filter((job) => job.id !== id)),
                10_000,
            )

            showToast(
                request.playlist
                    ? `Added ${importedTracks.length} ${importedTracks.length === 1 ? "track" : "tracks"} from the playlist`
                    : imported
                      ? `Added “${imported.title}” to Recent Imports`
                      : "Download added to Recent Imports",
                "success",
                { label: "View", run: () => setFilter({ type: "recent" }) },
            )
        } catch (error) {
            const message =
                error instanceof Error ? error.message : "Download failed"

            setDownloads((jobs) =>
                jobs.map((job) =>
                    job.id === id
                        ? {
                              ...job,
                              status: "failed",
                              finishedAt: Date.now(),
                              error: message,
                          }
                        : job,
                ),
            )
            showToast(message, "error")
        } finally {
            window.clearTimeout(stageTimer)
        }
    }

    const handleLocal = async () => {
        setImporting(true)

        try {
            const items = await importLocalMusic()

            if (items.length) setTracks(items)

            setModalOpen(false)
            showToast("Music imported", "success")
        } catch (error) {
            showToast(
                error instanceof Error ? error.message : "Import failed",
                "error",
            )
        } finally {
            setImporting(false)
        }
    }

    const handleRevealLibrary = async () => {
        try {
            await revealInFinder()
        } catch (error) {
            showToast(
                error instanceof Error
                    ? error.message
                    : "Could not open the music folder",
                "error",
            )
        }
    }

    const audioSrc =
        current && "__TAURI_INTERNALS__" in window
            ? convertFileSrc(current.filePath)
            : undefined
    const filterLabel =
        filter.type === "all"
            ? "All Tracks"
            : filter.type === "recent"
              ? "Recent Imports"
              : filter.type === "unsorted"
                ? "Unsorted Tracks"
                : filter.type === "downloads"
                  ? "Downloads"
                  : filter.type === "album"
                    ? `${filter.albumArtist} / ${filter.album}`
                    : filter.value
    const trackListLabel = search.trim()
        ? `Search: “${search.trim()}”`
        : filterLabel
    const activeDownloadCount = downloads.filter(
        (job) => job.status === "preparing" || job.status === "downloading",
    ).length

    return (
        <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
            <Toolbar />
            <main className="flex min-h-0 flex-1 overflow-hidden">
                <Sidebar
                    tracks={tracks}
                    filter={filter}
                    downloadCount={downloads.length}
                    downloadsActive={activeDownloadCount > 0}
                    searching={Boolean(search.trim())}
                    onFilter={setFilter}
                    onOpenSearch={() => setSearchOpen(true)}
                    onAdd={() => setModalOpen(true)}
                    onRevealLibrary={handleRevealLibrary}
                />
                {filter.type === "downloads" ? (
                    <DownloadsPane
                        jobs={downloads}
                        onRevealLog={() => void revealIngestLog()}
                        onRetry={(job) => {
                            setDownloads((items) =>
                                items.filter((item) => item.id !== job.id),
                            )
                            void handleUrl({
                                url: job.source,
                                playlist: Boolean(job.playlist),
                                title: job.title,
                                entryCount: job.entryCount,
                            })
                        }}
                        onDismiss={(id) =>
                            setDownloads((jobs) =>
                                jobs.filter((job) => job.id !== id),
                            )
                        }
                    />
                ) : (
                    <TrackTable
                        tracks={filtered}
                        filterLabel={trackListLabel}
                        selectedId={selectedId}
                        playingId={playingId}
                        isPlaying={playing}
                        onSelect={(track) => setSelectedId(track.id)}
                        onPlay={playTrack}
                    />
                )}
                <TrackInspector
                    track={selected}
                    coverDataUrl={selectedCover}
                    saving={saving}
                    deleting={deleting}
                    onSave={handleSave}
                    onChooseCover={handleChooseCover}
                    onDelete={handleDelete}
                    onReveal={revealInFinder}
                />
            </main>
            <TransportBar
                track={currentWithCover}
                playing={playing}
                elapsed={elapsed}
                volume={volume}
                onToggle={togglePlay}
                onPrev={() => stepTrack(-1)}
                onNext={() => stepTrack(1)}
                onSeek={(value) => {
                    setElapsed(value)
                    if (audioRef.current) audioRef.current.currentTime = value
                }}
                onVolume={setVolume}
            />
            <audio
                ref={audioRef}
                src={audioSrc}
                onTimeUpdate={(event) =>
                    setElapsed(event.currentTarget.currentTime)
                }
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => stepTrack(1)}
            />
            <SearchDialog
                open={searchOpen}
                value={search}
                onOpenChange={setSearchOpen}
                onChange={setSearch}
            />
            <AddMusicModal
                open={modalOpen}
                importing={importing}
                onOpenChange={setModalOpen}
                onUrl={handleUrl}
                onLocal={handleLocal}
            />
            <div className="fixed bottom-20 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
                <DownloadToast
                    jobs={downloads}
                    onOpen={() => setFilter({ type: "downloads" })}
                />
                {toast && (
                    <AppToast
                        message={toast.message}
                        tone={toast.tone}
                        actionLabel={toast.actionLabel}
                        onAction={
                            toast.onAction
                                ? () => {
                                      toast.onAction?.()
                                      setToast(null)
                                  }
                                : undefined
                        }
                        onDismiss={() => setToast(null)}
                    />
                )}
            </div>
        </div>
    )
}
