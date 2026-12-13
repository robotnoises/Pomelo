import { invoke } from "@tauri-apps/api/core"
import { open } from "@tauri-apps/plugin-dialog"
import { sampleTracks } from "./sampleData"
import type {
    ApplyMusicCleanupRequest,
    ApplyMusicCleanupResult,
    MusicCleanupHints,
    MusicCleanupPlan,
    Track,
    TrackUpdate,
    UrlIngestRequest,
    UrlInspection,
} from "./types"

export interface PomeloApi {
    listTracks(): Promise<Track[]>
    getTrackCover(trackId: number): Promise<string | null>
    rescanLibrary(): Promise<Track[]>
    saveTrack(update: TrackUpdate): Promise<Track>
    deleteTrack(trackId: number): Promise<Track[]>
    revealInFinder(path?: string): Promise<void>
    revealIngestLog(): Promise<void>
    chooseAlbumCover(trackId: number): Promise<Track[] | null>
    importLocalMusic(): Promise<Track[]>
    findMusicCleanupSuggestions(
        trackIds: number[],
        jobId: string,
        hints?: MusicCleanupHints,
    ): Promise<MusicCleanupPlan>
    cancelMusicCleanup(jobId: string): Promise<void>
    applyMusicCleanup(
        request: ApplyMusicCleanupRequest,
    ): Promise<ApplyMusicCleanupResult>
    inspectUrl(url: string): Promise<UrlInspection>
    ingestUrl(request: UrlIngestRequest): Promise<Track[]>
}

export class TauriPomeloApi implements PomeloApi {
    listTracks(): Promise<Track[]> {
        return invoke<Track[]>("list_tracks")
    }

    getTrackCover(trackId: number): Promise<string | null> {
        return invoke<string | null>("get_track_cover", { trackId })
    }

    rescanLibrary(): Promise<Track[]> {
        return invoke<Track[]>("rescan_library")
    }

    saveTrack(update: TrackUpdate): Promise<Track> {
        return invoke<Track>("save_track_tags", { update })
    }

    deleteTrack(trackId: number): Promise<Track[]> {
        return invoke<Track[]>("delete_track", { trackId })
    }

    async revealInFinder(path?: string): Promise<void> {
        await invoke("reveal_in_finder", { targetPath: path ?? null })
    }

    async revealIngestLog(): Promise<void> {
        await invoke("reveal_ingest_log")
    }

    async chooseAlbumCover(trackId: number): Promise<Track[] | null> {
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

    async importLocalMusic(): Promise<Track[]> {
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

    findMusicCleanupSuggestions(
        trackIds: number[],
        jobId: string,
        hints?: MusicCleanupHints,
    ): Promise<MusicCleanupPlan> {
        return invoke<MusicCleanupPlan>("find_music_cleanup_suggestions", {
            trackIds,
            jobId,
            hints: hints ?? null,
        })
    }

    async cancelMusicCleanup(jobId: string): Promise<void> {
        await invoke("cancel_music_cleanup", { jobId })
    }

    applyMusicCleanup(
        request: ApplyMusicCleanupRequest,
    ): Promise<ApplyMusicCleanupResult> {
        return invoke<ApplyMusicCleanupResult>("apply_music_cleanup", {
            request,
        })
    }

    inspectUrl(url: string): Promise<UrlInspection> {
        if (!url.trim()) return Promise.reject(new Error("Paste a URL first."))

        return invoke<UrlInspection>("inspect_url", { url })
    }

    ingestUrl(request: UrlIngestRequest): Promise<Track[]> {
        if (!request.url.trim())
            return Promise.reject(new Error("Paste a URL first."))

        return invoke<Track[]>("ingest_url", {
            url: request.url,
            playlist: request.playlist,
        })
    }
}

export class InMemoryPomeloApi implements PomeloApi {
    private tracks: Track[]

    constructor(tracks: Track[] = sampleTracks) {
        this.tracks = structuredClone(tracks)
    }

    async listTracks(): Promise<Track[]> {
        return this.snapshot()
    }

    async getTrackCover(trackId: number): Promise<string | null> {
        return (
            this.tracks.find((track) => track.id === trackId)?.coverDataUrl ??
            null
        )
    }

    async rescanLibrary(): Promise<Track[]> {
        return this.snapshot()
    }

    async saveTrack(update: TrackUpdate): Promise<Track> {
        const index = this.tracks.findIndex((track) => track.id === update.id)

        if (index < 0) throw new Error("Track not found")

        this.tracks[index] = {
            ...this.tracks[index],
            ...update,
            updatedAt: Math.floor(Date.now() / 1000),
        }

        return structuredClone(this.tracks[index])
    }

    async deleteTrack(trackId: number): Promise<Track[]> {
        this.tracks = this.tracks.filter((track) => track.id !== trackId)

        return this.snapshot()
    }

    async revealInFinder(_path?: string): Promise<void> {}

    async revealIngestLog(): Promise<void> {}

    async chooseAlbumCover(_trackId: number): Promise<Track[] | null> {
        return null
    }

    async importLocalMusic(): Promise<Track[]> {
        return this.snapshot()
    }

    async findMusicCleanupSuggestions(
        trackIds: number[],
        _jobId: string,
        _hints?: MusicCleanupHints,
    ): Promise<MusicCleanupPlan> {
        const selected = new Set(trackIds)

        return {
            suggestions: [],
            unmatched: this.tracks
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

    async cancelMusicCleanup(_jobId: string): Promise<void> {}

    async applyMusicCleanup(
        request: ApplyMusicCleanupRequest,
    ): Promise<ApplyMusicCleanupResult> {
        for (const change of request.changes) {
            const index = this.tracks.findIndex(
                (track) => track.id === change.trackId,
            )

            if (index < 0) throw new Error("Track not found")

            this.tracks[index] = {
                ...this.tracks[index],
                title: change.title,
                artist: change.artist,
                albumArtist: change.albumArtist,
                album: change.album,
                trackNum: change.trackNum,
                updatedAt: Math.floor(Date.now() / 1000),
            }
        }

        return { tracks: this.snapshot(), warnings: [] }
    }

    async inspectUrl(url: string): Promise<UrlInspection> {
        if (!url.trim()) throw new Error("Paste a URL first.")

        const parsed = new URL(url)
        const playlist = parsed.searchParams.has("list")

        return {
            kind: playlist ? "playlist" : "track",
            title: playlist ? "YouTube playlist" : undefined,
            entryCount: playlist ? 12 : undefined,
            canDownloadSingle: parsed.searchParams.has("v"),
        }
    }

    async ingestUrl(request: UrlIngestRequest): Promise<Track[]> {
        if (!request.url.trim()) throw new Error("Paste a URL first.")

        await new Promise((resolve) => setTimeout(resolve, 900))

        return this.snapshot()
    }

    private snapshot(): Track[] {
        return structuredClone(this.tracks)
    }
}
