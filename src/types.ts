export type Track = {
  id: number;
  filePath: string;
  title: string;
  artist: string;
  albumArtist: string;
  album: string;
  trackNum: number | null;
  durationSecs: number;
  format: string;
  tags: string[];
  needsReview: boolean;
  updatedAt: number;
  coverDataUrl?: string | null;
};

export type TrackUpdate = Pick<
  Track,
  'id' | 'title' | 'artist' | 'albumArtist' | 'album' | 'trackNum' | 'tags' | 'needsReview'
>;

export type LibraryFilter =
  | { type: 'all' }
  | { type: 'review' }
  | { type: 'recent' }
  | { type: 'downloads' }
  | { type: 'artist'; value: string }
  | { type: 'tag'; value: string };

export type IngestProgress = {
  stage: string;
  message: string;
  percent: number | null;
};

export type DownloadJob = {
  id: string;
  source: string;
  status: 'preparing' | 'downloading';
  startedAt: number;
};
