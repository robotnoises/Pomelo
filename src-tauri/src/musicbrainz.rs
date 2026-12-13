use reqwest::blocking::Client as HttpClient;
use serde::de::DeserializeOwned;
use serde::Deserialize;
use std::{
    collections::HashMap,
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};

const API_ROOT: &str = "https://musicbrainz.org/ws/2";
const COVER_ART_ROOT: &str = "https://coverartarchive.org";
const MIN_REQUEST_INTERVAL: Duration = Duration::from_millis(1100);
const CACHE_TTL: Duration = Duration::from_secs(60 * 60 * 24);
const MAX_CACHE_ENTRIES: usize = 512;

pub struct MusicBrainzClient {
    http: HttpClient,
    last_request: Mutex<Option<Instant>>,
    cache: Mutex<HashMap<String, CachedResponse>>,
}

struct CachedResponse {
    stored_at: Instant,
    body: String,
}

impl MusicBrainzClient {
    pub fn new() -> Result<Self, String> {
        let user_agent = format!(
            "Pomelo/{} (https://github.com/robotnoises/Pomelo)",
            env!("CARGO_PKG_VERSION")
        );
        let http = HttpClient::builder()
            .user_agent(user_agent)
            .timeout(Duration::from_secs(20))
            .build()
            .map_err(|error| format!("Could not create MusicBrainz client: {error}"))?;

        Ok(Self {
            http,
            last_request: Mutex::new(None),
            cache: Mutex::new(HashMap::new()),
        })
    }

    pub fn release(&self, input: &str) -> Result<ReleaseDetail, String> {
        let id = release_id(input)?;
        self.get_json(&format!(
            "{API_ROOT}/release/{id}?inc=recordings+artist-credits+release-groups&fmt=json"
        ))
    }

    pub fn search_releases(
        &self,
        album: &str,
        album_artist: &str,
    ) -> Result<Vec<ReleaseSearchResult>, String> {
        let query = format!(
            "release:\"{}\" AND artist:\"{}\"",
            lucene_phrase(album),
            lucene_phrase(album_artist)
        );
        let url = reqwest::Url::parse_with_params(
            &format!("{API_ROOT}/release/"),
            [("query", query.as_str()), ("fmt", "json"), ("limit", "6")],
        )
        .map_err(|error| error.to_string())?;
        let response: ReleaseSearchResponse = self.get_json(url.as_str())?;

        Ok(response.releases)
    }

    pub fn search_recordings(&self, query: &str) -> Result<Vec<Recording>, String> {
        let url = reqwest::Url::parse_with_params(
            &format!("{API_ROOT}/recording/"),
            [("query", query), ("fmt", "json"), ("limit", "12")],
        )
        .map_err(|error| error.to_string())?;
        let response: RecordingSearchResponse = self.get_json(url.as_str())?;

        Ok(response.recordings)
    }

    pub fn cover_art_url(&self, release_id: &str) -> Result<Option<String>, String> {
        let url = format!("{COVER_ART_ROOT}/release/{release_id}");
        let response = match self.get_json::<CoverArtResponse>(&url) {
            Ok(response) => response,
            Err(error) if error.contains("404") => return Ok(None),
            Err(error) => return Err(error),
        };

        let image = response
            .images
            .iter()
            .find(|image| image.front)
            .or_else(|| response.images.first());

        Ok(image.map(|image| {
            secure_url(
                &image
                    .thumbnails
                    .as_ref()
                    .and_then(|thumbnails| {
                        thumbnails
                            .five_hundred
                            .clone()
                            .or_else(|| thumbnails.large.clone())
                    })
                    .unwrap_or_else(|| image.image.clone()),
            )
        }))
    }

    pub fn download_cover_art(&self, url: &str) -> Result<Vec<u8>, String> {
        let parsed = reqwest::Url::parse(url).map_err(|_| "Invalid cover artwork URL")?;

        if parsed.host_str() != Some("coverartarchive.org") {
            return Err("Refusing to download artwork from an unknown host".into());
        }

        self.wait_for_rate_limit()?;
        let response = self
            .http
            .get(parsed)
            .send()
            .map_err(|error| format!("Could not download cover artwork: {error}"))?;

        if !response.status().is_success() {
            return Err(format!(
                "Cover Art Archive returned HTTP {}",
                response.status()
            ));
        }

        if response
            .content_length()
            .is_some_and(|length| length > 12_000_000)
        {
            return Err("Cover artwork is too large".into());
        }

        let bytes = response
            .bytes()
            .map_err(|error| format!("Could not read cover artwork: {error}"))?;

        if bytes.len() > 12_000_000 {
            return Err("Cover artwork is too large".into());
        }

        Ok(bytes.to_vec())
    }

    fn get_json<T: DeserializeOwned>(&self, url: &str) -> Result<T, String> {
        if let Some(body) = self.cached(url)? {
            return serde_json::from_str(&body)
                .map_err(|error| format!("Could not read cached MusicBrainz response: {error}"));
        }

        let mut last_error = None;

        for attempt in 0..2 {
            self.wait_for_rate_limit()?;

            match self.http.get(url).send() {
                Ok(response) if response.status().is_success() => {
                    let body = response
                        .text()
                        .map_err(|error| format!("Could not read MusicBrainz response: {error}"))?;
                    let parsed = serde_json::from_str(&body).map_err(|error| {
                        format!("Could not parse MusicBrainz response: {error}")
                    })?;

                    let mut cache = self
                        .cache
                        .lock()
                        .map_err(|_| "MusicBrainz cache lock failed")?;
                    if cache.len() >= MAX_CACHE_ENTRIES {
                        if let Some(oldest) = cache
                            .iter()
                            .min_by_key(|(_, response)| response.stored_at)
                            .map(|(key, _)| key.clone())
                        {
                            cache.remove(&oldest);
                        }
                    }
                    cache.insert(
                        url.to_string(),
                        CachedResponse {
                            stored_at: Instant::now(),
                            body,
                        },
                    );

                    return Ok(parsed);
                }
                Ok(response) => {
                    let status = response.status();
                    last_error = Some(format!("MusicBrainz returned HTTP {status}"));

                    if status.as_u16() != 429 && status.as_u16() != 503 {
                        break;
                    }
                }
                Err(error) => {
                    last_error = Some(format!("Could not reach MusicBrainz: {error}"));
                }
            }

            if attempt == 0 {
                thread::sleep(Duration::from_secs(2));
            }
        }

        Err(last_error.unwrap_or_else(|| "MusicBrainz request failed".into()))
    }

    fn cached(&self, url: &str) -> Result<Option<String>, String> {
        let mut cache = self
            .cache
            .lock()
            .map_err(|_| "MusicBrainz cache lock failed")?;

        cache.retain(|_, response| response.stored_at.elapsed() < CACHE_TTL);

        Ok(cache.get(url).map(|response| response.body.clone()))
    }

    fn wait_for_rate_limit(&self) -> Result<(), String> {
        let mut last_request = self
            .last_request
            .lock()
            .map_err(|_| "MusicBrainz rate-limit lock failed")?;

        if let Some(previous) = *last_request {
            let elapsed = previous.elapsed();

            if elapsed < MIN_REQUEST_INTERVAL {
                thread::sleep(MIN_REQUEST_INTERVAL - elapsed);
            }
        }

        *last_request = Some(Instant::now());
        Ok(())
    }
}

#[derive(Debug, Deserialize)]
struct ReleaseSearchResponse {
    #[serde(default)]
    releases: Vec<ReleaseSearchResult>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ReleaseSearchResult {
    pub id: String,
    #[serde(default)]
    pub score: u32,
    pub status: Option<String>,
    pub date: Option<String>,
    pub country: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RecordingSearchResponse {
    #[serde(default)]
    recordings: Vec<Recording>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Recording {
    pub id: String,
    #[serde(default)]
    pub score: u32,
    pub title: String,
    pub length: Option<u64>,
    #[serde(default, rename = "artist-credit")]
    pub artist_credit: Vec<ArtistCredit>,
    #[serde(default)]
    pub releases: Vec<Release>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ArtistCredit {
    pub name: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Release {
    pub id: String,
    pub title: String,
    pub status: Option<String>,
    pub date: Option<String>,
    pub country: Option<String>,
    #[serde(default, rename = "artist-credit")]
    pub artist_credit: Vec<ArtistCredit>,
    #[serde(rename = "release-group")]
    pub release_group: Option<ReleaseGroup>,
    #[serde(default)]
    pub media: Vec<Medium>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ReleaseGroup {
    pub id: String,
    #[serde(default, rename = "primary-type")]
    pub primary_type: Option<String>,
    #[serde(default, rename = "secondary-types")]
    pub secondary_types: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Medium {
    #[serde(default, rename = "track-offset")]
    pub track_offset: u32,
    #[serde(default)]
    pub track: Vec<ReleaseTrack>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ReleaseTrack {
    #[serde(default)]
    pub id: String,
    pub number: String,
    pub title: String,
    pub length: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct CoverArtResponse {
    #[serde(default)]
    images: Vec<CoverArtImage>,
}

#[derive(Debug, Deserialize)]
struct CoverArtImage {
    image: String,
    #[serde(default)]
    front: bool,
    thumbnails: Option<CoverArtThumbnails>,
}

#[derive(Debug, Deserialize)]
struct CoverArtThumbnails {
    #[serde(rename = "500")]
    five_hundred: Option<String>,
    large: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ReleaseDetail {
    pub id: String,
    pub title: String,
    pub date: Option<String>,
    pub country: Option<String>,
    #[serde(rename = "artist-credit")]
    pub artist_credit: Vec<ArtistCredit>,
    #[serde(rename = "release-group")]
    pub release_group: ReleaseGroup,
    pub media: Vec<ReleaseMedium>,
}

#[derive(Debug, Deserialize)]
pub struct ReleaseMedium {
    pub position: u32,
    pub tracks: Vec<DetailTrack>,
}

#[derive(Debug, Deserialize)]
pub struct DetailTrack {
    #[serde(default)]
    pub id: String,
    pub position: u32,
    pub title: String,
    pub length: Option<u64>,
    pub recording: Recording,
    #[serde(default, rename = "artist-credit")]
    pub artist_credit: Vec<ArtistCredit>,
}

pub fn release_id(input: &str) -> Result<String, String> {
    let input = input.trim();
    let id = if input.contains("://") {
        let url = reqwest::Url::parse(input).map_err(|_| "Invalid MusicBrainz release URL")?;
        if url.host_str() != Some("musicbrainz.org") || !["https", "http"].contains(&url.scheme()) {
            return Err("Use a musicbrainz.org release URL".into());
        }
        let segments: Vec<_> = url.path().trim_matches('/').split('/').collect();
        if segments.len() != 2 || segments[0] != "release" {
            return Err("Use a release URL, not an artist or release-group URL".into());
        }
        segments[1].to_string()
    } else {
        input.to_string()
    };
    if id.len() != 36
        || !id.chars().enumerate().all(|(i, c)| {
            if [8, 13, 18, 23].contains(&i) {
                c == '-'
            } else {
                c.is_ascii_hexdigit()
            }
        })
    {
        return Err("Enter a MusicBrainz release URL or release ID".into());
    }
    Ok(id.to_lowercase())
}

fn lucene_phrase(value: &str) -> String {
    value.replace('\\', "\\\\").replace('"', "\\\"")
}

fn secure_url(url: &str) -> String {
    url.strip_prefix("http://")
        .map(|value| format!("https://{value}"))
        .unwrap_or_else(|| url.to_string())
}
