import { convertFileSrc } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"
import { useEffect, useMemo, useRef, useState } from "react"
import { AddMusicModal } from "./components/AddMusicModal"
import { Sidebar } from "./components/Sidebar"
import { SearchDialog } from "./components/SearchDialog"
import { Toolbar } from "./components/Toolbar"
import { TrackInspector } from "./components/TrackInspector"
import { TrackTable } from "./components/TrackTable"
import { TransportBar } from "./components/TransportBar"
import { DownloadsPane } from "./components/DownloadsPane"
import {
    CleanupConfirmationDialog,
    CleanupProgressDialog,
    FinalReviewDialog,
    SuggestionReviewDialog,
    UnmatchedTracksDialog,
    type BulkCleanupEdit,
    type CleanupHintSuggestion,
    type CleanupSuggestion,
} from "./components/MusicCleanup"
import { DownloadToast } from "./components/DownloadToast"
import { AppToast, type ToastTone } from "./components/AppToast"
import type { PomeloApi } from "./api"
import type {
    DownloadJob,
    LibraryFilter,
    MusicCleanupHints,
    MusicCleanupPlan,
    MusicCleanupProgress,
    MusicCleanupTrackChange,
    Track,
    TrackUpdate,
    UrlIngestRequest,
} from "./types"

const coverKey = (track: Track) =>
    track.albumArtist.trim() && track.album !== "Unsorted Tracks"
        ? `album:${track.albumArtist}\u0000${track.album}`
        : `track:${track.id}`

const inferCleanupHints = (tracks: Track[]): CleanupHintSuggestion | null => {
    const pairs = new Map<string, CleanupHintSuggestion>()

    for (const track of tracks) {
        const albumArtist = track.albumArtist.trim()
        const album = track.album.trim()

        if (
            !albumArtist ||
            !album ||
            album.toLowerCase() === "unsorted tracks" ||
            album.toLowerCase() === "unknown album"
        )
            continue

        const key = `${albumArtist.toLowerCase()}\u0000${album.toLowerCase()}`
        const existing = pairs.get(key)

        if (existing) existing.supportCount += 1
        else pairs.set(key, { albumArtist, album, supportCount: 1 })
    }

    const ranked = [...pairs.values()].sort(
        (left, right) => right.supportCount - left.supportCount,
    )
    const best = ranked[0]

    if (
        !best ||
        best.supportCount * 2 < tracks.length ||
        best.supportCount === ranked[1]?.supportCount
    )
        return null

    return best
}

type Props = {
    api: PomeloApi
}

export default function App({ api }: Props) {
    const [tracks, setTracks] = useState<Track[]>([])
    const [selectedId, setSelectedId] = useState<number | null>(null)
    const [selectedTrackIds, setSelectedTrackIds] = useState<Set<number>>(
        new Set(),
    )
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
    const [cleanupStep, setCleanupStep] = useState<
        "closed" | "confirm" | "matching" | "review" | "final"
    >("closed")
    const [cleanupScope, setCleanupScope] = useState<Track[]>([])
    const [cleanupScopeLabel, setCleanupScopeLabel] = useState("")
    const [cleanupPlan, setCleanupPlan] = useState<MusicCleanupPlan | null>(
        null,
    )
    const [cleanupHints, setCleanupHints] = useState<MusicCleanupHints | null>(
        null,
    )
    const [cleanupIndex, setCleanupIndex] = useState(0)
    const [cleanupDecisions, setCleanupDecisions] = useState<
        Record<string, "accepted" | "skipped">
    >({})
    const [excludedCleanupTrackIds, setExcludedCleanupTrackIds] = useState(
        new Set<number>(),
    )
    const [bulkCleanupEdit, setBulkCleanupEdit] =
        useState<BulkCleanupEdit | null>(null)
    const [applyingCleanup, setApplyingCleanup] = useState(false)
    const [cleanupProgress, setCleanupProgress] = useState({
        message: "Preparing selected tracks…",
        completed: 0,
        total: 0,
    })
    const cleanupRequest = useRef(0)
    const cleanupJobId = useRef<string | null>(null)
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
        api.listTracks().then((items) => {
            setTracks(items)

            const initial = items.find((track) => track.id === 1) ?? items[0]

            setSelectedId(initial?.id ?? null)
            setPlayingId(initial?.id ?? null)
        })
    }, [api])

    useEffect(() => {
        if (!("__TAURI_INTERNALS__" in window)) return

        let unlisten: (() => void) | undefined

        void listen<MusicCleanupProgress>(
            "music-cleanup-progress",
            ({ payload }) => {
                if (payload.jobId !== cleanupJobId.current) return

                setCleanupProgress({
                    message: payload.message,
                    completed: payload.completed,
                    total: payload.total,
                })
            },
        ).then((stop) => {
            unlisten = stop
        })

        return () => unlisten?.()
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

    useEffect(() => {
        setSelectedTrackIds(new Set())
    }, [filter, search])

    useEffect(() => {
        const available = new Set(tracks.map((track) => track.id))

        setSelectedTrackIds(
            (selectedIds) =>
                new Set([...selectedIds].filter((id) => available.has(id))),
        )
    }, [tracks])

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

            void api
                .getTrackCover(track.id)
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
    }, [api, selected, current, coverCache])

    const filtered = useMemo(
        () =>
            tracks
                .filter((track) => {
                    if (
                        filter.type === "recent" &&
                        Date.now() / 1000 - track.importedAt >= 86400 * 7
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
                        return b.importedAt - a.importedAt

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

    const inspectedTrack =
        filter.type !== "downloads" &&
        selected &&
        filtered.some((track) => track.id === selected.id)
            ? selected
            : null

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
            const saved = await api.saveTrack(update)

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
            const items = await api.chooseAlbumCover(trackId)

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
            const items = await api.deleteTrack(trackId)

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
            const items = await api.ingestUrl(request)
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
            const items = await api.importLocalMusic()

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
            await api.revealInFinder()
        } catch (error) {
            showToast(
                error instanceof Error
                    ? error.message
                    : "Could not open the music folder",
                "error",
            )
        }
    }

    const closeCleanup = () => {
        cleanupRequest.current += 1
        if (cleanupJobId.current) {
            void api.cancelMusicCleanup(cleanupJobId.current)
            cleanupJobId.current = null
        }
        setCleanupStep("closed")
        setCleanupPlan(null)
        setCleanupHints(null)
        setCleanupScope([])
        setCleanupScopeLabel("")
        setCleanupIndex(0)
        setCleanupDecisions({})
        setExcludedCleanupTrackIds(new Set())
        setBulkCleanupEdit(null)
        setApplyingCleanup(false)
        setCleanupProgress({
            message: "Preparing selected tracks…",
            completed: 0,
            total: 0,
        })
    }

    const openCleanup = () => {
        const scope = filtered.filter((track) => selectedTrackIds.has(track.id))

        if (scope.length === 0) return

        setCleanupScope(structuredClone(scope))
        setCleanupScopeLabel(`Selected from ${trackListLabel}`)
        setCleanupPlan(null)
        setCleanupHints(null)
        setCleanupIndex(0)
        setCleanupDecisions({})
        setExcludedCleanupTrackIds(new Set())
        setBulkCleanupEdit(null)
        setCleanupStep("confirm")
    }

    const findCleanupSuggestions = async (hints: MusicCleanupHints) => {
        const requestId = cleanupRequest.current + 1
        const jobId = crypto.randomUUID()
        cleanupRequest.current = requestId
        cleanupJobId.current = jobId
        setCleanupHints(hints)
        setCleanupProgress({
            message: "Preparing selected tracks…",
            completed: 0,
            total: cleanupScope.length,
        })
        setCleanupDecisions({})
        setExcludedCleanupTrackIds(new Set())
        setBulkCleanupEdit(null)
        setCleanupStep("matching")

        try {
            const plan = await api.findMusicCleanupSuggestions(
                cleanupScope.map((track) => track.id),
                jobId,
                hints,
            )

            if (cleanupJobId.current === jobId) cleanupJobId.current = null

            if (cleanupRequest.current !== requestId) return

            const slideCount =
                plan.suggestions.length + (plan.unmatched.length > 0 ? 1 : 0)

            if (slideCount === 0) {
                closeCleanup()
                showToast("No metadata suggestions found", "info")
                return
            }

            setCleanupPlan(plan)
            setCleanupIndex(0)
            setCleanupStep("review")

            if (plan.warnings.length > 0) {
                showToast(plan.warnings[0], "info")
            }
        } catch (error) {
            if (cleanupRequest.current !== requestId) return

            if (cleanupJobId.current === jobId) cleanupJobId.current = null
            closeCleanup()
            showToast(
                error instanceof Error
                    ? error.message
                    : "Could not find metadata suggestions",
                "error",
            )
        }
    }

    const applyCleanup = async () => {
        if (!cleanupPlan) return

        const accepted = cleanupPlan.suggestions.filter(
            (suggestion) =>
                cleanupDecisions[suggestion.releaseId] === "accepted" &&
                suggestion.tracks.some(
                    (track) => !excludedCleanupTrackIds.has(track.trackId),
                ),
        )
        const changes: MusicCleanupTrackChange[] = accepted.flatMap(
            (suggestion) =>
                suggestion.tracks
                    .filter(
                        (track) => !excludedCleanupTrackIds.has(track.trackId),
                    )
                    .map((track) => ({
                        trackId: track.trackId,
                        expectedUpdatedAt: track.expectedUpdatedAt,
                        recordingId: track.recordingId,
                        releaseTrackId: track.releaseTrackId,
                        releaseId: track.releaseId,
                        releaseGroupId: track.releaseGroupId,
                        ...track.suggested,
                    })),
        )

        if (bulkCleanupEdit) {
            for (const trackId of bulkCleanupEdit.trackIds) {
                const track = cleanupScope.find((item) => item.id === trackId)

                if (!track) continue

                changes.push({
                    trackId,
                    expectedUpdatedAt: track.updatedAt,
                    title: track.title,
                    artist: track.artist,
                    albumArtist: bulkCleanupEdit.albumArtist,
                    album: bulkCleanupEdit.album,
                    trackNum: track.trackNum,
                })
            }
        }

        const artworkByAlbum = new Map<
            string,
            { trackId: number; artworkUrl: string }
        >()

        for (const suggestion of accepted) {
            const trackId = suggestion.tracks.find(
                (track) => !excludedCleanupTrackIds.has(track.trackId),
            )?.trackId

            if (suggestion.artworkUrl && trackId) {
                const key = `${suggestion.albumArtist}\u0000${suggestion.album}`
                if (!artworkByAlbum.has(key)) {
                    artworkByAlbum.set(key, {
                        trackId,
                        artworkUrl: suggestion.artworkUrl,
                    })
                }
            }
        }

        const artwork = [...artworkByAlbum.values()]

        setApplyingCleanup(true)

        try {
            const result = await api.applyMusicCleanup({ changes, artwork })

            setTracks(result.tracks)
            setSelectedTrackIds(new Set())
            setCoverCache({})
            requestedCovers.current.clear()
            closeCleanup()
            const updatedMessage = `Updated ${changes.length} ${changes.length === 1 ? "track" : "tracks"}`
            showToast(
                result.warnings.length > 0
                    ? `${updatedMessage}. ${result.warnings[0]}`
                    : updatedMessage,
                result.warnings.length > 0 ? "info" : "success",
            )
        } catch (error) {
            setApplyingCleanup(false)
            showToast(
                error instanceof Error
                    ? error.message
                    : typeof error === "string"
                      ? error
                      : "Could not apply metadata changes",
                "error",
            )
        }
    }

    const cleanupHintSuggestion = useMemo(
        () => inferCleanupHints(cleanupScope),
        [cleanupScope],
    )
    const cleanupSlideCount = cleanupPlan
        ? cleanupPlan.suggestions.length +
          (cleanupPlan.unmatched.length > 0 ? 1 : 0)
        : 0
    const activeCleanupSuggestion =
        cleanupPlan && cleanupIndex < cleanupPlan.suggestions.length
            ? cleanupPlan.suggestions[cleanupIndex]
            : null
    const cleanupSuggestion: CleanupSuggestion | null = activeCleanupSuggestion
        ? {
              album: activeCleanupSuggestion.album,
              albumArtist: activeCleanupSuggestion.albumArtist,
              release: activeCleanupSuggestion.release,
              sourceUrl: activeCleanupSuggestion.sourceUrl,
              artworkUrl: activeCleanupSuggestion.artworkUrl,
              libraryMatchCount: activeCleanupSuggestion.libraryMatchCount,
              confidence:
                  activeCleanupSuggestion.confidence === "strong"
                      ? "Strong match"
                      : "Likely match",
              alternatives: activeCleanupSuggestion.alternatives,
              tracks: activeCleanupSuggestion.tracks.map((track) => ({
                  id: track.trackId,
                  beforeTitle: track.before.title,
                  title: track.suggested.title,
                  artist: track.suggested.artist,
                  trackNumber: track.suggested.trackNum,
              })),
          }
        : null
    const acceptedCleanupSuggestions = cleanupPlan
        ? cleanupPlan.suggestions.filter(
              (suggestion) =>
                  cleanupDecisions[suggestion.releaseId] === "accepted" &&
                  suggestion.tracks.some(
                      (track) => !excludedCleanupTrackIds.has(track.trackId),
                  ),
          )
        : []
    const acceptedCleanupTrackIds = new Set([
        ...acceptedCleanupSuggestions.flatMap((suggestion) =>
            suggestion.tracks
                .filter((track) => !excludedCleanupTrackIds.has(track.trackId))
                .map((track) => track.trackId),
        ),
        ...(bulkCleanupEdit?.trackIds ?? []),
    ])
    const acceptedCleanupArtworkCount = new Set(
        acceptedCleanupSuggestions
            .filter((suggestion) => Boolean(suggestion.artworkUrl))
            .map(
                (suggestion) =>
                    `${suggestion.albumArtist}\u0000${suggestion.album}`,
            ),
    ).size
    const acceptedCleanupGroupCount =
        acceptedCleanupSuggestions.length + (bulkCleanupEdit ? 1 : 0)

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
                        onRevealLog={() => void api.revealIngestLog()}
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
                        selectedTrackIds={selectedTrackIds}
                        playingId={playingId}
                        isPlaying={playing}
                        onSelect={(track) => setSelectedId(track.id)}
                        onSelectionChange={(trackIds) =>
                            setSelectedTrackIds(new Set(trackIds))
                        }
                        onPlay={playTrack}
                        onCleanup={openCleanup}
                    />
                )}
                <TrackInspector
                    track={inspectedTrack}
                    coverDataUrl={inspectedTrack ? selectedCover : undefined}
                    saving={saving}
                    deleting={deleting}
                    onSave={handleSave}
                    onChooseCover={handleChooseCover}
                    onDelete={handleDelete}
                    onReveal={(path) => api.revealInFinder(path)}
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
                onInspectUrl={(url) => api.inspectUrl(url)}
                onUrl={handleUrl}
                onLocal={handleLocal}
            />
            <CleanupConfirmationDialog
                open={cleanupStep === "confirm"}
                scopeLabel={cleanupScopeLabel}
                trackCount={cleanupScope.length}
                initialHints={cleanupHintSuggestion}
                onOpenChange={(open) => {
                    if (!open) closeCleanup()
                }}
                onConfirm={(hints) => void findCleanupSuggestions(hints)}
            />
            <CleanupProgressDialog
                open={cleanupStep === "matching"}
                scopeLabel={cleanupScopeLabel}
                currentTrack={cleanupProgress.message}
                completed={cleanupProgress.completed}
                totalTracks={cleanupProgress.total}
                onOpenChange={(open) => {
                    if (!open) closeCleanup()
                }}
                onCancel={closeCleanup}
            />
            {cleanupSuggestion && activeCleanupSuggestion && (
                <SuggestionReviewDialog
                    open={cleanupStep === "review"}
                    suggestion={cleanupSuggestion}
                    position={cleanupIndex + 1}
                    total={cleanupSlideCount}
                    decision={
                        cleanupDecisions[activeCleanupSuggestion.releaseId]
                    }
                    onOpenChange={(open) => {
                        if (!open) closeCleanup()
                    }}
                    onPrevious={() =>
                        setCleanupIndex((index) => Math.max(0, index - 1))
                    }
                    onNext={() =>
                        setCleanupIndex((index) =>
                            Math.min(cleanupSlideCount - 1, index + 1),
                        )
                    }
                    onAccept={() =>
                        setCleanupDecisions((decisions) => ({
                            ...decisions,
                            [activeCleanupSuggestion.releaseId]: "accepted",
                        }))
                    }
                    onSkip={() =>
                        setCleanupDecisions((decisions) => ({
                            ...decisions,
                            [activeCleanupSuggestion.releaseId]: "skipped",
                        }))
                    }
                    onReview={() => setCleanupStep("final")}
                    excludedTrackIds={excludedCleanupTrackIds}
                    onToggleTrack={(trackId) =>
                        setExcludedCleanupTrackIds((excluded) => {
                            const next = new Set(excluded)

                            if (next.has(trackId)) next.delete(trackId)
                            else next.add(trackId)

                            return next
                        })
                    }
                    onChooseRelease={(releaseId) => {
                        if (!cleanupHints) return

                        void findCleanupSuggestions({
                            ...cleanupHints,
                            releaseUrl: releaseId,
                        })
                    }}
                />
            )}
            {cleanupPlan &&
                cleanupPlan.unmatched.length > 0 &&
                cleanupIndex === cleanupPlan.suggestions.length && (
                    <UnmatchedTracksDialog
                        open={cleanupStep === "review"}
                        tracks={cleanupPlan.unmatched.map((track) => ({
                            id: track.trackId,
                            title: track.title,
                            artist: track.artist,
                            duration: `${Math.floor(track.durationSecs / 60)}:${String(track.durationSecs % 60).padStart(2, "0")}`,
                        }))}
                        position={cleanupIndex + 1}
                        total={cleanupSlideCount}
                        value={bulkCleanupEdit ?? undefined}
                        onOpenChange={(open) => {
                            if (!open) closeCleanup()
                        }}
                        onPrevious={() =>
                            setCleanupIndex((index) => Math.max(0, index - 1))
                        }
                        onAccept={setBulkCleanupEdit}
                        onSkip={() => setBulkCleanupEdit(null)}
                        onReview={() => setCleanupStep("final")}
                    />
                )}
            <FinalReviewDialog
                open={cleanupStep === "final"}
                changeGroups={acceptedCleanupGroupCount}
                trackCount={acceptedCleanupTrackIds.size}
                artworkCount={acceptedCleanupArtworkCount}
                applying={applyingCleanup}
                onOpenChange={(open) => {
                    if (!open && !applyingCleanup) closeCleanup()
                }}
                onBack={() => setCleanupStep("review")}
                onApply={() => void applyCleanup()}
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
