use crate::{
    db::{self, MusicBrainzMatch, Track, TrackUpdate},
    library,
    musicbrainz::{ArtistCredit, MusicBrainzClient, Recording, Release, ReleaseSearchResult},
};
use regex::Regex;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        OnceLock,
    },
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
    pub alternatives: Vec<AlbumReleaseAlternative>,
    pub tracks: Vec<TrackSuggestion>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AlbumReleaseAlternative {
    pub release_id: String,
    pub release: String,
    pub matched_track_count: usize,
    pub average_score: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackSuggestion {
    pub track_id: i64,
    pub expected_updated_at: i64,
    pub recording_id: String,
    pub release_track_id: String,
    pub release_id: String,
    pub release_group_id: String,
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

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplyCleanupRequest {
    pub changes: Vec<CleanupTrackChange>,
    pub artwork: Vec<CleanupArtworkChange>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplyCleanupResult {
    pub tracks: Vec<Track>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupTrackChange {
    pub track_id: i64,
    pub expected_updated_at: i64,
    #[serde(default)]
    pub recording_id: Option<String>,
    #[serde(default)]
    pub release_track_id: Option<String>,
    #[serde(default)]
    pub release_id: Option<String>,
    #[serde(default)]
    pub release_group_id: Option<String>,
    pub title: String,
    pub artist: String,
    pub album_artist: String,
    pub album: String,
    pub track_num: Option<u32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupArtworkChange {
    pub track_id: i64,
    pub artwork_url: String,
}

#[derive(Clone)]
struct Candidate {
    recording_id: String,
    release_track_id: String,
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
    context_key: String,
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
    musicbrainz_by_track: HashMap<i64, MusicBrainzMatch>,
    known_releases: HashMap<String, KnownReleaseIdentity>,
}

struct KnownReleaseIdentity {
    release_id: String,
    album: String,
    album_artist: String,
    track_count: usize,
}

struct AlbumIdentity {
    album: String,
    album_artist: String,
    track_count: usize,
}

struct AlbumCandidatePlan {
    search_result: ReleaseSearchResult,
    plan: CleanupPlan,
    matched_track_count: usize,
    average_score: f64,
    library_match_count: usize,
}

struct ContextReleaseHypothesis {
    context_key: String,
    release_id: String,
    support_count: usize,
    average_score: f64,
    library_match_count: usize,
    first_index: usize,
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

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchingHints {
    #[serde(default)]
    pub album_artist: String,
    #[serde(default)]
    pub album: String,
    #[serde(default)]
    pub release_url: String,
}

pub fn find_suggestions(
    client: &MusicBrainzClient,
    targets: Vec<Track>,
    library: &[Track],
    musicbrainz_matches: &[MusicBrainzMatch],
    cancelled: &AtomicBool,
    hints: MatchingHints,
    progress: &dyn Fn(&str, &str, usize, usize),
) -> Result<CleanupPlan, String> {
    let index = LibraryIndex::new(library, musicbrainz_matches);
    progress("preparing", "Preparing selected tracks…", 0, targets.len());
    if !hints.release_url.trim().is_empty() {
        progress("release", "Loading the selected release…", 0, 1);
        let release = client.release(&hints.release_url)?;
        let mut plan = match_release(release, &targets, &index, &hints);
        if cancelled.load(Ordering::Relaxed) {
            return Err("Matching cancelled".into());
        }
        if let Some(group) = plan.suggestions.first_mut() {
            match client.cover_art_url(&group.release_id) {
                Ok(url) => group.artwork_url = url,
                Err(error) => plan.warnings.push(error),
            }
            if !hints.album.trim().is_empty() && !hints.album_artist.trim().is_empty() {
                match client.search_releases(&hints.album, &hints.album_artist) {
                    Ok(releases) => {
                        group.alternatives = releases
                            .into_iter()
                            .filter(|release| release.id != group.release_id)
                            .take(3)
                            .map(|release| AlbumReleaseAlternative {
                                release_id: release.id,
                                release: release_label(
                                    release.date.as_deref(),
                                    release.country.as_deref(),
                                ),
                                matched_track_count: 0,
                                average_score: rounded_score(release.score as f64 / 100.0),
                            })
                            .collect();
                    }
                    Err(error) => plan.warnings.push(error),
                }
            }
        }
        progress("complete", "Suggestions ready", 1, 1);
        return Ok(plan);
    }
    if !hints.album.trim().is_empty() && !hints.album_artist.trim().is_empty() {
        progress("release", "Comparing album editions…", 0, 1);
        let plan = find_hinted_album_suggestions(client, &targets, &index, cancelled, &hints)?;
        progress("complete", "Suggestions ready", 1, 1);
        return Ok(plan);
    }
    progress(
        "library",
        "Checking confirmed library releases…",
        0,
        targets.len(),
    );
    let (mut known_release_suggestions, known_release_track_ids, mut warnings) =
        find_known_release_suggestions(client, &targets, &index, cancelled)?;
    let mut candidate_sets = Vec::new();
    let mut unmatched = Vec::new();

    let remaining_targets = targets
        .into_iter()
        .filter(|track| !known_release_track_ids.contains(&track.id))
        .collect::<Vec<_>>();
    let search_total = remaining_targets.len();

    for (search_index, track) in remaining_targets.into_iter().enumerate() {
        if cancelled.load(Ordering::Relaxed) {
            return Err("Matching cancelled".into());
        }

        progress(
            "recordings",
            &format!("Matching “{}”…", track.title),
            search_index,
            search_total,
        );
        let identities = source_identities(&track, &index);
        let query = recording_query(&identities, &hints);

        if query.is_empty() {
            candidate_sets.push(CandidateSet {
                context_key: matching_context_key(&track, &identities),
                track,
                candidates: vec![],
            });
            continue;
        }

        match client.search_recordings(&query) {
            Ok(recordings) => {
                let candidates =
                    candidates_for_track(&track, &identities, recordings, &index, &hints);

                candidate_sets.push(CandidateSet {
                    context_key: matching_context_key(&track, &identities),
                    track,
                    candidates,
                });
            }
            Err(error) => {
                warnings.push(format!("Could not match “{}”: {error}", track.title));
                candidate_sets.push(CandidateSet {
                    context_key: matching_context_key(&track, &identities),
                    track,
                    candidates: vec![],
                });
            }
        }
    }

    progress(
        "albums",
        "Comparing complete album tracklists…",
        search_total,
        search_total,
    );
    let (mut contextual_suggestions, assigned_track_ids, contextual_warnings) =
        find_contextual_album_suggestions(client, &candidate_sets, &index, cancelled)?;
    warnings.extend(contextual_warnings);
    candidate_sets.retain(|set| !assigned_track_ids.contains(&set.track.id));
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
            release_track_id: best.release_track_id.clone(),
            release_id: best.release_id.clone(),
            release_group_id: best.release_group_id.clone(),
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
            if cancelled.load(Ordering::Relaxed) {
                return Err("Matching cancelled".to_string());
            }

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

            Ok(AlbumSuggestion {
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
                alternatives: vec![],
                tracks: group.tracks,
            })
        })
        .collect::<Result<Vec<_>, String>>()?;

    contextual_suggestions.extend(suggestions);
    known_release_suggestions.extend(contextual_suggestions);

    progress("complete", "Suggestions ready", search_total, search_total);
    Ok(CleanupPlan {
        suggestions: known_release_suggestions,
        unmatched,
        warnings,
    })
}

fn find_known_release_suggestions(
    client: &MusicBrainzClient,
    targets: &[Track],
    index: &LibraryIndex,
    cancelled: &AtomicBool,
) -> Result<(Vec<AlbumSuggestion>, HashSet<i64>, Vec<String>), String> {
    const MAX_KNOWN_RELEASES: usize = 6;

    let mut releases = index.known_releases.values().collect::<Vec<_>>();
    releases.sort_by(|left, right| right.track_count.cmp(&left.track_count));

    let mut assigned_track_ids = HashSet::new();
    let mut suggestions = Vec::new();
    let mut warnings = Vec::new();
    let empty_hints = MatchingHints::default();

    for known in releases.into_iter().take(MAX_KNOWN_RELEASES) {
        if cancelled.load(Ordering::Relaxed) {
            return Err("Matching cancelled".into());
        }

        let relevant = targets
            .iter()
            .filter(|track| !assigned_track_ids.contains(&track.id))
            .filter(|track| {
                let exact_release = index
                    .musicbrainz_by_track
                    .get(&track.id)
                    .is_some_and(|identity| identity.release_id == known.release_id);
                if exact_release {
                    return true;
                }

                let identities = source_identities(track, index);
                let same_artist =
                    matching_context_key(track, &identities) == normalize(&known.album_artist);
                let compatible_album = is_placeholder_album(&track.album)
                    || (normalize(&track.album) == normalize(&known.album)
                        && normalize(&track.album_artist) == normalize(&known.album_artist));

                same_artist && compatible_album
            })
            .cloned()
            .collect::<Vec<_>>();
        if relevant.is_empty() {
            continue;
        }

        match client.release(&known.release_id) {
            Ok(release) => {
                let mut plan = match_release(release, &relevant, index, &empty_hints);
                let Some(mut suggestion) = plan.suggestions.pop() else {
                    continue;
                };
                suggestion.release = format!("{} · known library release", suggestion.release);
                for track in &suggestion.tracks {
                    assigned_track_ids.insert(track.track_id);
                }
                suggestion.tracks.retain(|track| {
                    let already_confirmed = index
                        .musicbrainz_by_track
                        .get(&track.track_id)
                        .is_some_and(|identity| identity.release_id == track.release_id);

                    !already_confirmed
                        || track.before.title != track.suggested.title
                        || track.before.artist != track.suggested.artist
                        || track.before.album_artist != track.suggested.album_artist
                        || track.before.album != track.suggested.album
                        || track.before.track_num != track.suggested.track_num
                });
                if suggestion.tracks.is_empty() {
                    continue;
                }
                match client.cover_art_url(&suggestion.release_id) {
                    Ok(url) => suggestion.artwork_url = url,
                    Err(error) => warnings.push(error),
                }
                suggestions.push(suggestion);
            }
            Err(error) => warnings.push(format!(
                "Could not inspect known MusicBrainz release {}: {error}",
                known.release_id
            )),
        }
    }

    Ok((suggestions, assigned_track_ids, warnings))
}

fn find_contextual_album_suggestions(
    client: &MusicBrainzClient,
    sets: &[CandidateSet],
    index: &LibraryIndex,
    cancelled: &AtomicBool,
) -> Result<(Vec<AlbumSuggestion>, HashSet<i64>, Vec<String>), String> {
    const MAX_CONTEXT_RELEASES: usize = 8;

    let mut aggregate: HashMap<(String, String), (usize, f64, usize, usize)> = HashMap::new();
    for (set_index, set) in sets.iter().enumerate() {
        let mut best_by_release: HashMap<&str, &Candidate> = HashMap::new();
        for candidate in set
            .candidates
            .iter()
            .filter(|candidate| candidate.base_score >= 0.58)
        {
            best_by_release
                .entry(&candidate.release_id)
                .and_modify(|existing| {
                    if candidate.base_score > existing.base_score {
                        *existing = candidate;
                    }
                })
                .or_insert(candidate);
        }

        for candidate in best_by_release.into_values() {
            let entry = aggregate
                .entry((set.context_key.clone(), candidate.release_id.clone()))
                .or_insert((0, 0.0, 0, set_index));
            entry.0 += 1;
            entry.1 += candidate.base_score;
            entry.2 = entry.2.max(candidate.library_match_count);
            entry.3 = entry.3.min(set_index);
        }
    }

    let mut hypotheses = aggregate
        .into_iter()
        .filter_map(
            |(
                (context_key, release_id),
                (support_count, score_sum, library_match_count, first_index),
            )| {
                (support_count >= 2).then_some(ContextReleaseHypothesis {
                    context_key,
                    release_id,
                    support_count,
                    average_score: score_sum / support_count as f64,
                    library_match_count,
                    first_index,
                })
            },
        )
        .collect::<Vec<_>>();
    hypotheses.sort_by(|left, right| {
        right
            .support_count
            .cmp(&left.support_count)
            .then_with(|| right.library_match_count.cmp(&left.library_match_count))
            .then_with(|| right.average_score.total_cmp(&left.average_score))
            .then_with(|| left.first_index.cmp(&right.first_index))
    });

    let mut assigned_track_ids = HashSet::new();
    let mut suggestions = Vec::new();
    let mut warnings = Vec::new();
    let mut inspected_release_count = 0;
    let empty_hints = MatchingHints::default();

    for hypothesis in hypotheses {
        if inspected_release_count >= MAX_CONTEXT_RELEASES {
            break;
        }
        if cancelled.load(Ordering::Relaxed) {
            return Err("Matching cancelled".into());
        }

        let targets = sets
            .iter()
            .filter(|set| {
                set.context_key == hypothesis.context_key
                    && !assigned_track_ids.contains(&set.track.id)
            })
            .map(|set| set.track.clone())
            .collect::<Vec<_>>();
        if targets.len() < 2 {
            continue;
        }
        inspected_release_count += 1;
        match client.release(&hypothesis.release_id) {
            Ok(release) => {
                let mut plan = match_release(release, &targets, index, &empty_hints);
                let Some(mut suggestion) = plan.suggestions.pop() else {
                    continue;
                };
                if suggestion.tracks.len() < 2 {
                    continue;
                }

                for track in &suggestion.tracks {
                    assigned_track_ids.insert(track.track_id);
                }
                match client.cover_art_url(&suggestion.release_id) {
                    Ok(url) => suggestion.artwork_url = url,
                    Err(error) => warnings.push(error),
                }
                suggestions.push((hypothesis.first_index, suggestion));
            }
            Err(error) => warnings.push(format!(
                "Could not inspect contextual MusicBrainz release {}: {error}",
                hypothesis.release_id
            )),
        }
    }

    suggestions.sort_by_key(|(first_index, _)| *first_index);

    Ok((
        suggestions
            .into_iter()
            .map(|(_, suggestion)| suggestion)
            .collect(),
        assigned_track_ids,
        warnings,
    ))
}

fn find_hinted_album_suggestions(
    client: &MusicBrainzClient,
    targets: &[Track],
    index: &LibraryIndex,
    cancelled: &AtomicBool,
    hints: &MatchingHints,
) -> Result<CleanupPlan, String> {
    let releases = client.search_releases(&hints.album, &hints.album_artist)?;
    let mut candidates = Vec::new();
    let mut warnings = Vec::new();

    for search_result in releases {
        if cancelled.load(Ordering::Relaxed) {
            return Err("Matching cancelled".into());
        }

        match client.release(&search_result.id) {
            Ok(release) => {
                let plan = match_release(release, targets, index, hints);
                let Some(suggestion) = plan.suggestions.first() else {
                    continue;
                };
                let matched_track_count = suggestion.tracks.len();
                let average_score = suggestion
                    .tracks
                    .iter()
                    .map(|track| track.score)
                    .sum::<f64>()
                    / matched_track_count as f64;

                candidates.push(AlbumCandidatePlan {
                    library_match_count: suggestion.library_match_count,
                    search_result,
                    plan,
                    matched_track_count,
                    average_score,
                });
            }
            Err(error) => warnings.push(format!(
                "Could not inspect MusicBrainz release {}: {error}",
                search_result.id
            )),
        }
    }

    candidates.sort_by(|left, right| {
        right
            .matched_track_count
            .cmp(&left.matched_track_count)
            .then_with(|| right.library_match_count.cmp(&left.library_match_count))
            .then_with(|| {
                let right_official = right.search_result.status.as_deref() == Some("Official");
                let left_official = left.search_result.status.as_deref() == Some("Official");
                right_official.cmp(&left_official)
            })
            .then_with(|| right.average_score.total_cmp(&left.average_score))
            .then_with(|| right.search_result.score.cmp(&left.search_result.score))
    });

    if candidates.is_empty() {
        return Ok(CleanupPlan {
            suggestions: vec![],
            unmatched: targets
                .iter()
                .map(|track| unmatched_track(track, "No matching MusicBrainz release found"))
                .collect(),
            warnings,
        });
    }

    let mut best = candidates.remove(0);
    let alternatives = candidates
        .into_iter()
        .take(3)
        .filter_map(|candidate| {
            let suggestion = candidate.plan.suggestions.into_iter().next()?;
            Some(AlbumReleaseAlternative {
                release_id: suggestion.release_id,
                release: suggestion.release,
                matched_track_count: candidate.matched_track_count,
                average_score: rounded_score(candidate.average_score),
            })
        })
        .collect();

    best.plan.warnings.extend(warnings);
    if let Some(suggestion) = best.plan.suggestions.first_mut() {
        suggestion.alternatives = alternatives;
        match client.cover_art_url(&suggestion.release_id) {
            Ok(url) => suggestion.artwork_url = url,
            Err(error) => best.plan.warnings.push(error),
        }
    }

    Ok(best.plan)
}

fn match_release(
    mut release: crate::musicbrainz::ReleaseDetail,
    targets: &[Track],
    index: &LibraryIndex,
    hints: &MatchingHints,
) -> CleanupPlan {
    release.media.sort_by_key(|medium| medium.position);
    let mut listing = Vec::new();
    for medium in &mut release.media {
        medium.tracks.sort_by_key(|track| track.position);
        listing.extend(medium.tracks.iter());
    }
    let release_album_artist = artist_credit(&release.artist_credit);
    let (album, album_artist, library_match_count) =
        preferred_album(&release.title, &release_album_artist, index);
    if !release_matches_hints(&release.title, &release_album_artist, hints) {
        return CleanupPlan {
            suggestions: vec![],
            unmatched: targets
                .iter()
                .map(|track| {
                    unmatched_track(
                        track,
                        "The selected release does not match the album details",
                    )
                })
                .collect(),
            warnings: vec![],
        };
    }
    let mut proposals = Vec::new();
    for (local_index, track) in targets.iter().enumerate() {
        if let Some(identity) = index
            .musicbrainz_by_track
            .get(&track.id)
            .filter(|identity| identity.release_id == release.id)
        {
            let known_position = listing.iter().position(|entry| {
                (!identity.release_track_id.is_empty() && entry.id == identity.release_track_id)
                    || entry.recording.id == identity.recording_id
            });
            if let Some(position) = known_position {
                proposals.push((local_index, position, 1.0));
                continue;
            }
        }

        let identities = source_identities(track, index);
        let mut scores = Vec::new();
        for (position, entry) in listing.iter().enumerate() {
            let title_score = identities
                .iter()
                .map(|identity| title_similarity(&identity.title, &entry.title))
                .chain(std::iter::once(title_similarity(
                    &track.title,
                    &entry.title,
                )))
                .fold(0.0, f64::max);
            let source = normalize(&track.title);
            let destination = normalize(&entry.title);
            if ["acoustic", "live", "remix", "instrumental"]
                .iter()
                .any(|version| {
                    source.split_whitespace().any(|word| word == *version)
                        != destination.split_whitespace().any(|word| word == *version)
                })
            {
                continue;
            }
            let duration = entry.length.or(entry.recording.length);
            if track.duration_secs > 0
                && duration.is_some_and(|ms| track.duration_secs.abs_diff(ms / 1000) > 40)
            {
                continue;
            }
            if title_score < 0.9 {
                continue;
            }
            scores.push((
                position,
                title_score * 0.85 + duration_similarity(track.duration_secs, duration) * 0.15,
            ));
        }
        scores.sort_by(|a, b| b.1.total_cmp(&a.1));
        proposals.extend(
            scores
                .into_iter()
                .map(|(position, score)| (local_index, position, score)),
        );
    }
    // Assign the strongest track-to-slot edges first while keeping both sides unique.
    proposals.sort_by(|a, b| b.2.total_cmp(&a.2).then_with(|| a.0.cmp(&b.0)));
    let mut used_positions = HashSet::new();
    let mut used_local_indices = HashSet::new();
    let mut matched_ids = HashSet::new();
    let mut tracks = Vec::new();
    for (local_index, position, score) in proposals {
        if used_local_indices.contains(&local_index) || used_positions.contains(&position) {
            continue;
        }
        used_local_indices.insert(local_index);
        used_positions.insert(position);
        let track = &targets[local_index];
        let entry = listing[position];
        matched_ids.insert(track.id);
        let credits = if entry.artist_credit.is_empty() {
            &entry.recording.artist_credit
        } else {
            &entry.artist_credit
        };
        tracks.push(TrackSuggestion {
            track_id: track.id,
            expected_updated_at: track.updated_at,
            recording_id: entry.recording.id.clone(),
            release_track_id: entry.id.clone(),
            release_id: release.id.clone(),
            release_group_id: release.release_group.id.clone(),
            before: metadata_from_track(track),
            suggested: SuggestedMetadata {
                title: entry.title.clone(),
                artist: preferred_artist(&artist_credit(credits), index),
                album: album.clone(),
                album_artist: album_artist.clone(),
                track_num: Some(position as u32 + 1),
            },
            score: rounded_score(score),
            alternatives: vec![],
        });
    }
    tracks.sort_by_key(|track| track.suggested.track_num);
    let unmatched = targets
        .iter()
        .filter(|track| !matched_ids.contains(&track.id))
        .map(|track| unmatched_track(track, "No unique, reliable match on the selected release"))
        .collect();
    let mut suggestions = Vec::new();
    if !tracks.is_empty() {
        let strong = tracks.iter().all(|track| track.score >= 0.95);
        suggestions.push(AlbumSuggestion {
            source_url: format!("https://musicbrainz.org/release/{}", release.id),
            release_id: release.id,
            release_group_id: release.release_group.id,
            album,
            album_artist,
            release: format!(
                "{} · {} of {} selected tracks matched · {} release tracks · sequential numbering",
                release_label(release.date.as_deref(), release.country.as_deref()),
                tracks.len(),
                targets.len(),
                listing.len()
            ),
            artwork_url: None,
            library_match_count,
            confidence: if strong {
                MatchConfidence::Strong
            } else {
                MatchConfidence::Likely
            },
            alternatives: vec![],
            tracks,
        });
    }
    CleanupPlan {
        suggestions,
        unmatched,
        warnings: vec![],
    }
}

fn validate_cleanup_change(change: &CleanupTrackChange) -> Result<(), String> {
    if change.title.trim().is_empty() {
        return Err("A suggested title cannot be empty".into());
    }
    if change.album.trim().is_empty() || change.album_artist.trim().is_empty() {
        return Err("Album and Album Artist are required for cleanup changes".into());
    }
    if change.track_num == Some(0) {
        return Err("Track numbers must start at 1".into());
    }

    let identity_values = [
        change.recording_id.as_deref(),
        change.release_track_id.as_deref(),
        change.release_id.as_deref(),
        change.release_group_id.as_deref(),
    ];
    let provided = identity_values
        .iter()
        .filter(|value| value.is_some())
        .count();
    if provided != 0 && provided != identity_values.len() {
        return Err("MusicBrainz identity data is incomplete".into());
    }
    if provided > 0
        && identity_values
            .into_iter()
            .flatten()
            .any(|value| !is_musicbrainz_id(value))
    {
        return Err("MusicBrainz identity data is invalid".into());
    }

    Ok(())
}

fn is_musicbrainz_id(value: &str) -> bool {
    value.len() == 36
        && value.chars().enumerate().all(|(index, character)| {
            if [8, 13, 18, 23].contains(&index) {
                character == '-'
            } else {
                character.is_ascii_hexdigit()
            }
        })
}

fn rollback_cleanup_updates(
    conn: &Connection,
    applied: &[(Track, TrackUpdate)],
    failed: Option<(&Track, &TrackUpdate)>,
) {
    let mut restore = applied
        .iter()
        .map(|(track, update)| (track, update))
        .collect::<Vec<_>>();
    if let Some(failed) = failed {
        restore.push(failed);
    }

    for (original, attempted) in restore.into_iter().rev() {
        let current = db::by_id(conn, original.id).unwrap_or_else(|_| original.clone());
        let current_path = PathBuf::from(&current.file_path);
        if !current_path.exists() {
            if let Ok(attempted_path) = library::planned_path(original, attempted) {
                if attempted_path.exists() {
                    if let Some(parent) = current_path.parent() {
                        let _ = fs::create_dir_all(parent);
                    }
                    let _ = fs::rename(attempted_path, &current_path);
                }
            }
        }

        let _ = library::update_and_organize(
            conn,
            TrackUpdate {
                id: original.id,
                title: original.title.clone(),
                artist: original.artist.clone(),
                album_artist: original.album_artist.clone(),
                album: original.album.clone(),
                track_num: original.track_num,
                tags: original.tags.clone(),
            },
        );
    }
}

pub fn apply_changes(
    conn: &mut Connection,
    client: &MusicBrainzClient,
    request: ApplyCleanupRequest,
) -> Result<ApplyCleanupResult, String> {
    let library_tracks = db::list(conn)?;
    let by_id = library_tracks
        .iter()
        .cloned()
        .map(|track| (track.id, track))
        .collect::<HashMap<_, _>>();
    let mut updates = Vec::new();
    let mut destinations = HashSet::<PathBuf>::new();
    let mut changed_ids = HashSet::new();

    for change in request.changes {
        validate_cleanup_change(&change)?;
        if !changed_ids.insert(change.track_id) {
            return Err(format!("Track {} appears more than once", change.track_id));
        }

        let current = by_id
            .get(&change.track_id)
            .ok_or_else(|| format!("Track {} was not found", change.track_id))?;

        if current.updated_at != change.expected_updated_at {
            return Err(format!(
                "“{}” changed after these suggestions were created",
                current.title
            ));
        }

        let identity = match (
            change.recording_id,
            change.release_track_id,
            change.release_id,
            change.release_group_id,
        ) {
            (
                Some(recording_id),
                Some(release_track_id),
                Some(release_id),
                Some(release_group_id),
            ) if !recording_id.is_empty() && !release_id.is_empty() => Some(MusicBrainzMatch {
                track_id: change.track_id,
                recording_id,
                release_track_id,
                release_id,
                release_group_id,
            }),
            _ => None,
        };
        let update = TrackUpdate {
            id: change.track_id,
            title: change.title,
            artist: change.artist,
            album_artist: change.album_artist,
            album: change.album,
            track_num: change.track_num,
            tags: current.tags.clone(),
        };
        let destination = library::planned_path(current, &update)?;
        let current_path = PathBuf::from(&current.file_path);

        if !destinations.insert(destination.clone()) {
            return Err(format!(
                "More than one track would be written to {}",
                destination.display()
            ));
        }

        if destination != current_path && destination.exists() {
            return Err(format!(
                "A file already exists at {}",
                destination.display()
            ));
        }

        updates.push((update, identity, current.clone()));
    }

    let mut artwork_files = Vec::new();
    let mut warnings = Vec::new();

    for artwork in request.artwork {
        if !changed_ids.contains(&artwork.track_id) {
            return Err("Artwork must belong to an accepted track".into());
        }

        match client.download_cover_art(&artwork.artwork_url) {
            Ok(bytes) => artwork_files.push((artwork.track_id, bytes)),
            Err(error) => warnings.push(error),
        }
    }

    let transaction = conn.transaction().map_err(|error| error.to_string())?;
    let mut applied = Vec::new();
    for (update, identity, original) in updates {
        let track_id = update.id;
        if let Err(error) = library::update_and_organize(&transaction, update.clone()) {
            rollback_cleanup_updates(&transaction, &applied, Some((&original, &update)));
            return Err(error);
        }
        let identity_result = if let Some(identity) = identity {
            db::upsert_musicbrainz_match(&transaction, &identity)
        } else {
            db::clear_musicbrainz_match(&transaction, track_id)
        };
        if let Err(error) = identity_result {
            rollback_cleanup_updates(&transaction, &applied, Some((&original, &update)));
            return Err(error);
        }
        applied.push((original, update));
    }
    transaction.commit().map_err(|error| error.to_string())?;

    for (track_id, bytes) in artwork_files {
        if let Err(error) = library::replace_album_cover_bytes(conn, track_id, &bytes) {
            warnings.push(format!(
                "Metadata was applied, but artwork could not be updated: {error}"
            ));
        }
    }

    Ok(ApplyCleanupResult {
        tracks: db::list(conn)?,
        warnings,
    })
}

fn candidates_for_track(
    track: &Track,
    identities: &[SourceIdentity],
    recordings: Vec<Recording>,
    index: &LibraryIndex,
    hints: &MatchingHints,
) -> Vec<Candidate> {
    let mut by_release: HashMap<String, Candidate> = HashMap::new();

    for recording in recordings {
        let recording_artist = artist_credit(&recording.artist_credit);

        for release in &recording.releases {
            let release_album_artist = artist_credit(&release.artist_credit);
            if !release_matches_hints(&release.title, &release_album_artist, hints) {
                continue;
            }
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
            let album_artist = release_album_artist;
            let artist = preferred_artist(&recording_artist, index);
            let (album, album_artist, library_match_count) =
                preferred_album(&release.title, &album_artist, index);
            let title = if release_track.0.title.trim().is_empty() {
                recording.title.trim().to_string()
            } else {
                release_track.0.title.trim().to_string()
            };
            let duration = release_track.0.length.or(recording.length);
            let known_release_count = index
                .known_releases
                .get(&release.id)
                .map(|identity| identity.track_count)
                .unwrap_or_default();
            let base_score = candidate_score(
                track,
                identities,
                &recording,
                release,
                &title,
                &recording_artist,
                duration,
                library_match_count,
                known_release_count,
            );
            let candidate = Candidate {
                recording_id: recording.id.clone(),
                release_track_id: release_track.0.id.clone(),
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
    known_release_count: usize,
) -> f64 {
    let title_score = identities
        .iter()
        .map(|identity| title_similarity(&identity.title, title))
        .chain(std::iter::once(title_similarity(&track.title, title)))
        .fold(0.0, f64::max);
    let artist_score = identities
        .iter()
        .filter(|identity| !identity.artist.is_empty())
        .map(|identity| similarity(&identity.artist, artist))
        .fold(0.55, f64::max);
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
    let known_release_bonus = (known_release_count.min(6) as f64) * 0.02;

    (title_score * 0.55
        + duration_score * 0.20
        + musicbrainz_score * 0.12
        + release_score * 0.08
        + artist_score * 0.05
        + current_album_bonus
        + library_bonus
        + known_release_bonus)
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
    fn new(tracks: &[Track], musicbrainz_matches: &[MusicBrainzMatch]) -> Self {
        let mut index = Self::default();
        let tracks_by_id = tracks
            .iter()
            .map(|track| (track.id, track))
            .collect::<HashMap<_, _>>();

        for identity in musicbrainz_matches {
            index
                .musicbrainz_by_track
                .insert(identity.track_id, identity.clone());
            let Some(track) = tracks_by_id.get(&identity.track_id) else {
                continue;
            };
            let release = index
                .known_releases
                .entry(identity.release_id.clone())
                .or_insert_with(|| KnownReleaseIdentity {
                    release_id: identity.release_id.clone(),
                    album: track.album.clone(),
                    album_artist: track.album_artist.clone(),
                    track_count: 0,
                });
            release.track_count += 1;
        }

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

fn matching_context_key(track: &Track, identities: &[SourceIdentity]) -> String {
    if !track.album_artist.trim().is_empty()
        && !track.album_artist.eq_ignore_ascii_case("Unknown Artist")
    {
        return normalize(&track.album_artist);
    }

    if let Some(identity) = identities
        .iter()
        .find(|identity| is_reliable_artist(&identity.artist))
    {
        return normalize(&identity.artist);
    }

    if is_reliable_artist(&track.artist) {
        return normalize(&track.artist);
    }

    format!("track:{}", track.id)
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

fn recording_query(identities: &[SourceIdentity], hints: &MatchingHints) -> String {
    identities
        .iter()
        .take(3)
        .map(|identity| {
            let mut terms = vec![format!("recording:\"{}\"", lucene_phrase(&identity.title))];

            if !identity.artist.trim().is_empty() {
                terms.push(format!("artist:\"{}\"", lucene_phrase(&identity.artist)));
            }
            if !hints.album.trim().is_empty() {
                terms.push(format!("release:\"{}\"", lucene_phrase(&hints.album)));
            }

            format!("({})", terms.join(" AND "))
        })
        .collect::<Vec<_>>()
        .join(" OR ")
}

fn release_matches_hints(album: &str, album_artist: &str, hints: &MatchingHints) -> bool {
    (hints.album.trim().is_empty() || similarity(&hints.album, album) >= 0.9)
        && (hints.album_artist.trim().is_empty()
            || similarity(&hints.album_artist, album_artist) >= 0.9)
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

fn title_similarity(source: &str, candidate: &str) -> f64 {
    let source = normalize(source);
    let candidate = normalize(candidate);

    if source.is_empty() || candidate.is_empty() {
        return 0.0;
    }
    if source == candidate {
        return 1.0;
    }

    let candidate_is_substantial = candidate.len() >= 4 || candidate.contains(' ');
    let source_is_substantial = source.len() >= 4 || source.contains(' ');
    let padded_source = format!(" {source} ");
    let padded_candidate = format!(" {candidate} ");

    if candidate_is_substantial && padded_source.contains(&padded_candidate) {
        return 0.99;
    }
    if source_is_substantial && padded_candidate.contains(&padded_source) {
        return 0.97;
    }

    jaro_winkler(&source, &candidate)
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
        && normalized != "music"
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
    fn explicit_release_matches_distinct_tracks_across_vinyl_sides() {
        let release = serde_json::from_value(serde_json::json!({
            "id": "release", "title": "Anthology", "artist-credit": [{"name": "Foo Fighters"}],
            "release-group": {"id": "group"},
            "media": [
                {"position": 1, "tracks": [
                    {"id": "track-one", "position": 1, "title": "Everlong", "length": 250000,
                     "recording": {"id": "one", "title": "Everlong", "artist-credit": [{"name": "Foo Fighters"}]}},
                    {"id": "track-two", "position": 2, "title": "My Hero", "length": 260000,
                     "recording": {"id": "two", "title": "My Hero", "artist-credit": [{"name": "Foo Fighters"}]}}
                ]},
                {"position": 2, "tracks": [
                    {"id": "track-three", "position": 1, "title": "Everlong (acoustic)", "length": 250000,
                     "recording": {"id": "three", "title": "Everlong (acoustic)", "artist-credit": [{"name": "Foo Fighters"}]}}
                ]}
            ]
        })).unwrap();
        let make_track = |id, title: &str| Track {
            id,
            title: title.into(),
            file_path: String::new(),
            artist: String::new(),
            album_artist: String::new(),
            album: "Unsorted Tracks".into(),
            track_num: None,
            duration_secs: 250,
            format: "MP3".into(),
            tags: vec![],
            imported_at: 0,
            updated_at: 0,
            cover_data_url: None,
        };
        let targets = vec![
            make_track(1, "Everlong"),
            make_track(2, "Everlong (acoustic)"),
            make_track(3, "Unrelated song"),
            make_track(4, "Everlong"),
        ];
        let persisted = MusicBrainzMatch {
            track_id: 3,
            recording_id: "two".into(),
            release_track_id: "track-two".into(),
            release_id: "release".into(),
            release_group_id: "group".into(),
        };
        let index = LibraryIndex::new(&targets, &[persisted]);
        let plan = match_release(
            release,
            &targets,
            &index,
            &MatchingHints {
                album_artist: "Foo Fighters".into(),
                album: "Anthology".into(),
                release_url: String::new(),
            },
        );
        assert_eq!(plan.suggestions.len(), 1);
        assert_eq!(plan.suggestions[0].tracks.len(), 3);
        assert_eq!(plan.suggestions[0].tracks[1].suggested.title, "My Hero");
        assert_eq!(plan.suggestions[0].tracks[2].suggested.track_num, Some(3));
        assert_eq!(plan.unmatched.len(), 1);
    }

    #[test]
    fn explicit_release_matches_vulfpeck_youtube_downloads() {
        let titles = [
            ("The Sweet Science", 116_u64),
            ("Animal Spirits", 191),
            ("Dean Town", 213),
            ("Conscious Club", 200),
            ("El Chepe", 288),
            ("1 for 1, DiMaggio", 189),
            ("Daddy, He Got a Tesla", 205),
            ("Margery, My First Car", 232),
            ("Aunt Leslie", 229),
            ("Cory Wong", 247),
        ];
        let release_tracks = titles
            .iter()
            .enumerate()
            .map(|(index, (title, duration))| {
                serde_json::json!({
                    "id": format!("track-{index}"),
                    "position": index + 1,
                    "title": title,
                    "length": duration * 1000,
                    "artist-credit": [{"name": "Vulfpeck"}],
                    "recording": {
                        "id": format!("recording-{index}"),
                        "title": title,
                        "length": duration * 1000,
                        "artist-credit": [{"name": "Vulfpeck"}]
                    }
                })
            })
            .collect::<Vec<_>>();
        let release = serde_json::from_value(serde_json::json!({
            "id": "07313545-0ce4-446a-8513-e457bed2486f",
            "title": "The Beautiful Game",
            "artist-credit": [{"name": "Vulfpeck"}],
            "release-group": {"id": "517f94e6-45cd-4a7e-ab4a-07583afcf76c"},
            "media": [{"position": 1, "tracks": release_tracks}]
        }))
        .unwrap();
        let targets = titles
            .iter()
            .enumerate()
            .map(|(index, (title, duration))| Track {
                id: index as i64 + 1,
                title: if *title == "Conscious Club" {
                    title.to_string()
                } else {
                    format!("VULFPECK /// {title}")
                },
                artist: if *title == "Conscious Club" {
                    "Vulfpeck, Laura Mace, Jack Stratton".into()
                } else {
                    "Vulf".into()
                },
                album_artist: String::new(),
                album: "Unsorted Tracks".into(),
                track_num: None,
                duration_secs: *duration,
                file_path: String::new(),
                format: "MP3".into(),
                tags: vec![],
                imported_at: 0,
                updated_at: 0,
                cover_data_url: None,
            })
            .collect::<Vec<_>>();
        let index = LibraryIndex::new(&targets, &[]);
        let plan = match_release(
            release,
            &targets,
            &index,
            &MatchingHints {
                release_url: "07313545-0ce4-446a-8513-e457bed2486f".into(),
                ..MatchingHints::default()
            },
        );

        assert_eq!(plan.suggestions.len(), 1);
        assert_eq!(plan.suggestions[0].tracks.len(), 10);
        assert!(plan.unmatched.is_empty());
    }

    #[test]
    fn noisy_titles_match_contained_musicbrainz_titles() {
        assert!(
            title_similarity(
                "VULFPECK /// Animal Spirits (Official Audio) [HD]",
                "Animal Spirits"
            ) >= 0.98
        );
        assert!(
            title_similarity(
                "Upload 2016 - 1 for 1, DiMaggio | fan channel",
                "1 for 1, DiMaggio"
            ) >= 0.98
        );
        assert!(title_similarity("Dean Town", "Disco Ulysses") < 0.7);
    }

    #[test]
    fn generic_music_artist_uses_title_credit_for_context() {
        let known = Track {
            id: 1,
            file_path: String::new(),
            title: "Everlong".into(),
            artist: "Foo Fighters".into(),
            album_artist: "Foo Fighters".into(),
            album: "The Essential Foo Fighters".into(),
            track_num: None,
            duration_secs: 250,
            format: "MP3".into(),
            tags: vec![],
            imported_at: 0,
            updated_at: 0,
            cover_data_url: None,
        };
        let downloaded = Track {
            id: 2,
            title: "Foo Fighters - My Hero".into(),
            artist: "Music".into(),
            album_artist: String::new(),
            album: "Unsorted Tracks".into(),
            ..known.clone()
        };
        let index = LibraryIndex::new(&[known], &[]);
        let identities = source_identities(&downloaded, &index);

        assert!(!is_reliable_artist("Music"));
        assert_eq!(
            matching_context_key(&downloaded, &identities),
            "foo fighters"
        );
    }

    #[test]
    fn indexes_previously_confirmed_releases() {
        let track = Track {
            id: 7,
            file_path: String::new(),
            title: "Everlong".into(),
            artist: "Foo Fighters".into(),
            album_artist: "Foo Fighters".into(),
            album: "The Essential Foo Fighters".into(),
            track_num: Some(1),
            duration_secs: 250,
            format: "MP3".into(),
            tags: vec![],
            imported_at: 0,
            updated_at: 0,
            cover_data_url: None,
        };
        let identity = MusicBrainzMatch {
            track_id: 7,
            recording_id: "recording".into(),
            release_track_id: "release-track".into(),
            release_id: "release".into(),
            release_group_id: "release-group".into(),
        };
        let index = LibraryIndex::new(&[track], &[identity]);

        assert_eq!(index.known_releases["release"].track_count, 1);
        assert_eq!(index.musicbrainz_by_track[&7].recording_id, "recording");
    }

    #[test]
    fn rejects_incomplete_or_invalid_cleanup_identities() {
        let mut change = CleanupTrackChange {
            track_id: 1,
            expected_updated_at: 0,
            recording_id: Some("recording".into()),
            release_track_id: None,
            release_id: None,
            release_group_id: None,
            title: "Everlong".into(),
            artist: "Foo Fighters".into(),
            album_artist: "Foo Fighters".into(),
            album: "The Essential Foo Fighters".into(),
            track_num: Some(1),
        };
        assert!(validate_cleanup_change(&change).is_err());

        change.recording_id = None;
        assert!(validate_cleanup_change(&change).is_ok());
        change.track_num = Some(0);
        assert!(validate_cleanup_change(&change).is_err());
    }

    #[test]
    fn validates_release_links() {
        use crate::musicbrainz::release_id;
        assert_eq!(
            release_id("https://musicbrainz.org/release/1bd1f882-3c91-409d-aa67-0e8927782300")
                .unwrap(),
            "1bd1f882-3c91-409d-aa67-0e8927782300"
        );
        assert!(
            release_id("https://example.com/release/1bd1f882-3c91-409d-aa67-0e8927782300").is_err()
        );
        assert!(release_id(
            "https://musicbrainz.org/release-group/1bd1f882-3c91-409d-aa67-0e8927782300"
        )
        .is_err());
        assert!(release_id("Foo Fighters").is_err());
    }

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
            imported_at: 0,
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
