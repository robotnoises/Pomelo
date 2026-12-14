export type Track = {
    id: number
    filePath: string
    title: string
    artist: string
    albumArtist: string
    album: string
    trackNum: number | null
    durationSecs: number
    format: string
    tags: string[]
    importedAt: number
    updatedAt: number
    coverDataUrl?: string | null
}

export type TrackUpdate = Pick<
    Track,
    "id" | "title" | "artist" | "albumArtist" | "album" | "trackNum" | "tags"
>

export type LibraryFilter =
    | { type: "all" }
    | { type: "recent" }
    | { type: "unsorted" }
    | { type: "downloads" }
    | { type: "artist"; value: string }
    | { type: "album"; albumArtist: string; album: string }
    | { type: "tag"; value: string }

export type IngestProgress = {
    stage: string
    message: string
    percent: number | null
}

export type UrlInspection = {
    kind: "track" | "playlist"
    title?: string
    entryCount?: number
    canDownloadSingle: boolean
}

export type UrlIngestRequest = {
    url: string
    playlist: boolean
    title?: string
    entryCount?: number
}

export type SuggestedMetadata = {
    title: string
    artist: string
    albumArtist: string
    album: string
    trackNum: number | null
}

export type ReleaseAlternative = {
    releaseId: string
    album: string
    albumArtist: string
    release: string
    score: number
}

export type MusicCleanupTrackSuggestion = {
    trackId: number
    expectedUpdatedAt: number
    recordingId: string
    releaseTrackId: string
    releaseId: string
    releaseGroupId: string
    before: SuggestedMetadata
    suggested: SuggestedMetadata
    score: number
    alternatives: ReleaseAlternative[]
}

export type MusicCleanupAlbumReleaseAlternative = {
    releaseId: string
    release: string
    matchedTrackCount: number
    averageScore: number
}

export type MusicCleanupAlbumSuggestion = {
    releaseId: string
    releaseGroupId: string
    album: string
    albumArtist: string
    release: string
    sourceUrl: string
    artworkUrl: string | null
    libraryMatchCount: number
    confidence: "strong" | "likely"
    alternatives: MusicCleanupAlbumReleaseAlternative[]
    tracks: MusicCleanupTrackSuggestion[]
}

export type MusicCleanupUnmatchedTrack = {
    trackId: number
    title: string
    artist: string
    durationSecs: number
    reason: string
}

export type MusicCleanupHints = {
    albumArtist: string
    album: string
    releaseUrl: string
}

export type MusicCleanupProgress = {
    jobId: string
    stage: string
    message: string
    completed: number
    total: number
}

export type MusicCleanupPlan = {
    suggestions: MusicCleanupAlbumSuggestion[]
    unmatched: MusicCleanupUnmatchedTrack[]
    warnings: string[]
}

export type MusicCleanupTrackChange = SuggestedMetadata & {
    trackId: number
    expectedUpdatedAt: number
    recordingId?: string
    releaseTrackId?: string
    releaseId?: string
    releaseGroupId?: string
}

export type MusicCleanupArtworkChange = {
    trackId: number
    artworkUrl: string
}

export type ApplyMusicCleanupRequest = {
    changes: MusicCleanupTrackChange[]
    artwork: MusicCleanupArtworkChange[]
}

export type ApplyMusicCleanupResult = {
    tracks: Track[]
    warnings: string[]
}

export type DownloadJob = {
    id: string
    source: string
    status: "preparing" | "downloading" | "completed" | "failed"
    startedAt: number
    finishedAt?: number
    error?: string
    title?: string
    artist?: string
    album?: string
    playlist?: boolean
    entryCount?: number
    importedCount?: number
}
