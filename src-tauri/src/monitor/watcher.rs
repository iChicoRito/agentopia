//! Filesystem watcher for session data: batches changed paths and hands them to the runtime.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};

use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use tokio::sync::mpsc;

pub const DEBOUNCE_MS: u64 = 150;

/// Files the adapters read: JSONL transcripts, subagent meta files, live session registry files,
/// and the SQLite databases of OpenCode and Hermes (their WAL and shared-memory sidecars too).
pub fn is_watched_file(path: &Path) -> bool {
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
    if name.ends_with(".jsonl")
        || name.ends_with(".meta.json")
        || matches!(
            name,
            "opencode.db"
                | "opencode.db-wal"
                | "state.db"
                | "state.db-wal"
                | "state.db-shm"
        )
    {
        return true;
    }
    name.ends_with(".json") && path.parent().and_then(Path::file_name).is_some_and(|d| d == "sessions")
}

/// Dropping this stops watching.
pub struct WatcherHandle {
    watcher: RecommendedWatcher,
}

impl WatcherHandle {
    pub fn add_root(&mut self, root: &Path) -> notify::Result<()> {
        self.watcher.watch(root, RecursiveMode::Recursive)
    }
}

/// Watches `roots` recursively; sends each batch of changed watched files at most every DEBOUNCE_MS.
/// A root that cannot be watched is logged and skipped; the periodic rescan still covers it.
pub fn spawn(roots: &[PathBuf], tx: mpsc::Sender<Vec<PathBuf>>) -> notify::Result<WatcherHandle> {
    let (raw_tx, raw_rx) = std::sync::mpsc::channel::<PathBuf>();
    let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| match res {
        Ok(event) => {
            for path in event.paths.into_iter().filter(|p| is_watched_file(p)) {
                let _ = raw_tx.send(path);
            }
        }
        Err(e) => tracing::warn!(error = %e, "file watcher error"),
    })?;
    for root in roots {
        if let Err(e) = watcher.watch(root, RecursiveMode::Recursive) {
            tracing::warn!(root = %crate::monitor::log_path::log_path(root), error = %e, "cannot watch folder");
        }
    }
    std::thread::Builder::new()
        .name("watch-debounce".into())
        .spawn(move || debounce(raw_rx, tx))
        .map_err(notify::Error::io)?;
    Ok(WatcherHandle { watcher })
}

/// Ends when the watcher is dropped (sender gone) or the runtime stops listening.
fn debounce(rx: Receiver<PathBuf>, tx: mpsc::Sender<Vec<PathBuf>>) {
    while let Ok(first) = rx.recv() {
        let mut batch = HashSet::from([first]);
        let deadline = Instant::now() + Duration::from_millis(DEBOUNCE_MS);
        while let Some(left) = deadline.checked_duration_since(Instant::now()) {
            match rx.recv_timeout(left) {
                Ok(path) => {
                    batch.insert(path);
                }
                Err(RecvTimeoutError::Timeout) => break,
                Err(RecvTimeoutError::Disconnected) => break,
            }
        }
        if tx.blocking_send(batch.into_iter().collect()).is_err() {
            return;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn watched_files_are_transcripts_meta_and_session_files() {
        assert!(is_watched_file(Path::new(r"C:\c\projects\p\s1.jsonl")));
        assert!(is_watched_file(Path::new(r"C:\c\projects\p\s1\subagents\agent-a1.meta.json")));
        assert!(is_watched_file(Path::new(r"C:\c\sessions\4242.json")));
        assert!(!is_watched_file(Path::new(r"C:\c\sessions\4242.abc.key")));
        assert!(!is_watched_file(Path::new(r"C:\c\projects\p\s1\tool-results\x.txt")));
        assert!(!is_watched_file(Path::new(r"C:\c\settings.json")));
    }

    #[test]
    fn opencode_database_and_its_wal_are_watched() {
        assert!(is_watched_file(Path::new(r"C:\u\.local\share\opencode\opencode.db-wal")));
        assert!(is_watched_file(Path::new(r"C:\u\.local\share\opencode\opencode.db")));
        assert!(!is_watched_file(Path::new(r"C:\u\.local\share\opencode\opencode.db-shm")));
        assert!(!is_watched_file(Path::new(r"C:\u\.local\share\opencode\snapshot\x.db")));
    }

    #[test]
    fn hermes_database_sidecars_are_watched() {
        assert!(is_watched_file(Path::new(r"C:\u\AppData\Local\hermes\state.db")));
        assert!(is_watched_file(Path::new(r"C:\u\AppData\Local\hermes\state.db-wal")));
        assert!(is_watched_file(Path::new(r"C:\u\AppData\Local\hermes\state.db-shm")));
        assert!(is_watched_file(Path::new(r"C:\u\AppData\Local\hermes\profiles\work\state.db-wal")));
        assert!(!is_watched_file(Path::new(r"C:\u\AppData\Local\hermes\other.db")));
    }

    #[tokio::test]
    async fn watcher_reports_new_jsonl_file() {
        let dir = tempfile::tempdir().unwrap();
        let (tx, mut rx) = mpsc::channel(16);
        let _handle = spawn(&[dir.path().to_path_buf()], tx).unwrap();
        tokio::time::sleep(Duration::from_millis(200)).await;
        std::fs::write(dir.path().join("ignored.txt"), "x").unwrap();
        let file = dir.path().join("s1.jsonl");
        std::fs::write(&file, "{}\n").unwrap();
        let batch = tokio::time::timeout(Duration::from_secs(5), rx.recv()).await.expect("no batch in 5 s").unwrap();
        let names: Vec<_> = batch.iter().filter_map(|p| p.file_name()).collect();
        assert!(names.iter().any(|n| *n == "s1.jsonl"), "{batch:?}");
        assert!(!names.iter().any(|n| *n == "ignored.txt"), "{batch:?}");
    }
}
