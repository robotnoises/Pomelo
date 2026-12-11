import type { Track } from './types';

const root = '/Users/you/Music/JukeJamz';
const now = Math.floor(Date.now() / 1000);

export const sampleTracks: Track[] = [
  {
    id: 1, filePath: `${root}/Disney/Frozen/01 - Let It Go.mp3`, title: 'Let It Go',
    artist: 'Idina Menzel', albumArtist: 'Disney', album: 'Frozen', trackNum: 1,
    durationSecs: 224, format: 'MP3', tags: ['kids', 'soundtrack'], needsReview: false, updatedAt: now - 86400 * 12,
  },
  {
    id: 2, filePath: `${root}/Disney/Moana/01 - How Far I’ll Go.m4a`, title: 'How Far I’ll Go',
    artist: 'Auliʻi Cravalho', albumArtist: 'Disney', album: 'Moana', trackNum: 1,
    durationSecs: 163, format: 'M4A', tags: ['kids', 'soundtrack', 'favorites'], needsReview: false, updatedAt: now - 86400 * 4,
  },
  {
    id: 3, filePath: `${root}/Danny Go!/Kids Dance Party/01 - The Floor Is Lava!.mp3`, title: 'The Floor Is Lava!',
    artist: 'Danny Go!', albumArtist: 'Danny Go!', album: 'Kids Dance Party', trackNum: 1,
    durationSecs: 192, format: 'MP3', tags: ['dance', 'kids'], needsReview: false, updatedAt: now - 3600,
  },
  {
    id: 4, filePath: `${root}/Studio Ghibli/My Neighbor Totoro/01 - The Path of the Wind.flac`, title: 'The Path of the Wind',
    artist: 'Joe Hisaishi', albumArtist: 'Studio Ghibli', album: 'My Neighbor Totoro', trackNum: 1,
    durationSecs: 196, format: 'FLAC', tags: ['instrumental', 'bedtime'], needsReview: false, updatedAt: now - 86400 * 22,
  },
  {
    id: 5, filePath: `${root}/Unsorted Downloads/Unsorted Downloads/Life Is a Highway (Official Video) 4K.mp3`, title: 'Life Is a Highway (Official Video) 4K',
    artist: 'Rascal FlattsVEVO', albumArtist: 'Unsorted Downloads', album: 'Unsorted Downloads', trackNum: null,
    durationSecs: 276, format: 'MP3', tags: ['youtube'], needsReview: true, updatedAt: now - 1800,
  },
];
