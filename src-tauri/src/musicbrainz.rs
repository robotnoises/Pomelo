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
            image
                .thumbnails
                .as_ref()
                .and_then(|thumbnails| {
                    thumbnails
                        .five_hundred
                        .clone()
                        .or_else(|| thumbnails.large.clone())
                })
                .unwrap_or_else(|| image.image.clone())
        }))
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

                    self.cache
                        .lock()
                        .map_err(|_| "MusicBrainz cache lock failed")?
                        .insert(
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
