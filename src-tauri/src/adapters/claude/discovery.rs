//! Where Claude Code keeps its data: `~/.claude`, Orca's per-profile config dirs, and any
//! `CLAUDE_CONFIG_DIR` seen on a running Claude process.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

/// Existing config dirs, each listed once even when spelled differently.
pub fn claude_config_dirs(home: &Path, appdata: Option<&Path>, extra: &[PathBuf]) -> Vec<PathBuf> {
    let mut candidates = vec![home.join(".claude")];
    if let Some(appdata) = appdata
        && let Ok(profiles) = std::fs::read_dir(appdata.join("orca").join("claude-profiles")) {
            candidates.extend(profiles.flatten().map(|p| p.path().join("home")));
        }
    candidates.extend(extra.iter().cloned());
    existing_unique_dirs(candidates)
}

/// `projects` and `sessions` dirs to watch. Orca links every profile's `projects` to the same
/// folder, so roots are deduped by their real (canonical) location.
pub fn watch_roots(config_dirs: &[PathBuf]) -> Vec<PathBuf> {
    existing_unique_dirs(config_dirs.iter().flat_map(|d| [d.join("projects"), d.join("sessions")]))
}

/// Keeps the first spelling of each existing directory.
fn existing_unique_dirs(paths: impl IntoIterator<Item = PathBuf>) -> Vec<PathBuf> {
    let mut seen = HashSet::new();
    paths
        .into_iter()
        .filter(|p| match std::fs::canonicalize(p) {
            Ok(real) => real.is_dir() && seen.insert(real),
            Err(_) => false,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mkdir(p: &Path) -> PathBuf {
        std::fs::create_dir_all(p).unwrap();
        p.to_path_buf()
    }

    #[test]
    fn config_dirs_include_orca_profiles() {
        let home = tempfile::tempdir().unwrap();
        let appdata = tempfile::tempdir().unwrap();
        let claude = mkdir(&home.path().join(".claude"));
        let p1 = mkdir(&appdata.path().join("orca/claude-profiles/p1/home"));
        let p2 = mkdir(&appdata.path().join("orca/claude-profiles/p2/home"));
        mkdir(&appdata.path().join("orca/claude-profiles/p3")); // profile without a home dir
        std::fs::write(appdata.path().join("orca/claude-profiles/selected-host"), "x").unwrap();

        let mut dirs = claude_config_dirs(home.path(), Some(appdata.path()), &[]);
        dirs.sort();
        let mut expected = vec![claude, p1, p2];
        expected.sort();
        assert_eq!(dirs, expected);
    }

    #[test]
    fn config_dirs_dedupe_same_canonical_path() {
        let home = tempfile::tempdir().unwrap();
        let claude = mkdir(&home.path().join(".claude"));
        let extra = vec![claude.join("."), home.path().join("missing")];
        assert_eq!(claude_config_dirs(home.path(), None, &extra), vec![claude]);
    }

    #[test]
    fn watch_roots_list_existing_projects_and_sessions() {
        let home = tempfile::tempdir().unwrap();
        let a = mkdir(&home.path().join("a"));
        let b = mkdir(&home.path().join("b"));
        let a_projects = mkdir(&a.join("projects"));
        let a_sessions = mkdir(&a.join("sessions"));
        let b_sessions = mkdir(&b.join("sessions"));
        let roots = watch_roots(&[a.clone(), b.clone(), a.clone()]);
        let canon = |p: &Path| std::fs::canonicalize(p).unwrap();
        let mut got: Vec<PathBuf> = roots.iter().map(|p| canon(p)).collect();
        got.sort();
        let mut expected = vec![canon(&a_projects), canon(&a_sessions), canon(&b_sessions)];
        expected.sort();
        assert_eq!(got, expected);
    }

    #[cfg(windows)]
    #[test]
    fn watch_roots_dedupe_junctioned_projects() {
        let home = tempfile::tempdir().unwrap();
        let real = mkdir(&home.path().join(".claude"));
        let shared = mkdir(&real.join("projects"));
        let profile = mkdir(&home.path().join("profile").join("home"));
        let link = profile.join("projects");
        let out = std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(&link)
            .arg(&shared)
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "mklink /J failed: {} {}",
            String::from_utf8_lossy(&out.stdout),
            String::from_utf8_lossy(&out.stderr)
        );
        let roots = watch_roots(&[real, profile]);
        assert_eq!(roots.len(), 1, "{roots:?}");
    }
}
