use crate::{
    db::Track,
    musicbrainz::{ArtistCredit, MusicBrainzClient, Recording, Release},
};
use regex::Regex;
use serde::Serialize;
use std::{
    collections::{HashMap, HashSet},
    sync::OnceLock,
};
use strsim::jaro_winkler;

const MATCH_THRESHOLD: f64 = 0.68;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupPlan {
    pub suggestions: Vec<AlbumSuggestion>,
    pub unmatched: Vec<UnmatchedTrack>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AlbumSuggestion {
    pub release_id: String,
    pub release_group_id: String,
    pub album: String,
    pub album_artist: String,
    pub release: String,
    pub source_url: String,
    pub artwork_url: Option<String>,
    pub library_match_count: usize,
    pub confidence: MatchConfidence,
    pub tracks: Vec<TrackSuggestion>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackSuggestion {
    pub track_id: i64,
    pub expected_updated_at: i64,
    pub recording_id: String,
    pub before: SuggestedMetadata,
    pub suggested: SuggestedMetadata,
    pub score: f64,
    pub alternatives: Vec<ReleaseAlternative>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuggestedMetadata {
    pub title: String,
    pub artist: String,
    pub album_artist: String,
    pub album: String,
    pub track_num: Option<u32>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseAlternative {
    pub release_id: String,
    pub album: String,
    pub album_artist: String,
    pub release: String,
    pub score: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UnmatchedTrack {
    pub track_id: i64,
    pub title: String,
    pub artist: String,
    pub duration_secs: u64,
    pub reason: String,
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum MatchConfidence {
    Strong,
    Likely,
}

#[derive(Clone)]
struct Candidate {
    recording_id: String,
    release_id: String,
    release_group_id: String,
    title: String,
    artist: String,
    album: String,
    album_artist: String,
    track_num: Option<u32>,
    date: Option<String>,
    country: Option<String>,
    base_score: f64,
    adjusted_score: f64,
    library_match_count: usize,
}

struct CandidateSet {
    track: Track,
    candidates: Vec<Candidate>,
}

#[derive(Clone)]
struct SourceIdentity {
    title: String,
    artist: String,
}

#[derive(Default)]
struct LibraryIndex {
    artists: HashMap<String, (String, usize)>,
    albums: HashMap<(String, String), AlbumIdentity>,
}

struct AlbumIdentity {
    album: String,
    album_artist: String,
    track_count: usize,
}

struct SuggestionGroup {
    release_group_id: String,
    album: String,
    album_artist: String,
    date: Option<String>,
    country: Option<String>,
    library_match_count: usize,
    first_index: usize,
    scores: Vec<f64>,
    tracks: Vec<TrackSuggestion>,
}

pub fn find_suggestions(
    client: &MusicBrainzClient,
    targets: Vec<Track>,
    library: &[Track],
) -> CleanupPlan {
    let index = LibraryIndex::new(library);
    let mut candidate_sets = Vec::new();
    let mut unmatched = Vec::new();
    let mut warnings = Vec::new();

    for track in targets {
        let identities = source_identities(&track, &index);
        let query = recording_query(&identities);

        if query.is_empty() {
            unmatched.push(unmatched_track(&track, "Not enough metadata to search"));
            continue;
        }

        match client.search_recordings(&query) {
            Ok(recordings) => {
                let candidates = candidates_for_track(&track, &identities, recordings, &index);

                if candidates.is_empty() {
                    unmatched.push(unmatched_track(&track, "No MusicBrainz match found"));
                } else {
                    candidate_sets.push(CandidateSet { track, candidates });
                }
            }
            Err(error) => {
                warnings.push(format!("Could not match “{}”: {error}", track.title));
                unmatched.push(unmatched_track(&track, "MusicBrainz lookup failed"));
            }
        }
    }

    apply_group_evidence(&mut candidate_sets);

    let mut groups: HashMap<String, SuggestionGroup> = HashMap::new();

    for (index_in_scope, set) in candidate_sets.into_iter().enumerate() {
        let mut ranked = set.candidates;
        ranked.sort_by(compare_candidates);
        let Some(best) = ranked.first().cloned() else {
            unmatched.push(unmatched_track(&set.track, "No MusicBrainz match found"));
            continue;
        };

        if best.adjusted_score < MATCH_THRESHOLD {
            unmatched.push(unmatched_track(&set.track, "No reliable album match found"));
            continue;
        }

        let alternatives = ranked
            .iter()
            .skip(1)
            .filter(|candidate| candidate.release_id != best.release_id)
            .take(3)
            .map(release_alternative)
            .collect();
        let before = metadata_from_track(&set.track);
        let suggested = SuggestedMetadata {
            title: best.title.clone(),
            artist: best.artist.clone(),
            album_artist: best.album_artist.clone(),
            album: best.album.clone(),
            track_num: best.track_num,
        };
        let suggestion = TrackSuggestion {
            track_id: set.track.id,
            expected_updated_at: set.track.updated_at,
            recording_id: best.recording_id.clone(),
            before,
            suggested,
            score: rounded_score(best.adjusted_score),
            alternatives,
        };
        let group = groups
            .entry(best.release_id.clone())
            .or_insert_with(|| SuggestionGroup {
                release_group_id: best.release_group_id.clone(),
                album: best.album.clone(),
                album_artist: best.album_artist.clone(),
                date: best.date.clone(),
                country: best.country.clone(),
                library_match_count: best.library_match_count,
                first_index: index_in_scope,
                scores: Vec::new(),
                tracks: Vec::new(),
            });

        group.library_match_count = group.library_match_count.max(best.library_match_count);
        group.scores.push(best.adjusted_score);
        group.tracks.push(suggestion);
    }

    let mut grouped = groups.into_iter().collect::<Vec<_>>();
    grouped.sort_by_key(|(_, group)| group.first_index);

    let suggestions = grouped
        .into_iter()
        .map(|(release_id, mut group)| {
            group
                .tracks
                .sort_by_key(|track| track.suggested.track_num.unwrap_or(u32::MAX));
            let average_score = group.scores.iter().sum::<f64>() / group.scores.len() as f64;
            let artwork_url = match client.cover_art_url(&release_id) {
                Ok(url) => url,
                Err(error) => {
                    warnings.push(format!(
                        "Could not load artwork for “{}”: {error}",
                        group.album
                    ));
                    None
                }
            };

            AlbumSuggestion {
                release_group_id: group.release_group_id,
                album: group.album,
                album_artist: group.album_artist,
                release: release_label(group.date.as_deref(), group.country.as_deref()),
                source_url: format!("https://musicbrainz.org/release/{release_id}"),
                artwork_url,
                library_match_count: group.library_match_count,
                confidence: if average_score >= 0.84 {
                    MatchConfidence::Strong
                } else {
                    MatchConfidence::Likely
                },
                release_id,
                tracks: group.tracks,
            }
        })
        .collect();

    CleanupPlan {
        suggestions,
        unmatched,
        warnings,
    }
}

fn candidates_for_track(
    track: &Track,
    identities: &[SourceIdentity],
    recordings: Vec<Recording>,
    index: &LibraryIndex,
) -> Vec<Candidate> {
    let mut by_release: HashMap<String, Candidate> = HashMap::new();

    for recording in recordings {
        let recording_artist = artist_credit(&recording.artist_credit);

        for release in &recording.releases {
            let Some(release_group) = &release.release_group else {
                continue;
            };
            let Some(release_track) = release.media.iter().find_map(|medium| {
                medium.track.first().map(|release_track| {
                    let number = parse_track_number(&release_track.number)
                        .or_else(|| Some(medium.track_offset.saturating_add(1)));
                    (release_track, number)
                })
            }) else {
                continue;
            };
            let album_artist = artist_credit(&release.artist_credit);
            let artist = preferred_artist(&recording_artist, index);
            let (album, album_artist, library_match_count) =
                preferred_album(&release.title, &album_artist, index);
            let title = if release_track.0.title.trim().is_empty() {
                recording.title.trim().to_string()
            } else {
                release_track.0.title.trim().to_string()
            };
            let duration = release_track.0.length.or(recording.length);
            let base_score = candidate_score(
                track,
                identities,
                &recording,
                release,
                &title,
                &recording_artist,
                duration,
                library_match_count,
            );
            let candidate = Candidate {
                recording_id: recording.id.clone(),
                release_id: release.id.clone(),
                release_group_id: release_group.id.clone(),
                title,
                artist,
                album,
                album_artist,
                track_num: release_track.1,
                date: release.date.clone(),
                country: release.country.clone(),
                base_score,
                adjusted_score: base_score,
                library_match_count,
            };

            match by_release.get(&candidate.release_id) {
                Some(existing) if existing.base_score >= candidate.base_score => {}
                _ => {
                    by_release.insert(candidate.release_id.clone(), candidate);
                }
            }
        }
    }

    by_release.into_values().collect()
}

#[allow(clippy::too_many_arguments)]
fn candidate_score(
    track: &Track,
    identities: &[SourceIdentity],
    recording: &Recording,
    release: &Release,
    title: &str,
    artist: &str,
    duration_ms: Option<u64>,
    library_match_count: usize,
) -> f64 {
    let identity_score = identities
        .iter()
        .map(|identity| {
            let title_score = similarity(&identity.title, title);
            let artist_score = if identity.artist.is_empty() {
                0.55
            } else {
                similarity(&identity.artist, artist)
            };
            title_score * 0.68 + artist_score * 0.32
        })
        .fold(0.0, f64::max);
    let musicbrainz_score = (recording.score.min(100) as f64) / 100.0;
    let duration_score = duration_similarity(track.duration_secs, duration_ms);
    let release_score = release_quality(release, identities);
    let current_album_bonus = if is_placeholder_album(&track.album) {
        0.0
    } else if normalize(&track.album) == normalize(&release.title) {
        0.07
    } else {
        0.0
    };
    let library_bonus = (library_match_count.min(8) as f64) * 0.0125;

    (musicbrainz_score * 0.24
        + identity_score * 0.42
        + duration_score * 0.18
        + release_score * 0.16
        + current_album_bonus
        + library_bonus)
        .min(1.0)
}

fn apply_group_evidence(sets: &mut [CandidateSet]) {
    let mut release_support: HashMap<String, usize> = HashMap::new();
    let mut group_support: HashMap<String, usize> = HashMap::new();

    for set in sets.iter() {
        let mut releases = HashSet::new();
        let mut groups = HashSet::new();

        for candidate in set
            .candidates
            .iter()
            .filter(|candidate| candidate.base_score >= 0.5)
        {
            releases.insert(candidate.release_id.clone());
            groups.insert(candidate.release_group_id.clone());
        }

        for release in releases {
            *release_support.entry(release).or_default() += 1;
        }

        for group in groups {
            *group_support.entry(group).or_default() += 1;
        }
    }

    for set in sets {
        for candidate in &mut set.candidates {
            let exact = release_support
                .get(&candidate.release_id)
                .copied()
                .unwrap_or(1)
                .saturating_sub(1) as f64
                * 0.05;
            let album = group_support
                .get(&candidate.release_group_id)
                .copied()
                .unwrap_or(1)
                .saturating_sub(1) as f64
                * 0.025;

            candidate.adjusted_score =
                (candidate.base_score + exact.min(0.2) + album.min(0.1)).min(1.0);
        }
    }
}

impl LibraryIndex {
    fn new(tracks: &[Track]) -> Self {
        let mut index = Self::default();

        for track in tracks {
            if !track.artist.trim().is_empty() {
                let entry = index
                    .artists
                    .entry(normalize(&track.artist))
                    .or_insert_with(|| (track.artist.clone(), 0));
                entry.1 += 1;
            }

            if !track.album_artist.trim().is_empty() && !is_placeholder_album(&track.album) {
                let key = (normalize(&track.album_artist), normalize(&track.album));
                let entry = index.albums.entry(key).or_insert_with(|| AlbumIdentity {
                    album: track.album.clone(),
                    album_artist: track.album_artist.clone(),
                    track_count: 0,
                });
                entry.track_count += 1;
            }
        }

        index
    }
}

fn source_identities(track: &Track, index: &LibraryIndex) -> Vec<SourceIdentity> {
    let title = clean_title(&track.title);
    let artist_reliable = is_reliable_artist(&track.artist);
    let artist = if artist_reliable {
        clean_artist(&track.artist)
    } else {
        String::new()
    };
    let mut identities = vec![SourceIdentity {
        title: title.clone(),
        artist: artist.clone(),
    }];

    if let Some((left, right)) = split_credit(&title) {
        identities.push(SourceIdentity {
            title: right.clone(),
            artist: left.clone(),
        });
        identities.push(SourceIdentity {
            title: left.clone(),
            artist: right.clone(),
        });

        if index.artists.contains_key(&normalize(&left)) {
            identities.insert(
                0,
                SourceIdentity {
                    title: right,
                    artist: left,
                },
            );
        } else if index.artists.contains_key(&normalize(&right)) {
            identities.insert(
                0,
                SourceIdentity {
                    title: left,
                    artist: right,
                },
            );
        }
    }

    identities.retain(|identity| !identity.title.trim().is_empty());
    identities.dedup_by(|left, right| {
        normalize(&left.title) == normalize(&right.title)
            && normalize(&left.artist) == normalize(&right.artist)
    });
    identities
}

fn recording_query(identities: &[SourceIdentity]) -> String {
    identities
        .iter()
        .take(3)
        .map(|identity| {
            let title = lucene_phrase(&identity.title);

            if identity.artist.trim().is_empty() {
                format!("recording:\"{title}\"")
            } else {
                format!(
                    "(recording:\"{title}\" AND artist:\"{}\")",
                    lucene_phrase(&identity.artist)
                )
            }
        })
        .collect::<Vec<_>>()
        .join(" OR ")
}

fn release_quality(release: &Release, identities: &[SourceIdentity]) -> f64 {
    let group = release.release_group.as_ref();
    let official = release.status.as_deref() == Some("Official");
    let album = group.and_then(|group| group.primary_type.as_deref()) == Some("Album");
    let secondary = group
        .map(|group| group.secondary_types.join(" ").to_lowercase())
        .unwrap_or_default();
    let source = identities
        .iter()
        .map(|identity| identity.title.to_lowercase())
        .collect::<Vec<_>>()
        .join(" ");
    let special_release = ["live", "remix", "compilation", "dj-mix", "mixtape"]
        .iter()
        .any(|kind| secondary.contains(kind));
    let source_requests_special = ["live", "remix", "mix", "acoustic"]
        .iter()
        .any(|kind| source.contains(kind));

    let mut score: f64 = 0.35;
    if official {
        score += 0.3;
    }
    if album {
        score += 0.2;
    }
    if !special_release || source_requests_special {
        score += 0.15;
    }

    score.min(1.0)
}

fn duration_similarity(duration_secs: u64, duration_ms: Option<u64>) -> f64 {
    if duration_secs == 0 || duration_ms.is_none() {
        return 0.55;
    }

    let candidate_secs = duration_ms.unwrap_or_default() / 1000;
    let difference = duration_secs.abs_diff(candidate_secs);

    match difference {
        0..=2 => 1.0,
        3..=5 => 0.9,
        6..=10 => 0.7,
        11..=20 => 0.4,
        21..=35 => 0.15,
        _ => 0.0,
    }
}

fn preferred_artist(value: &str, index: &LibraryIndex) -> String {
    index
        .artists
        .get(&normalize(value))
        .map(|entry| entry.0.clone())
        .unwrap_or_else(|| value.to_string())
}

fn preferred_album(
    album: &str,
    album_artist: &str,
    index: &LibraryIndex,
) -> (String, String, usize) {
    let key = (normalize(album_artist), normalize(album));

    match index.albums.get(&key) {
        Some(identity) => (
            identity.album.clone(),
            identity.album_artist.clone(),
            identity.track_count,
        ),
        None => (album.to_string(), album_artist.to_string(), 0),
    }
}

fn artist_credit(credits: &[ArtistCredit]) -> String {
    credits
        .iter()
        .map(|credit| credit.name.trim())
        .filter(|name| !name.is_empty())
        .collect::<Vec<_>>()
        .join(" & ")
}

fn release_label(date: Option<&str>, country: Option<&str>) -> String {
    match (
        date.filter(|date| !date.is_empty()),
        country.filter(|country| !country.is_empty()),
    ) {
        (Some(date), Some(country)) => format!("{date} · {country}"),
        (Some(date), None) => date.to_string(),
        (None, Some(country)) => country.to_string(),
        (None, None) => "MusicBrainz release".into(),
    }
}

fn release_alternative(candidate: &Candidate) -> ReleaseAlternative {
    ReleaseAlternative {
        release_id: candidate.release_id.clone(),
        album: candidate.album.clone(),
        album_artist: candidate.album_artist.clone(),
        release: release_label(candidate.date.as_deref(), candidate.country.as_deref()),
        score: rounded_score(candidate.adjusted_score),
    }
}

fn metadata_from_track(track: &Track) -> SuggestedMetadata {
    SuggestedMetadata {
        title: track.title.clone(),
        artist: track.artist.clone(),
        album_artist: track.album_artist.clone(),
        album: track.album.clone(),
        track_num: track.track_num,
    }
}

fn unmatched_track(track: &Track, reason: &str) -> UnmatchedTrack {
    UnmatchedTrack {
        track_id: track.id,
        title: track.title.clone(),
        artist: track.artist.clone(),
        duration_secs: track.duration_secs,
        reason: reason.into(),
    }
}

fn compare_candidates(left: &Candidate, right: &Candidate) -> std::cmp::Ordering {
    right
        .adjusted_score
        .total_cmp(&left.adjusted_score)
        .then_with(|| right.library_match_count.cmp(&left.library_match_count))
        .then_with(|| left.date.cmp(&right.date))
}

fn parse_track_number(number: &str) -> Option<u32> {
    let digits = number
        .trim()
        .chars()
        .skip_while(|character| !character.is_ascii_digit())
        .take_while(char::is_ascii_digit)
        .collect::<String>();

    digits.parse().ok()
}

fn similarity(left: &str, right: &str) -> f64 {
    let left = normalize(left);
    let right = normalize(right);

    if left.is_empty() || right.is_empty() {
        return 0.0;
    }

    jaro_winkler(&left, &right)
}

fn normalize(value: &str) -> String {
    value
        .to_lowercase()
        .chars()
        .map(|character| {
            if character.is_alphanumeric() {
                character
            } else {
                ' '
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn clean_title(value: &str) -> String {
    static NOISE_BLOCK: OnceLock<Regex> = OnceLock::new();
    static TRAILING_NOISE: OnceLock<Regex> = OnceLock::new();
    static QUALITY_SUFFIX: OnceLock<Regex> = OnceLock::new();
    let noise_block = NOISE_BLOCK.get_or_init(|| {
        Regex::new(r"(?i)\s*[\(\[][^\)\]]*(official|music video|video|audio|lyrics?|visuali[sz]er|hd|4k)[^\)\]]*[\)\]]")
            .expect("valid title cleanup regex")
    });
    let trailing_noise = TRAILING_NOISE.get_or_init(|| {
        Regex::new(r"(?i)\s*[-–—|]\s*(official\s*)?(music\s*)?(video|audio|lyrics?|visuali[sz]er)(\s*(hd|4k))?\s*$")
            .expect("valid trailing cleanup regex")
    });
    let quality_suffix = QUALITY_SUFFIX
        .get_or_init(|| Regex::new(r"(?i)\s+(hd|4k)\s*$").expect("valid quality cleanup regex"));
    let without_blocks = noise_block.replace_all(value, "");
    let without_suffix = trailing_noise.replace(&without_blocks, "");
    let without_quality = quality_suffix.replace(&without_suffix, "");

    without_quality
        .replace('_', " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .trim()
        .to_string()
}

fn clean_artist(value: &str) -> String {
    static CHANNEL_SUFFIX: OnceLock<Regex> = OnceLock::new();
    let suffix = CHANNEL_SUFFIX.get_or_init(|| {
        Regex::new(r"(?i)(music)?vevo$|\s*-\s*topic$").expect("valid artist cleanup regex")
    });

    suffix.replace(value.trim(), "").trim().to_string()
}

fn is_reliable_artist(value: &str) -> bool {
    let normalized = value.to_lowercase();

    !value.trim().is_empty()
        && !normalized.contains("vevo")
        && !normalized.ends_with("- topic")
        && normalized != "unknown artist"
}

fn split_credit(value: &str) -> Option<(String, String)> {
    [" - ", " – ", " — "].iter().find_map(|separator| {
        value.split_once(separator).and_then(|(left, right)| {
            let left = left.trim();
            let right = right.trim();

            if left.is_empty() || right.is_empty() {
                None
            } else {
                Some((left.to_string(), right.to_string()))
            }
        })
    })
}

fn lucene_phrase(value: &str) -> String {
    value.replace('\\', "\\\\").replace('"', "\\\"")
}

fn is_placeholder_album(value: &str) -> bool {
    value.trim().is_empty()
        || value.eq_ignore_ascii_case("Unsorted Tracks")
        || value.eq_ignore_ascii_case("Unknown Album")
}

fn rounded_score(score: f64) -> f64 {
    (score * 1000.0).round() / 1000.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn removes_download_noise_from_titles() {
        assert_eq!(
            clean_title("Life Is a Highway (Official Video) 4K"),
            "Life Is a Highway"
        );
        assert_eq!(clean_title("Shiny [Lyrics HD]"), "Shiny");
    }

    #[test]
    fn creates_both_sides_of_ambiguous_download_titles() {
        let track = Track {
            id: 1,
            file_path: String::new(),
            title: "Radiohead - 15 Step (Official Audio)".into(),
            artist: "SomeChannelVEVO".into(),
            album_artist: String::new(),
            album: "Unsorted Tracks".into(),
            track_num: None,
            duration_secs: 237,
            format: "MP3".into(),
            tags: vec![],
            updated_at: 0,
            cover_data_url: None,
        };
        let identities = source_identities(&track, &LibraryIndex::default());

        assert!(identities
            .iter()
            .any(|identity| identity.title == "15 Step" && identity.artist == "Radiohead"));
    }

    #[test]
    fn parses_numeric_and_prefixed_track_numbers() {
        assert_eq!(parse_track_number("4"), Some(4));
        assert_eq!(parse_track_number("A12"), Some(12));
        assert_eq!(parse_track_number(""), None);
    }

    #[test]
    fn duration_scoring_tolerates_small_differences() {
        assert_eq!(duration_similarity(240, Some(241_000)), 1.0);
        assert_eq!(duration_similarity(240, Some(248_000)), 0.7);
        assert_eq!(duration_similarity(240, Some(300_000)), 0.0);
    }
}
