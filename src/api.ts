import { invoke } from "@tauri-apps/api/core"
import { open } from "@tauri-apps/plugin-dialog"
import { sampleTracks } from "./sampleData"
import type {
    ApplyMusicCleanupRequest,
    MusicCleanupHints,
    MusicCleanupPlan,
    Track,
    TrackUpdate,
    UrlIngestRequest,
    UrlInspection,
} from "./types"

const isTauri = () => "__TAURI_INTERNALS__" in window

let browserTracks = structuredClone(sampleTracks)

export async function listTracks(): Promise<Track[]> {
    if (!isTauri()) return structuredClone(browserTracks)
    return invoke<Track[]>("list_tracks")
}

export async function getTrackCover(trackId: number): Promise<string | null> {
    if (!isTauri())
        return (
            browserTracks.find((track) => track.id === trackId)?.coverDataUrl ??
            null
        )

    return invoke<string | null>("get_track_cover", { trackId })
}

export async function rescanLibrary(): Promise<Track[]> {
    if (!isTauri()) return structuredClone(browserTracks)
    return invoke<Track[]>("rescan_library")
}

export async function saveTrack(update: TrackUpdate): Promise<Track> {
    if (!isTauri()) {
        const index = browserTracks.findIndex((track) => track.id === update.id)

        if (index < 0) throw new Error("Track not found")

        browserTracks[index] = {
            ...browserTracks[index],
            ...update,
            updatedAt: Math.floor(Date.now() / 1000),
        }

        return structuredClone(browserTracks[index])
    }

    return invoke<Track>("save_track_tags", { update })
}

export async function deleteTrack(trackId: number): Promise<Track[]> {
    if (!isTauri()) {
        browserTracks = browserTracks.filter((track) => track.id !== trackId)
        return structuredClone(browserTracks)
    }

    return invoke<Track[]>("delete_track", { trackId })
}

export async function revealInFinder(path?: string): Promise<void> {
    if (!isTauri()) return
    await invoke("reveal_in_finder", { targetPath: path ?? null })
}

export async function revealIngestLog(): Promise<void> {
    if (!isTauri()) return
    await invoke("reveal_ingest_log")
}

export async function chooseAlbumCover(
    trackId: number,
): Promise<Track[] | null> {
    if (!isTauri()) return null

    const selected = await open({
        multiple: false,
        directory: false,
        filters: [
            {
                name: "Images",
                extensions: ["jpg", "jpeg", "png", "webp", "bmp", "tiff"],
            },
        ],
    })

    if (!selected || Array.isArray(selected)) return null

    return invoke<Track[]>("replace_album_cover", {
        trackId,
        imagePath: selected,
    })
}

export async function importLocalMusic(): Promise<Track[]> {
    if (!isTauri()) return structuredClone(browserTracks)

    const selected = await open({
        multiple: true,
        directory: false,
        filters: [
            {
                name: "Audio",
                extensions: ["mp3", "m4a", "flac", "wav", "ogg", "aac"],
            },
        ],
    })

    if (!selected) return []

    const paths = Array.isArray(selected) ? selected : [selected]

    return invoke<Track[]>("import_local_files", { paths })
}

export async function findMusicCleanupSuggestions(
    trackIds: number[],
    jobId: string,
    hints?: MusicCleanupHints,
): Promise<MusicCleanupPlan> {
    if (!isTauri()) {
        const selected = new Set(trackIds)

        return {
            suggestions: [],
            unmatched: browserTracks
                .filter((track) => selected.has(track.id))
                .map((track) => ({
                    trackId: track.id,
                    title: track.title,
                    artist: track.artist,
                    durationSecs: track.durationSecs,
                    reason: "MusicBrainz matching is available in the desktop app",
                })),
            warnings: [],
        }
    }

    return invoke<MusicCleanupPlan>("find_music_cleanup_suggestions", {
        trackIds,
        jobId,
        hints: hints ?? null,
    })
}

export async function cancelMusicCleanup(jobId: string): Promise<void> {
    if (!isTauri()) return
    await invoke("cancel_music_cleanup", { jobId })
}

export async function applyMusicCleanup(
    request: ApplyMusicCleanupRequest,
): Promise<Track[]> {
    if (!isTauri()) {
        for (const change of request.changes) {
            const index = browserTracks.findIndex(
                (track) => track.id === change.trackId,
            )

            if (index < 0) throw new Error("Track not found")

            browserTracks[index] = {
                ...browserTracks[index],
                title: change.title,
                artist: change.artist,
                albumArtist: change.albumArtist,
                album: change.album,
                trackNum: change.trackNum,
                updatedAt: Math.floor(Date.now() / 1000),
            }
        }

        return structuredClone(browserTracks)
    }

    return invoke<Track[]>("apply_music_cleanup", { request })
}

export async function inspectUrl(url: string): Promise<UrlInspection> {
    if (!url.trim()) throw new Error("Paste a URL first.")

    if (!isTauri()) {
        const parsed = new URL(url)
        const playlist = parsed.searchParams.has("list")

        return {
            kind: playlist ? "playlist" : "track",
            title: playlist ? "YouTube playlist" : undefined,
            entryCount: playlist ? 12 : undefined,
            canDownloadSingle: parsed.searchParams.has("v"),
        }
    }

    return invoke<UrlInspection>("inspect_url", { url })
}

export async function ingestUrl(request: UrlIngestRequest): Promise<Track[]> {
    if (!request.url.trim()) throw new Error("Paste a URL first.")

    if (!isTauri()) {
        await new Promise((resolve) => setTimeout(resolve, 900))
        return structuredClone(browserTracks)
    }

    return invoke<Track[]>("ingest_url", {
        url: request.url,
        playlist: request.playlist,
    })
}
