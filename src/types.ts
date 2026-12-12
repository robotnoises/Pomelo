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
