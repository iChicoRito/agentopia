//! Installs, repairs and removes our hook entries in a harness's hooks file, only after the user has
//! seen the exact change. The approved file is the only harness file written; the backups and the
//! relay copy live in the app's own folders.

use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};

use anyhow::{Context, bail};
use serde::{Deserialize, Serialize};

use super::hooks_json::{self, HookSpec};
use crate::events::Harness;

/// Keep the installed hook command stable across app upgrades.
pub const RELAY_FILE: &str = "agentic-office-hook.exe";
const BUNDLED_RELAY_FILE: &str = "agentopia-hook.exe";
/// The app's identifier (tauri.conf.json): the name of its data folders.
pub const IDENTIFIER: &str = "com.agenticoffice.desktop";

/// The installer's paths for the uninstall cleanup, from the user's environment (Tauri's path API
/// needs a running app): home `USERPROFILE`, data `APPDATA\<id>`, local data `LOCALAPPDATA\<id>`.
pub fn cleanup_paths(env: impl Fn(&str) -> Option<std::ffi::OsString>, exe_dir: &Path) -> Option<HookPaths> {
    let home = PathBuf::from(env("USERPROFILE")?);
    let local = PathBuf::from(env("LOCALAPPDATA")?).join(IDENTIFIER);
    let data = PathBuf::from(env("APPDATA")?).join(IDENTIFIER);
    Some(HookPaths::new(&home, exe_dir, &local, &data))
}

/// Removes our Codex hooks and our OpenCode plugin (the uninstaller runs this), each through the
/// same preview → apply path as the Integrations screen: other tools' entries keep every byte and
/// a backup is kept. Not installed, or not ours: untouched. `Ok(true)`: something was removed.
pub fn remove_all(paths: &HookPaths, now_ms: i64) -> Vec<(Harness, anyhow::Result<bool>)> {
    [Harness::Codex, Harness::OpenCode]
        .into_iter()
        .filter_map(|harness| Some((harness, target_for(harness, paths)?)))
        .map(|(harness, target)| {
            let result = match hook_info(&target, &paths.relay_dst, None).state {
                HookState::Installed | HookState::Partial => preview(&target, HookAction::Remove).and_then(|p| {
                    if !p.changes {
                        return Ok(false);
                    }
                    apply(&target, HookAction::Remove, &p.token, paths, now_ms).map(|()| true)
                }),
                HookState::Unreadable if harness == Harness::Codex => {
                    Err(anyhow::anyhow!("cannot safely read or edit {}; it was left in place", target.file.display()))
                }
                _ => Ok(false),
            };
            (harness, result)
        })
        .collect()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HookAction {
    Install,
    Remove,
}

/// One hooks file we may edit, and what goes into it.
#[derive(Debug, Clone, PartialEq)]
pub struct HookTarget {
    pub harness: Harness,
    pub file: PathBuf,
    pub kind: HookFile,
}

#[derive(Debug, Clone, PartialEq)]
pub enum HookFile {
    /// Our entries go into another tool's JSON hooks file (Codex's `hooks.json`).
    Json(HookSpec),
    /// A whole file of our own (OpenCode's plugin): written as is, deleted on remove.
    Plugin(String),
}

/// The first line of our OpenCode plugin; a plugin file without it is not ours and never touched.
pub const PLUGIN_MARKER: &str = "Agentic Office OpenCode plugin";

/// Where the installer reads and writes.
#[derive(Debug, Clone, PartialEq)]
pub struct HookPaths {
    pub home: PathBuf,
    /// The relay that ships with the app (next to its exe).
    pub relay_src: PathBuf,
    /// The copy hooks run: a stable path, so the hook command never changes.
    pub relay_dst: PathBuf,
    pub backup_dir: PathBuf,
}

/// The exact change an install or remove would make.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HookPreview {
    pub file: String,
    pub diff: String,
    /// Names the file as it was read; apply refuses if it changed since.
    pub token: String,
    pub changes: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum HookState {
    NotInstalled,
    Installed,
    /// Some of our entries, or the relay copy, are missing: Repair puts them back.
    Partial,
    /// Not JSON, not shaped like a hooks file, or formatted by hand: never edited.
    Unreadable,
}

/// The Integrations screen's view of one hooks file.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HookInfo {
    pub file: String,
    pub state: HookState,
    /// Events that have no entry of ours.
    pub missing: Vec<String>,
    pub relay_present: bool,
    /// Newest hook message from this harness since the app started.
    pub last_hook_ms: Option<i64>,
}

/// Backups kept per harness; older ones are deleted.
const BACKUPS_KEPT: usize = 3;
/// Characters cmd.exe would read as its own syntax inside the hook command.
const CMD_SPECIAL: [char; 6] = ['%', '^', '&', '|', '<', '>'];

impl HookPaths {
    /// `exe_dir`: the folder of the running app; `local_data`/`data`: the app's own data folders.
    pub fn new(home: &Path, exe_dir: &Path, local_data: &Path, data: &Path) -> HookPaths {
        HookPaths {
            home: home.to_path_buf(),
            relay_src: exe_dir.join(BUNDLED_RELAY_FILE),
            relay_dst: local_data.join("bin").join(RELAY_FILE),
            backup_dir: data.join("hook-backups"),
        }
    }
}

/// The hook command for `harness`: Orca's form (forward slashes, unquoted) unless the path has a
/// space. Codex runs a hook as `cmd /C "<command>"`, so a quoted path keeps its spaces.
pub fn hook_command(relay: &Path, harness: Harness) -> String {
    let path = relay.to_string_lossy().replace('\\', "/");
    let path = if path.contains(' ') { format!("\"{path}\"") } else { path };
    format!("{path} {}", harness.as_str())
}

/// Codex's `~/.codex/hooks.json` and our 7 events (SessionEnd runs synchronously, as Codex requires).
pub fn codex_target(home: &Path, relay_dst: &Path) -> HookTarget {
    let events = ["SessionStart", "PreToolUse", "PermissionRequest", "PostToolUse", "SubagentStart", "SubagentStop"]
        .into_iter()
        .map(|e| (e.to_string(), true))
        .chain([("SessionEnd".to_string(), false)])
        .collect();
    HookTarget {
        harness: Harness::Codex,
        file: home.join(".codex").join("hooks.json"),
        kind: HookFile::Json(HookSpec { events, command: hook_command(relay_dst, Harness::Codex), timeout_s: 2 }),
    }
}

/// OpenCode's global plugin folder gets `agentic-office.js`, which runs our relay for each event.
pub fn opencode_target(home: &Path, relay_dst: &Path) -> HookTarget {
    // a JSON string literal is a valid JavaScript string literal
    let relay = serde_json::to_string(&relay_dst.display().to_string()).expect("a string serializes");
    HookTarget {
        harness: Harness::OpenCode,
        file: home.join(".config").join("opencode").join("plugins").join("agentic-office.js"),
        kind: HookFile::Plugin(include_str!("opencode-plugin.js").replace("\"__RELAY__\"", &relay)),
    }
}

/// The hooks file for `harness`, when Agentopia installs hooks for it (Codex hooks and the
/// OpenCode plugin; Claude Code needs none, ADR-0004).
pub fn target_for(harness: Harness, paths: &HookPaths) -> Option<HookTarget> {
    match harness {
        Harness::Codex => Some(codex_target(&paths.home, &paths.relay_dst)),
        Harness::OpenCode => Some(opencode_target(&paths.home, &paths.relay_dst)),
        _ => None,
    }
}

pub fn preview(target: &HookTarget, action: HookAction) -> anyhow::Result<HookPreview> {
    let before = read_text(&target.file)?;
    let after = edited(target, action, &before)?;
    Ok(HookPreview {
        file: target.file.display().to_string(),
        diff: hooks_json::unified_diff(&before, &after),
        token: token(&before),
        changes: after != before,
    })
}

/// Applies the previewed change: refuses when the file changed since the preview; an install first
/// puts the relay in place (nothing is written if it cannot); keeps a backup; writes atomically.
pub fn apply(target: &HookTarget, action: HookAction, token: &str, paths: &HookPaths, now_ms: i64) -> anyhow::Result<()> {
    let before = read_text(&target.file)?;
    if self::token(&before) != token {
        bail!("{} changed since the preview; review the new change", target.file.display());
    }
    let after = edited(target, action, &before)?;
    if action == HookAction::Install {
        copy_relay(&paths.relay_src, &paths.relay_dst)?;
    }
    if after == before {
        return Ok(());
    }
    if target.file.exists() {
        backup(target, &before, &paths.backup_dir, now_ms)?;
    }
    if matches!(target.kind, HookFile::Plugin(_)) && after.is_empty() {
        return std::fs::remove_file(&target.file).with_context(|| format!("cannot delete {}", target.file.display()));
    }
    if let Some(dir) = target.file.parent() {
        std::fs::create_dir_all(dir).with_context(|| format!("cannot create {}", dir.display()))?;
    }
    write_atomically(&target.file, after.as_bytes())
}

/// Replaces our relay copy when the app ships a different one (our own folder only).
pub fn refresh_relay(paths: &HookPaths) -> anyhow::Result<()> {
    copy_relay(&paths.relay_src, &paths.relay_dst)
}

pub fn hook_info(target: &HookTarget, relay_dst: &Path, last_hook_ms: Option<i64>) -> HookInfo {
    let relay_present = relay_dst.is_file();
    let spec = match &target.kind {
        HookFile::Json(spec) => spec,
        HookFile::Plugin(source) => {
            let state = match read_text(&target.file) {
                Ok(text) if text.is_empty() => HookState::NotInstalled,
                Ok(text) if text == *source && relay_present => HookState::Installed,
                // an older version of ours, or the relay it runs is gone: Repair rewrites it
                Ok(text) if is_our_plugin(&text) => HookState::Partial,
                _ => HookState::Unreadable,
            };
            return HookInfo { file: target.file.display().to_string(), state, missing: Vec::new(), relay_present, last_hook_ms };
        }
    };
    let status = read_text(&target.file).ok().and_then(|text| {
        let missing = hooks_json::hook_status(&text, spec).ok()?;
        // a file that cannot be edited without touching other entries' bytes counts as unreadable
        hooks_json::add_hooks(&text, spec).ok()?;
        Some(missing)
    });
    let (state, missing) = match status {
        None => (HookState::Unreadable, Vec::new()),
        Some(missing) if missing.len() == spec.events.len() => (HookState::NotInstalled, missing),
        Some(missing) if missing.is_empty() && relay_present => (HookState::Installed, missing),
        Some(missing) => (HookState::Partial, missing),
    };
    HookInfo { file: target.file.display().to_string(), state, missing, relay_present, last_hook_ms }
}

fn edited(target: &HookTarget, action: HookAction, before: &str) -> anyhow::Result<String> {
    let spec = match &target.kind {
        HookFile::Json(spec) => spec,
        HookFile::Plugin(source) => {
            let ours = before.is_empty() || is_our_plugin(before);
            return match action {
                HookAction::Install if ours => Ok(source.clone()),
                HookAction::Install => bail!("{} was not written by Agentopia; it is left as it is", target.file.display()),
                // removing ours deletes the file; a file of someone else's stays
                HookAction::Remove => Ok(if ours { String::new() } else { before.to_string() }),
            };
        }
    };
    let result = match action {
        HookAction::Install => {
            if spec.command.contains(CMD_SPECIAL) {
                bail!("the hook program's path has a character cmd.exe would misread: {}", spec.command);
            }
            hooks_json::add_hooks(before, spec)
        }
        HookAction::Remove => hooks_json::remove_hooks(before),
    };
    result.with_context(|| format!("{} was not changed", target.file.display()))
}

/// Our plugin says so on its first line; a file that only mentions the marker further down is not ours.
fn is_our_plugin(text: &str) -> bool {
    text.lines().next().is_some_and(|first| first.contains(PLUGIN_MARKER))
}

/// The file's text, or "" when it does not exist.
fn read_text(file: &Path) -> anyhow::Result<String> {
    match std::fs::read(file) {
        Ok(bytes) => String::from_utf8(bytes).with_context(|| format!("{} is not UTF-8 text", file.display())),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
        Err(e) => Err(e).with_context(|| format!("cannot read {}", file.display())),
    }
}

fn token(text: &str) -> String {
    let mut hasher = DefaultHasher::new();
    text.hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

fn copy_relay(src: &Path, dst: &Path) -> anyhow::Result<()> {
    let relay = std::fs::read(src).with_context(|| {
        format!(
            "the hook program {} is missing; in development build it once with `cargo build --manifest-path src-tauri/Cargo.toml --bins`",
            src.display()
        )
    })?;
    if std::fs::read(dst).is_ok_and(|copy| copy == relay) {
        return Ok(());
    }
    if let Some(dir) = dst.parent() {
        std::fs::create_dir_all(dir).with_context(|| format!("cannot create {}", dir.display()))?;
    }
    // a hook that starts during the copy must never find half a program
    write_atomically(dst, &relay)
}

fn backup(target: &HookTarget, text: &str, dir: &Path, now_ms: i64) -> anyhow::Result<()> {
    std::fs::create_dir_all(dir).with_context(|| format!("cannot create {}", dir.display()))?;
    let prefix = format!("{}-hooks.", target.harness.as_str());
    let ext = target.file.extension().and_then(|e| e.to_str()).unwrap_or("json");
    let suffix = format!(".{ext}");
    std::fs::write(dir.join(format!("{prefix}{now_ms}{suffix}")), text).context("cannot write the backup")?;
    let mut old: Vec<PathBuf> = std::fs::read_dir(dir)?
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with(&prefix) && n.ends_with(&suffix)))
        .collect();
    // names differ only in the time, and times have the same number of digits
    old.sort();
    for path in old.iter().rev().skip(BACKUPS_KEPT) {
        let _ = std::fs::remove_file(path);
    }
    Ok(())
}

/// Writes a temp file next to `file`, then renames it over `file`, so readers see the old or the new bytes.
fn write_atomically(file: &Path, bytes: &[u8]) -> anyhow::Result<()> {
    let mut tmp_name = file.as_os_str().to_owned();
    tmp_name.push(".agentic-office-tmp");
    let tmp = PathBuf::from(tmp_name);
    std::fs::write(&tmp, bytes).with_context(|| format!("cannot write {}", tmp.display()))?;
    std::fs::rename(&tmp, file).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        anyhow::Error::new(e).context(format!("cannot replace {}", file.display()))
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::integrations::hooks_json::{add_hooks, unified_diff};

    const ORCA_RTK: &str = include_str!("../../tests/fixtures/codex/hooks-orca-rtk.json");

    struct Env {
        /// Deleted when the test ends.
        _dir: tempfile::TempDir,
        paths: HookPaths,
        target: HookTarget,
    }

    impl Env {
        /// A Codex home holding the Orca + rtk hooks file, and a built relay next to the "app".
        fn new() -> Env {
            let dir = tempfile::tempdir().unwrap();
            let home = dir.path().join("home");
            std::fs::create_dir_all(home.join(".codex")).unwrap();
            std::fs::write(home.join(".codex").join("hooks.json"), ORCA_RTK).unwrap();
            let app_dir = dir.path().join("app");
            std::fs::create_dir_all(&app_dir).unwrap();
            std::fs::write(app_dir.join(BUNDLED_RELAY_FILE), b"relay v1").unwrap();
            let paths = HookPaths {
                relay_src: app_dir.join(BUNDLED_RELAY_FILE),
                relay_dst: dir.path().join("local").join("bin").join(RELAY_FILE),
                backup_dir: dir.path().join("data").join("hook-backups"),
                home: home.clone(),
            };
            let target = codex_target(&home, &paths.relay_dst);
            Env { _dir: dir, paths, target }
        }

        fn hooks_file(&self) -> String {
            std::fs::read_to_string(&self.target.file).unwrap()
        }

        fn backups(&self) -> Vec<String> {
            let mut names: Vec<String> = std::fs::read_dir(&self.paths.backup_dir)
                .map(|d| d.flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect())
                .unwrap_or_default();
            names.sort();
            names
        }

        fn run(&self, action: HookAction, now_ms: i64) -> anyhow::Result<()> {
            let preview = preview(&self.target, action)?;
            apply(&self.target, action, &preview.token, &self.paths, now_ms)
        }
    }

    /// Hand-run, for the sandboxed uninstall check: writes a user tree at `$AO_SANDBOX` with the
    /// Orca + rtk hooks plus ours, our plugin, an Orca plugin and a relay copy.
    #[test]
    #[ignore]
    fn prepare_uninstall_sandbox() {
        let root = PathBuf::from(std::env::var("AO_SANDBOX").expect("set AO_SANDBOX"));
        let paths = HookPaths::new(&root.join("home"), Path::new("unused"), &root.join("local").join(IDENTIFIER), &root.join("roaming").join(IDENTIFIER));
        std::fs::create_dir_all(paths.relay_dst.parent().unwrap()).unwrap();
        std::fs::write(&paths.relay_dst, b"sandbox relay").unwrap();
        let codex = codex_target(&paths.home, &paths.relay_dst);
        let HookFile::Json(spec) = &codex.kind else { unreachable!() };
        std::fs::create_dir_all(codex.file.parent().unwrap()).unwrap();
        std::fs::write(&codex.file, add_hooks(ORCA_RTK, spec).unwrap()).unwrap();
        let plugin = opencode_target(&paths.home, &paths.relay_dst);
        let HookFile::Plugin(source) = &plugin.kind else { unreachable!() };
        std::fs::create_dir_all(plugin.file.parent().unwrap()).unwrap();
        std::fs::write(&plugin.file, source).unwrap();
        std::fs::write(plugin.file.with_file_name("orca-opencode-status.js"), "// Orca's plugin").unwrap();
        println!("USERPROFILE={}\nAPPDATA={}\nLOCALAPPDATA={}", root.join("home").display(), root.join("roaming").display(), root.join("local").display());
    }

    /// Hand-run after the sandboxed uninstall: ours gone, everything else byte-identical, backups kept.
    #[test]
    #[ignore]
    fn check_uninstall_sandbox() {
        let root = PathBuf::from(std::env::var("AO_SANDBOX").expect("set AO_SANDBOX"));
        let home = root.join("home");
        assert_eq!(std::fs::read_to_string(home.join(".codex").join("hooks.json")).unwrap(), ORCA_RTK, "Codex hooks back to Orca + rtk only");
        let plugins = home.join(".config").join("opencode").join("plugins");
        assert!(!plugins.join("agentic-office.js").exists(), "our plugin removed");
        assert_eq!(std::fs::read_to_string(plugins.join("orca-opencode-status.js")).unwrap(), "// Orca's plugin");
        let mut backups: Vec<String> = std::fs::read_dir(root.join("roaming").join(IDENTIFIER).join("hook-backups"))
            .unwrap()
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        backups.sort();
        assert!(backups.iter().any(|b| b.starts_with("codex-hooks.")) && backups.iter().any(|b| b.starts_with("open_code-hooks.")), "{backups:?}");
        println!("sandbox uninstall OK; backups {backups:?}");
    }

    #[test]
    fn identifier_matches_tauri_conf() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
        assert_eq!(conf["identifier"], IDENTIFIER);
    }

    #[test]
    fn cleanup_paths_come_from_the_environment() {
        let env = |k: &str| match k {
            "USERPROFILE" => Some(std::ffi::OsString::from(r"C:\Users\u")),
            "APPDATA" => Some(std::ffi::OsString::from(r"C:\Users\u\AppData\Roaming")),
            "LOCALAPPDATA" => Some(std::ffi::OsString::from(r"C:\Users\u\AppData\Local")),
            _ => None,
        };
        let p = cleanup_paths(env, Path::new(r"C:\apps\Agentic Office")).unwrap();
        assert_eq!(p.home, Path::new(r"C:\Users\u"));
        assert_eq!(p.relay_src, Path::new(r"C:\apps\Agentic Office").join("agentopia-hook.exe"));
        assert_eq!(p.relay_dst, Path::new(r"C:\Users\u\AppData\Local\com.agenticoffice.desktop\bin").join(RELAY_FILE));
        assert_eq!(p.backup_dir, Path::new(r"C:\Users\u\AppData\Roaming\com.agenticoffice.desktop\hook-backups"));
        assert!(cleanup_paths(|_| None, Path::new("x")).is_none(), "no user folders: nothing to clean");
    }

    #[test]
    fn remove_all_removes_only_our_codex_hooks_and_plugin() {
        let env = Env::new();
        env.run(HookAction::Install, 1_000).unwrap();
        let plugin = opencode_target(&env.paths.home, &env.paths.relay_dst);
        let p = preview(&plugin, HookAction::Install).unwrap();
        apply(&plugin, HookAction::Install, &p.token, &env.paths, 1_001).unwrap();
        let orca_plugin = plugin.file.with_file_name("orca-opencode-status.js");
        std::fs::write(&orca_plugin, "// Orca's plugin").unwrap();

        let results = remove_all(&env.paths, 2_000);
        assert!(matches!(results[..], [(Harness::Codex, Ok(true)), (Harness::OpenCode, Ok(true))]), "{results:?}");
        assert_eq!(env.hooks_file(), ORCA_RTK, "Orca's and rtk's entries byte-identical, ours gone");
        assert!(!plugin.file.exists(), "our plugin is deleted");
        assert_eq!(std::fs::read_to_string(&orca_plugin).unwrap(), "// Orca's plugin");
        let backups = env.backups();
        assert!(backups.contains(&"codex-hooks.2000.json".to_string()) && backups.contains(&"open_code-hooks.2000.js".to_string()), "{backups:?}");
    }

    #[test]
    fn remove_all_reports_unreadable_codex_hooks_and_still_removes_our_plugin() {
        let env = Env::new();
        let codex = target_for(Harness::Codex, &env.paths).unwrap();
        let plugin = target_for(Harness::OpenCode, &env.paths).unwrap();
        let malformed = b"{\"hooks\":";
        std::fs::create_dir_all(codex.file.parent().unwrap()).unwrap();
        std::fs::write(&codex.file, malformed).unwrap();
        let install = preview(&plugin, HookAction::Install).unwrap();
        apply(&plugin, HookAction::Install, &install.token, &env.paths, 1_000).unwrap();

        let results = remove_all(&env.paths, 2_000);
        assert!(results.iter().any(|(h, result)| *h == Harness::Codex && result.is_err()));
        assert!(results.iter().any(|(h, result)| *h == Harness::OpenCode && matches!(result, Ok(true))));
        assert_eq!(std::fs::read(&codex.file).unwrap(), malformed);
        assert!(!plugin.file.exists());
    }

    #[test]
    fn remove_all_leaves_foreign_and_missing_files() {
        let env = Env::new();
        let plugin = opencode_target(&env.paths.home, &env.paths.relay_dst);
        std::fs::create_dir_all(plugin.file.parent().unwrap()).unwrap();
        std::fs::write(&plugin.file, "// someone else's file at our path").unwrap();
        let results = remove_all(&env.paths, 2_000);
        assert_eq!(results.iter().map(|(h, _)| *h).collect::<Vec<_>>(), [Harness::Codex, Harness::OpenCode], "both are reported");
        assert!(results.iter().all(|(_, r)| matches!(r, Ok(false))), "{results:?}");
        assert_eq!(env.hooks_file(), ORCA_RTK);
        assert_eq!(std::fs::read_to_string(&plugin.file).unwrap(), "// someone else's file at our path");
        assert!(env.backups().is_empty(), "nothing written, so no backup");
        std::fs::remove_file(&env.target.file).unwrap();
        assert!(remove_all(&env.paths, 3_000).iter().all(|(_, r)| matches!(r, Ok(false))), "no hooks file at all");
    }

    #[test]
    fn hook_command_follows_cmd_rules() {
        let plain = Path::new(r"C:\Users\u\AppData\Local\com.agenticoffice.desktop\bin\agentic-office-hook.exe");
        assert_eq!(
            hook_command(plain, Harness::Codex),
            "C:/Users/u/AppData/Local/com.agenticoffice.desktop/bin/agentic-office-hook.exe codex"
        );
        let spaced = Path::new(r"C:\Users\Jo Doe\AppData\Local\com.agenticoffice.desktop\bin\agentic-office-hook.exe");
        assert_eq!(
            hook_command(spaced, Harness::Codex),
            "\"C:/Users/Jo Doe/AppData/Local/com.agenticoffice.desktop/bin/agentic-office-hook.exe\" codex"
        );
    }

    #[test]
    fn codex_target_names_the_seven_events() {
        let t = codex_target(Path::new(r"C:\h"), Path::new(r"C:\l\bin\agentic-office-hook.exe"));
        assert_eq!(t.file, Path::new(r"C:\h").join(".codex").join("hooks.json"));
        let HookFile::Json(spec) = &t.kind else { panic!("Codex gets JSON hooks") };
        let events: Vec<(&str, bool)> = spec.events.iter().map(|(e, a)| (e.as_str(), *a)).collect();
        assert_eq!(
            events,
            [
                ("SessionStart", true),
                ("PreToolUse", true),
                ("PermissionRequest", true),
                ("PostToolUse", true),
                ("SubagentStart", true),
                ("SubagentStop", true),
                ("SessionEnd", false),
            ]
        );
        assert_eq!(spec.timeout_s, 2);
        assert_eq!(spec.command, "C:/l/bin/agentic-office-hook.exe codex");
    }

    #[test]
    fn install_writes_backup_and_file_atomically() {
        let env = Env::new();
        let preview = preview(&env.target, HookAction::Install).unwrap();
        let HookFile::Json(spec) = &env.target.kind else { unreachable!() };
        let expected = add_hooks(ORCA_RTK, spec).unwrap();
        assert!(preview.changes);
        assert_eq!(preview.diff, unified_diff(ORCA_RTK, &expected));
        apply(&env.target, HookAction::Install, &preview.token, &env.paths, 1_000).unwrap();
        assert_eq!(env.hooks_file(), expected);
        assert_eq!(env.backups(), ["codex-hooks.1000.json"]);
        assert_eq!(std::fs::read_to_string(env.paths.backup_dir.join("codex-hooks.1000.json")).unwrap(), ORCA_RTK);
        assert_eq!(std::fs::read(&env.paths.relay_dst).unwrap(), b"relay v1");
        let leftovers: Vec<_> = std::fs::read_dir(env.target.file.parent().unwrap()).unwrap().flatten().map(|e| e.file_name()).collect();
        assert_eq!(leftovers, ["hooks.json"], "a temp file was left next to the hooks file");
    }

    #[test]
    fn install_refuses_when_file_changed_since_preview() {
        let env = Env::new();
        let preview = preview(&env.target, HookAction::Install).unwrap();
        // another tool rewrites the file between the preview and the click
        let changed = ORCA_RTK.replace("\"timeout\": 3", "\"timeout\": 4");
        std::fs::write(&env.target.file, &changed).unwrap();
        let err = apply(&env.target, HookAction::Install, &preview.token, &env.paths, 1_000).unwrap_err();
        assert!(err.to_string().contains("changed since the preview"), "{err}");
        assert_eq!(env.hooks_file(), changed);
        assert!(env.backups().is_empty());
        assert!(!env.paths.relay_dst.exists(), "the relay was copied for a refused install");
    }

    #[test]
    fn remove_restores_original_bytes() {
        let env = Env::new();
        env.run(HookAction::Install, 1_000).unwrap();
        env.run(HookAction::Remove, 2_000).unwrap();
        assert_eq!(env.hooks_file(), ORCA_RTK);
        assert_eq!(env.backups(), ["codex-hooks.1000.json", "codex-hooks.2000.json"]);
        let nothing_left = preview(&env.target, HookAction::Remove).unwrap();
        assert!(!nothing_left.changes);
        assert_eq!(nothing_left.diff, "");
    }

    #[test]
    fn keeps_last_three_backups() {
        let env = Env::new();
        for (i, action) in [HookAction::Install, HookAction::Remove, HookAction::Install, HookAction::Remove, HookAction::Install]
            .into_iter()
            .enumerate()
        {
            env.run(action, 1_000_000 + i as i64).unwrap();
        }
        assert_eq!(env.backups(), ["codex-hooks.1000002.json", "codex-hooks.1000003.json", "codex-hooks.1000004.json"]);
    }

    #[test]
    fn missing_relay_is_reported_and_nothing_written() {
        let env = Env::new();
        std::fs::remove_file(&env.paths.relay_src).unwrap();
        let err = env.run(HookAction::Install, 1_000).unwrap_err();
        assert!(format!("{err:#}").contains("cargo build"), "{err:#}");
        assert_eq!(env.hooks_file(), ORCA_RTK);
        assert!(env.backups().is_empty());
    }

    #[test]
    fn relay_copy_skipped_when_identical() {
        let env = Env::new();
        std::fs::create_dir_all(env.paths.relay_dst.parent().unwrap()).unwrap();
        std::fs::write(&env.paths.relay_dst, b"relay v1").unwrap();
        let old = std::time::SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(946_684_800);
        std::fs::File::options().write(true).open(&env.paths.relay_dst).unwrap().set_modified(old).unwrap();
        env.run(HookAction::Install, 1_000).unwrap();
        assert_eq!(std::fs::metadata(&env.paths.relay_dst).unwrap().modified().unwrap(), old, "an identical relay was rewritten");
        // a newer relay replaces the copy on the next install (repair)
        std::fs::write(&env.paths.relay_src, b"relay v2").unwrap();
        std::fs::write(&env.target.file, ORCA_RTK).unwrap();
        env.run(HookAction::Install, 2_000).unwrap();
        assert_eq!(std::fs::read(&env.paths.relay_dst).unwrap(), b"relay v2");
    }

    #[test]
    fn hook_info_reports_partial_and_missing_relay() {
        let env = Env::new();
        let info = |env: &Env| hook_info(&env.target, &env.paths.relay_dst, Some(5));
        let before = info(&env);
        assert_eq!((before.state, before.missing.len(), before.last_hook_ms), (HookState::NotInstalled, 7, Some(5)));
        env.run(HookAction::Install, 1_000).unwrap();
        let installed = info(&env);
        assert_eq!((installed.state, installed.relay_present), (HookState::Installed, true));
        assert!(installed.missing.is_empty());
        std::fs::remove_file(&env.paths.relay_dst).unwrap();
        assert_eq!((info(&env).state, info(&env).relay_present), (HookState::Partial, false));
        env.run(HookAction::Install, 2_000).unwrap();
        // another tool dropped our PreToolUse group
        let mut v: serde_json::Value = serde_json::from_str(&env.hooks_file()).unwrap();
        v["hooks"]["PreToolUse"].as_array_mut().unwrap().pop();
        std::fs::write(&env.target.file, serde_json::to_string_pretty(&v).unwrap() + "\n").unwrap();
        let partial = info(&env);
        assert_eq!((partial.state, partial.missing), (HookState::Partial, vec!["PreToolUse".to_string()]));
        std::fs::write(&env.target.file, "{ not json").unwrap();
        assert_eq!(info(&env).state, HookState::Unreadable);
        std::fs::write(&env.target.file, "{\n  \"hooks\" : {}\n}\n").unwrap();
        assert_eq!(info(&env).state, HookState::Unreadable, "a hand-formatted file cannot be edited");
        std::fs::remove_file(&env.target.file).unwrap();
        assert_eq!(info(&env).state, HookState::NotInstalled);
    }

    fn plugin_env() -> (Env, HookTarget) {
        let env = Env::new();
        let target = opencode_target(&env.paths.home, &env.paths.relay_dst);
        (env, target)
    }

    fn run_on(target: &HookTarget, paths: &HookPaths, action: HookAction, now_ms: i64) -> anyhow::Result<()> {
        let preview = preview(target, action)?;
        apply(target, action, &preview.token, paths, now_ms)
    }

    #[test]
    fn plugin_source_embeds_the_relay_path() {
        let relay = Path::new(r"C:\Users\Jo Doe\AppData\Local\com.agenticoffice.desktop\bin\agentic-office-hook.exe");
        let t = opencode_target(Path::new(r"C:\h"), relay);
        assert_eq!(t.file, Path::new(r"C:\h").join(".config").join("opencode").join("plugins").join("agentic-office.js"));
        let HookFile::Plugin(source) = &t.kind else { panic!("OpenCode gets a plugin file") };
        assert!(source.contains(PLUGIN_MARKER));
        // a JSON string literal is a valid JavaScript string literal
        let line = r#"const RELAY = "C:\\Users\\Jo Doe\\AppData\\Local\\com.agenticoffice.desktop\\bin\\agentic-office-hook.exe";"#;
        assert!(source.contains(line), "{source}");
        assert!(!source.contains("__RELAY__"));
        // OpenCode 2.4 events (`setup` + `ctx.event.subscribe`) and the 1.x names (`server` hooks)
        let events = ["permission.asked", "permission.replied", "form.created", "form.replied", "form.cancelled", "session.execution.started", "session.execution.succeeded", "session.execution.failed", "session.execution.interrupted", "question.asked", "question.replied", "question.rejected", "session.status"];
        for event in events {
            assert!(source.contains(&format!("\"{event}\"")), "{event} is not forwarded");
        }
        assert!(source.contains("export default {") && source.contains("setup") && source.contains("id: \"agentic-office\""), "OpenCode 2 loads only a default definition with an id and setup");
    }

    #[test]
    fn plugin_installs_into_a_new_folder_and_removes_cleanly() {
        let (env, target) = plugin_env();
        let preview = preview(&target, HookAction::Install).unwrap();
        assert!(preview.changes);
        assert!(preview.diff.lines().filter(|l| !l.starts_with("@@")).all(|l| l.starts_with('+')), "{}", preview.diff);
        apply(&target, HookAction::Install, &preview.token, &env.paths, 1_000).unwrap();
        let HookFile::Plugin(source) = &target.kind else { unreachable!() };
        assert_eq!(&std::fs::read_to_string(&target.file).unwrap(), source);
        assert_eq!(std::fs::read(&env.paths.relay_dst).unwrap(), b"relay v1");
        assert!(env.backups().is_empty(), "there was no file to back up");
        assert_eq!(hook_info(&target, &env.paths.relay_dst, None).state, HookState::Installed);
        run_on(&target, &env.paths, HookAction::Remove, 2_000).unwrap();
        assert!(!target.file.exists(), "remove deletes our plugin file");
        assert_eq!(env.backups(), ["open_code-hooks.2000.js"]);
        assert_eq!(hook_info(&target, &env.paths.relay_dst, None).state, HookState::NotInstalled);
        let leftovers: Vec<_> = std::fs::read_dir(target.file.parent().unwrap()).unwrap().flatten().map(|e| e.file_name()).collect();
        assert!(leftovers.is_empty(), "{leftovers:?}");
    }

    #[test]
    fn a_plugin_file_we_did_not_write_is_never_touched() {
        let (env, target) = plugin_env();
        std::fs::create_dir_all(target.file.parent().unwrap()).unwrap();
        std::fs::write(&target.file, "export const Mine = async () => ({});\n").unwrap();
        assert_eq!(hook_info(&target, &env.paths.relay_dst, None).state, HookState::Unreadable);
        assert!(run_on(&target, &env.paths, HookAction::Install, 1_000).is_err());
        let remove = preview(&target, HookAction::Remove).unwrap();
        assert!(!remove.changes);
        run_on(&target, &env.paths, HookAction::Remove, 2_000).unwrap();
        assert_eq!(std::fs::read_to_string(&target.file).unwrap(), "export const Mine = async () => ({});\n");
    }

    #[test]
    fn a_file_that_only_quotes_the_marker_is_not_ours() {
        let (env, target) = plugin_env();
        std::fs::create_dir_all(target.file.parent().unwrap()).unwrap();
        let theirs = format!("// my own plugin\n// it is not the {PLUGIN_MARKER}\nexport default {{}};\n");
        std::fs::write(&target.file, &theirs).unwrap();
        assert_eq!(hook_info(&target, &env.paths.relay_dst, None).state, HookState::Unreadable);
        assert!(run_on(&target, &env.paths, HookAction::Install, 1_000).is_err());
        run_on(&target, &env.paths, HookAction::Remove, 2_000).unwrap();
        assert_eq!(std::fs::read_to_string(&target.file).unwrap(), theirs, "never touched");
    }

    #[test]
    fn an_old_plugin_version_is_partial_and_repair_rewrites_it() {
        let (env, target) = plugin_env();
        run_on(&target, &env.paths, HookAction::Install, 1_000).unwrap();
        let old = format!("// {PLUGIN_MARKER} (old version)\n");
        std::fs::write(&target.file, &old).unwrap();
        assert_eq!(hook_info(&target, &env.paths.relay_dst, None).state, HookState::Partial);
        run_on(&target, &env.paths, HookAction::Install, 2_000).unwrap();
        assert_eq!(hook_info(&target, &env.paths.relay_dst, None).state, HookState::Installed);
        assert_eq!(env.backups(), ["open_code-hooks.2000.js"]);
        std::fs::remove_file(&env.paths.relay_dst).unwrap();
        assert_eq!(hook_info(&target, &env.paths.relay_dst, None).state, HookState::Partial, "the plugin runs a relay that is gone");
    }

    /// Hand-run after the M4a Task 8 install: checks the real Codex hooks file against the newest
    /// backup. Read-only.
    #[test]
    #[ignore]
    fn check_real_codex_hooks_install() {
        use crate::integrations::hooks_json::{remove_hooks, unified_diff};
        let home = PathBuf::from(std::env::var_os("USERPROFILE").expect("USERPROFILE"));
        let appdata = PathBuf::from(std::env::var_os("APPDATA").expect("APPDATA"));
        let installed = std::fs::read_to_string(home.join(".codex").join("hooks.json")).unwrap();
        let mut backups: Vec<PathBuf> = std::fs::read_dir(appdata.join("com.agenticoffice.desktop").join("hook-backups"))
            .unwrap()
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("codex-hooks.") && n.ends_with(".json")))
            .collect();
        backups.sort();
        let original = std::fs::read_to_string(backups.last().expect("a backup")).unwrap();
        let diff = unified_diff(&original, &installed);
        assert!(!diff.lines().any(|l| l.starts_with('-')), "an existing line changed:\n{diff}");
        let (before, after): (serde_json::Value, serde_json::Value) =
            (serde_json::from_str(&original).unwrap(), serde_json::from_str(&installed).unwrap());
        for (event, groups) in before["hooks"].as_object().unwrap() {
            for (i, group) in groups.as_array().unwrap().iter().enumerate() {
                assert_eq!(&after["hooks"][event][i], group, "{event} group {i} moved or changed");
            }
        }
        assert_eq!(remove_hooks(&installed).unwrap(), original, "remove would not restore the backup byte for byte");
        let leftovers: Vec<_> = std::fs::read_dir(home.join(".codex")).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().ends_with(".agentic-office-tmp")).collect();
        assert!(leftovers.is_empty(), "a temp file was left in ~/.codex");
        println!("OK: {} added lines, no changed line; every original group at its index; remove restores the backup", diff.lines().filter(|l| l.starts_with('+')).count());
    }

    /// Hand-run at the M4a Task 8 gate: prints the exact install diff for the real Codex hooks
    /// file. Read-only.
    #[test]
    #[ignore]
    fn print_codex_hook_preview() {
        let home = PathBuf::from(std::env::var_os("USERPROFILE").expect("USERPROFILE"));
        let local = PathBuf::from(std::env::var_os("LOCALAPPDATA").expect("LOCALAPPDATA"));
        let relay_dst = local.join("com.agenticoffice.desktop").join("bin").join(RELAY_FILE);
        let target = codex_target(&home, &relay_dst);
        let preview = preview(&target, HookAction::Install).expect("preview");
        println!("file: {}\nchanges: {}\ntoken: {}\n{}", preview.file, preview.changes, preview.token, preview.diff);
    }

    /// Hand-run at the M4b Task 2 gate: prints the exact install diff for the real OpenCode plugin
    /// folder. Read-only.
    #[test]
    #[ignore]
    fn print_opencode_plugin_preview() {
        let home = PathBuf::from(std::env::var_os("USERPROFILE").expect("USERPROFILE"));
        let local = PathBuf::from(std::env::var_os("LOCALAPPDATA").expect("LOCALAPPDATA"));
        let relay_dst = local.join("com.agenticoffice.desktop").join("bin").join(RELAY_FILE);
        let preview = preview(&opencode_target(&home, &relay_dst), HookAction::Install).expect("preview");
        println!("file: {}\nchanges: {}\ntoken: {}\n{}", preview.file, preview.changes, preview.token, preview.diff);
    }
}
