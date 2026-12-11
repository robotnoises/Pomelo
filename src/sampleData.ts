import type { Track } from './types';

const root = '/Users/you/Music/JukeJamz';
const now = Math.floor(Date.now() / 1000);

export const sampleTracks: Track[] = [
  { id: 5, filePath: `${root}/Danny Go!/Kids Dance Party/01 - The Floor Is Lava!.mp3`, title: 'The Floor Is Lava!', artist: 'Danny Go!', albumArtist: 'Danny Go!', album: 'Kids Dance Party', trackNum: 1, durationSecs: 192, format: 'MP3 320k', tags: ['dance', 'kids'], needsReview: false, updatedAt: now - 3600 },
  { id: 6, filePath: `${root}/Danny Go!/Kids Dance Party/02 - Sharks in the Water.mp3`, title: 'Sharks in the Water', artist: 'Danny Go!', albumArtist: 'Danny Go!', album: 'Kids Dance Party', trackNum: 2, durationSecs: 178, format: 'MP3 320k', tags: ['dance', 'kids'], needsReview: false, updatedAt: now - 3600 },
  { id: 1, filePath: `${root}/Disney/Frozen/01 - Let It Go.mp3`, title: 'Let It Go', artist: 'Idina Menzel', albumArtist: 'Disney', album: 'Frozen', trackNum: 1, durationSecs: 224, format: 'MP3 320k', tags: ['kids', 'soundtrack'], needsReview: false, updatedAt: now - 86400 * 12 },
  { id: 3, filePath: `${root}/Disney/Moana/01 - How Far I’ll Go.m4a`, title: 'How Far I’ll Go', artist: 'Auliʻi Cravalho', albumArtist: 'Disney', album: 'Moana', trackNum: 1, durationSecs: 163, format: 'M4A', tags: ['kids', 'soundtrack', 'favorites'], needsReview: false, updatedAt: now - 86400 * 4 },
  { id: 2, filePath: `${root}/Disney/Frozen/02 - Do You Want to Build a Snowman.mp3`, title: 'Do You Want to Build a Snowman?', artist: 'Kristen Bell', albumArtist: 'Disney', album: 'Frozen', trackNum: 2, durationSecs: 207, format: 'MP3 320k', tags: ['kids', 'soundtrack'], needsReview: false, updatedAt: now - 86400 * 12 },
  { id: 4, filePath: `${root}/Disney/Moana/02 - You’re Welcome.m4a`, title: 'You’re Welcome', artist: 'Dwayne Johnson', albumArtist: 'Disney', album: 'Moana', trackNum: 2, durationSecs: 163, format: 'M4A', tags: ['kids', 'soundtrack'], needsReview: false, updatedAt: now - 86400 * 4 },
  { id: 8, filePath: `${root}/Kidz Bop/Kidz Bop 2025/01 - Espresso (Kids Version).mp3`, title: 'Espresso (Kids Version)', artist: 'Kidz Bop Kids', albumArtist: 'Kidz Bop', album: 'Kidz Bop 2025', trackNum: 1, durationSecs: 175, format: 'MP3 320k', tags: ['kids', 'pop'], needsReview: false, updatedAt: now - 86400 * 8 },
  { id: 7, filePath: `${root}/Studio Ghibli/My Neighbor Totoro/01 - The Path of the Wind.flac`, title: 'The Path of the Wind', artist: 'Joe Hisaishi', albumArtist: 'Studio Ghibli', album: 'My Neighbor Totoro', trackNum: 1, durationSecs: 196, format: 'FLAC', tags: ['instrumental', 'bedtime'], needsReview: false, updatedAt: now - 86400 * 22 },
  { id: 9, filePath: `${root}/Unsorted Downloads/Unsorted Downloads/Life Is a Highway (Official Video) 4K.mp3`, title: 'Life Is a Highway (Official Video) 4K', artist: 'Rascal FlattsVEVO', albumArtist: 'Unsorted Downloads', album: 'Unsorted Downloads', trackNum: null, durationSecs: 276, format: 'MP3 320k', tags: ['youtube'], needsReview: true, updatedAt: now - 1800 },
  { id: 10, filePath: `${root}/Unsorted Downloads/Unsorted Downloads/Shiny - Jemaine Clement (Lyrics HD).mp3`, title: 'Shiny - Jemaine Clement (Lyrics HD)', artist: 'DisneyMusicVEVO', albumArtist: 'Unsorted Downloads', album: 'Unsorted Downloads', trackNum: null, durationSecs: 185, format: 'MP3 320k', tags: ['youtube'], needsReview: true, updatedAt: now - 1200 },
];
