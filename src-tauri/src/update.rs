//! In-app update check and installer hand-off: ask GitHub for the newest release, compare its tag
//! with the running version, download its Windows installer and run that silently.

use std::io::Read;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::AsyncWriteExt;

/// The public repository's newest release. No token, so GitHub's normal rate limit applies.
const RELEASE_API: &str = "https://api.github.com/repos/iChicoRito/agentopia/releases/latest";
/// The one release asset an update uses: the NSIS installer the release workflow uploads.
const ASSET_NAME: &str = "Agentopia-Setup.exe";
/// Emitted while the installer downloads: `{ "downloaded": n, "total": n | null }`.
pub const PROGRESS_EVENT: &str = "update://progress";

/// One check request gets this long; a download may take as long as it keeps moving.
const CHECK_TIMEOUT: Duration = Duration::from_secs(15);
const DOWNLOAD_CONNECT_TIMEOUT: Duration = Duration::from_secs(30);
const DOWNLOAD_READ_TIMEOUT: Duration = Duration::from_secs(60);
/// The shortest gap between two progress events; the last one is always sent.
const PROGRESS_INTERVAL: Duration = Duration::from_millis(250);

const BAD_TAG: &str = "The newest release has an unexpected version tag.";
const NO_INSTALLER: &str = "The newest release has no Windows installer.";
const NO_CONNECTION: &str = "Couldn't reach GitHub. Check your connection.";
const RATE_LIMITED: &str = "GitHub is busy or the hourly update check limit is used. Try again later.";
const SAVE_ERROR: &str = "Couldn't save the update.";
const INCOMPLETE: &str = "The update download was incomplete. Try again.";
const NOT_THE_INSTALLER: &str = "The downloaded update is not the installer. Try again.";

/// The running app's version next to the newest release's.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheck {
    current_version: String,
    /// The newest release's tag without a leading `v`; `None` when nothing is published yet.
    latest_version: Option<String>,
    /// The newest release is newer than the running app and has our installer.
    available: bool,
    /// The installer's size in bytes, for the UI's progress bar.
    installer_size: Option<u64>,
}

/// A version as (major, minor, patch). One leading `v`/`V` is allowed; suffixes are not versions.
fn parse_version(text: &str) -> Option<(u64, u64, u64)> {
    let text = text.strip_prefix('v').or_else(|| text.strip_prefix('V')).unwrap_or(text);
    let mut numbers = [0u64; 3];
    for (count, part) in text.split('.').enumerate() {
        if count == 3 {
            return None; // four or more parts
        }
        numbers[count] = parse_number(part)?;
    }
    Some((numbers[0], numbers[1], numbers[2]))
}

/// A version part is digits only: no sign, no suffix, and no empty part.
fn parse_number(part: &str) -> Option<u64> {
    if part.is_empty() || !part.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    part.parse().ok()
}

/// Whether `latest` is higher than `current`. Anything that is not a version is not newer.
fn is_newer(latest: &str, current: &str) -> bool {
    let (Some(latest), Some(current)) = (parse_version(latest), parse_version(current)) else {
        return false;
    };
    latest > current
}

/// The window's view of a release JSON: `current` is the running version.
fn check_from_json(json: &str, current: &str) -> Result<UpdateCheck, String> {
    let release: serde_json::Value = serde_json::from_str(json).map_err(|_| BAD_TAG.to_string())?;
    let tag = release.get("tag_name").and_then(serde_json::Value::as_str).ok_or_else(|| BAD_TAG.to_string())?;
    let latest = tag.strip_prefix('v').or_else(|| tag.strip_prefix('V')).unwrap_or(tag);
    parse_version(latest).ok_or_else(|| BAD_TAG.to_string())?;
    let asset = installer_asset(&release);
    let available = is_newer(latest, current);
    if available && asset.is_none() {
        return Err(NO_INSTALLER.to_string());
    }
    Ok(UpdateCheck {
        current_version: current.to_string(),
        latest_version: Some(latest.to_string()),
        available,
        installer_size: asset.and_then(|a| a.get("size")).and_then(serde_json::Value::as_u64),
    })
}

/// The release asset named `ASSET_NAME`, matched case-insensitively.
fn installer_asset(release: &serde_json::Value) -> Option<&serde_json::Value> {
    release.get("assets")?.as_array()?.iter().find(|asset| {
        asset.get("name").and_then(serde_json::Value::as_str).is_some_and(|name| name.eq_ignore_ascii_case(ASSET_NAME))
    })
}

/// The installer's download URL in a release JSON.
fn installer_url(json: &str) -> Result<String, String> {
    let release: serde_json::Value = serde_json::from_str(json).map_err(|_| NO_INSTALLER.to_string())?;
    installer_asset(&release)
        .and_then(|asset| asset.get("browser_download_url"))
        .and_then(serde_json::Value::as_str)
        .map(str::to_string)
        .ok_or_else(|| NO_INSTALLER.to_string())
}

/// The release asset's size, when GitHub states one; the download is checked against it.
fn installer_size(json: &str) -> Option<u64> {
    let release: serde_json::Value = serde_json::from_str(json).ok()?;
    installer_asset(&release)?.get("size")?.as_u64()
}

/// The GitHub client, with a User-Agent naming the running version (GitHub refuses requests without one).
fn client(current: &str) -> Result<reqwest::ClientBuilder, String> {
    Ok(reqwest::Client::builder().user_agent(format!("Agentopia/{current}")))
}

/// The check client: one small request, so the whole request gets a short limit.
fn check_client(current: &str) -> Result<reqwest::Client, String> {
    client(current)?.timeout(CHECK_TIMEOUT).build().map_err(|_| NO_CONNECTION.to_string())
}

/// The download client: no limit on the whole download, so a slow 124 MB transfer still finishes;
/// a single read that stalls for a minute still fails.
fn download_client(current: &str) -> Result<reqwest::Client, String> {
    client(current)?
        .connect_timeout(DOWNLOAD_CONNECT_TIMEOUT)
        .read_timeout(DOWNLOAD_READ_TIMEOUT)
        .build()
        .map_err(|_| NO_CONNECTION.to_string())
}

/// The newest release's JSON, or `None` when nothing is published yet (GitHub answers 404).
async fn release_json(client: &reqwest::Client) -> Result<Option<String>, String> {
    let response = client
        .get(RELEASE_API)
        .header(reqwest::header::ACCEPT, "application/vnd.github+json")
        .send()
        .await
        .map_err(|_| NO_CONNECTION.to_string())?;
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }
    if matches!(response.status().as_u16(), 403 | 429) {
        return Err(RATE_LIMITED.to_string());
    }
    if !response.status().is_success() {
        return Err(NO_CONNECTION.to_string());
    }
    response.text().await.map(Some).map_err(|_| NO_CONNECTION.to_string())
}

/// The newest release compared with the running app's version. Reads nothing else, starts nothing.
pub async fn check(app: &AppHandle) -> Result<UpdateCheck, String> {
    let current = app.package_info().version.to_string();
    let Some(json) = release_json(&check_client(&current)?).await? else {
        return Ok(UpdateCheck { current_version: current, latest_version: None, available: false, installer_size: None });
    };
    check_from_json(&json, &current)
}

/// True while an installer downloads; a second download is refused.
static DOWNLOADING: AtomicBool = AtomicBool::new(false);

/// Clears [`DOWNLOADING`] on every exit path, including errors and a cancelled download.
struct Downloading;

impl Drop for Downloading {
    fn drop(&mut self) {
        DOWNLOADING.store(false, Ordering::SeqCst);
    }
}

/// Deletes the half-written `.part` file on every error path; `keep` marks a finished download.
struct PartFile {
    path: PathBuf,
    keep: bool,
}

impl Drop for PartFile {
    fn drop(&mut self) {
        if !self.keep {
            std::fs::remove_file(&self.path).ok();
        }
    }
}

/// Where the downloaded installer waits: the local app data folder's `updates` folder.
fn updates_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_local_data_dir().map(|dir| dir.join("updates")).map_err(|_| SAVE_ERROR.to_string())
}

/// Sends one progress event to the window; a missing window is not a download failure.
fn emit_progress(app: &AppHandle, downloaded: u64, total: Option<u64>) {
    if let Err(e) = app.emit(PROGRESS_EVENT, serde_json::json!({ "downloaded": downloaded, "total": total })) {
        tracing::warn!(error = %e, "cannot send the update progress");
    }
}

/// Downloads the newest release's installer into the local data folder, replacing an older copy.
pub async fn download(app: &AppHandle) -> Result<(), String> {
    if DOWNLOADING.compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst).is_err() {
        return Err("An update is already downloading.".to_string());
    }
    let _downloading = Downloading;

    let current = app.package_info().version.to_string();
    let Some(json) = release_json(&check_client(&current)?).await? else {
        return Err("No update is available.".to_string());
    };
    let url = installer_url(&json)?;

    let dir = updates_dir(app)?;
    tokio::fs::create_dir_all(&dir).await.map_err(|_| SAVE_ERROR.to_string())?;
    let part = dir.join(format!("{ASSET_NAME}.part"));
    // Removes the partial file if anything below fails.
    let mut part_file = PartFile { path: part.clone(), keep: false };
    let expected = installer_size(&json);
    let client = download_client(&current)?;
    let mut response = client.get(&url).send().await.map_err(|_| NO_CONNECTION.to_string())?;
    if !response.status().is_success() {
        return Err(NO_CONNECTION.to_string());
    }
    let total = response.content_length();
    let mut file = tokio::fs::File::create(&part).await.map_err(|_| SAVE_ERROR.to_string())?;
    let mut downloaded = 0u64;
    let mut last_sent = Instant::now();
    while let Some(chunk) = response.chunk().await.map_err(|_| NO_CONNECTION.to_string())? {
        file.write_all(&chunk).await.map_err(|_| SAVE_ERROR.to_string())?;
        downloaded += chunk.len() as u64;
        if last_sent.elapsed() >= PROGRESS_INTERVAL {
            emit_progress(app, downloaded, total);
            last_sent = Instant::now();
        }
    }
    file.flush().await.map_err(|_| SAVE_ERROR.to_string())?;
    drop(file);
    // A short or wrong body (a proxy page, a cut connection) must never become the file we run:
    // compare with the release's stated size, or with the server's length when the release has none.
    let expected = expected.or(total);
    if expected.is_some_and(|expected| downloaded != expected) {
        return Err(INCOMPLETE.to_string());
    }
    let installer = dir.join(ASSET_NAME);
    if tokio::fs::rename(&part, &installer).await.is_err() {
        // Windows refuses to replace an existing file here; the old installer is not needed.
        std::fs::remove_file(&installer).ok();
        tokio::fs::rename(&part, &installer).await.map_err(|_| SAVE_ERROR.to_string())?;
    }
    part_file.keep = true;
    emit_progress(app, downloaded, total);
    Ok(())
}

/// Runs the downloaded installer silently (`/S`: no wizard, `/R`: run the app again) and quits.
pub fn apply(app: &AppHandle) -> Result<(), String> {
    let path = updates_dir(app)?.join(ASSET_NAME);
    if !path.is_file() {
        return Err("The update is not downloaded yet.".to_string());
    }
    // Every Windows executable starts with "MZ". This catches a saved web page or a cut file
    // before the app exits for a program that would not install anything.
    let mut magic = [0u8; 2];
    std::fs::File::open(&path)
        .and_then(|mut file| file.read_exact(&mut magic))
        .map_err(|_| NOT_THE_INSTALLER.to_string())?;
    if &magic != b"MZ" {
        return Err(NOT_THE_INSTALLER.to_string());
    }
    std::process::Command::new(&path).arg("/S").arg("/R").spawn().map_err(|_| "Couldn't start the update.".to_string())?;
    // The command's reply must reach the window before the process ends, or the update looks failed.
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(1)).await;
        app.exit(0);
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A release with one installer asset.
    const RELEASE: &str = r#"{
        "tag_name": "v0.2.0",
        "assets": [
            { "name": "Agentopia-Setup.exe", "size": 12345678, "browser_download_url": "https://example.com/v0.2.0/Agentopia-Setup.exe" }
        ]
    }"#;

    #[test]
    fn a_newer_release_is_available_with_its_installer_size() {
        let check = check_from_json(RELEASE, "0.1.2").unwrap();
        assert_eq!(check.current_version, "0.1.2");
        assert_eq!(check.latest_version.as_deref(), Some("0.2.0"), "the v is stripped");
        assert!(check.available);
        assert_eq!(check.installer_size, Some(12_345_678));
    }

    #[test]
    fn the_same_version_is_not_an_update() {
        let check = check_from_json(RELEASE, "0.2.0").unwrap();
        assert!(!check.available);
        assert_eq!(check.latest_version.as_deref(), Some("0.2.0"));
        assert_eq!(check.installer_size, Some(12_345_678), "the size is reported even when nothing is newer");
    }

    #[test]
    fn an_older_release_is_not_an_update() {
        let json = r#"{"tag_name": "v0.1.1", "assets": []}"#;
        let check = check_from_json(json, "1.0.0").unwrap();
        assert!(!check.available, "an older tag is never an update");
        assert_eq!(check.latest_version.as_deref(), Some("0.1.1"));
        assert_eq!(check.installer_size, None, "no asset, no size, and no error when nothing is newer");
    }

    #[test]
    fn a_version_tag_may_have_a_v_prefix_and_two_parts() {
        assert_eq!(parse_version("1.2.3"), Some((1, 2, 3)));
        assert_eq!(parse_version("v1.2"), Some((1, 2, 0)), "a missing patch part is 0");
        assert_eq!(parse_version("V1"), Some((1, 0, 0)));
        assert_eq!(parse_version("1.2.3.4"), None, "four parts are not a version");
        assert_eq!(parse_version(""), None);
        assert_eq!(parse_version("v"), None);
        assert_eq!(parse_version("1..2"), None, "an empty part is not a version");
        assert_eq!(parse_version("1.+2"), None, "no sign is allowed");
        assert!(is_newer("v1.2", "1.1.9"));
        assert!(!is_newer("1.2", "1.2.0"));
    }

    #[test]
    fn a_prerelease_or_nonsense_tag_is_rejected() {
        assert_eq!(parse_version("0.2.0-beta.1"), None, "a suffix is not part of the version");
        let json = r#"{"tag_name": "v0.2.0-beta.1", "assets": []}"#;
        assert_eq!(check_from_json(json, "0.1.2").unwrap_err(), "The newest release has an unexpected version tag.");
        let json = r#"{"tag_name": "nightly", "assets": []}"#;
        assert_eq!(check_from_json(json, "0.1.2").unwrap_err(), "The newest release has an unexpected version tag.");
    }

    #[test]
    fn a_newer_release_without_the_installer_is_an_error() {
        let json = r#"{"tag_name": "v0.2.0", "assets": [{"name": "Agentopia_0.2.0_x64-setup.exe", "size": 7}]}"#;
        assert_eq!(check_from_json(json, "0.1.2").unwrap_err(), "The newest release has no Windows installer.");
    }

    #[test]
    fn the_installer_asset_name_is_matched_case_insensitively() {
        let json = r#"{
            "tag_name": "v0.2.0",
            "assets": [{"name": "agentopia-setup.EXE", "size": 7, "browser_download_url": "https://example.com/a.exe"}]
        }"#;
        let check = check_from_json(json, "0.1.2").unwrap();
        assert!(check.available);
        assert_eq!(check.installer_size, Some(7));
        assert_eq!(installer_url(json).unwrap(), "https://example.com/a.exe");
    }

    #[test]
    fn installer_url_is_the_installer_asset_url() {
        assert_eq!(installer_url(RELEASE).unwrap(), "https://example.com/v0.2.0/Agentopia-Setup.exe");
        let json = r#"{"tag_name": "v0.2.0", "assets": []}"#;
        assert_eq!(installer_url(json).unwrap_err(), "The newest release has no Windows installer.");
    }

    #[test]
    fn the_installer_size_is_the_assets_size() {
        assert_eq!(installer_size(RELEASE), Some(12_345_678), "the size the download is checked against");
        assert_eq!(installer_size(r#"{"tag_name": "v0.2.0", "assets": []}"#), None);
        assert_eq!(installer_size("not json"), None);
    }

    /// The real request: the platform TLS stack, the GitHub endpoint and the asset name, together.
    #[tokio::test]
    #[ignore = "live: reads the public GitHub release feed"]
    async fn the_live_release_feed_names_our_installer() {
        let client = check_client("0.0.0").expect("the GitHub client");
        let json = release_json(&client).await.expect("the feed").expect("a published release");
        parse_version(&json_tag(&json)).expect("a version tag");
        assert!(
            installer_url(&json).expect("the installer asset").starts_with("https://github.com/iChicoRito/agentopia/releases/download/"),
            "the asset URL comes from the release itself"
        );
    }

    /// The tag of a release JSON, for the live test's version assertion.
    fn json_tag(json: &str) -> String {
        let release: serde_json::Value = serde_json::from_str(json).expect("valid JSON");
        release.get("tag_name").and_then(serde_json::Value::as_str).expect("a tag").to_string()
    }
}
