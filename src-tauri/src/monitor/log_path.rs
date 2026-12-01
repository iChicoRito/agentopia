//! Paths and messages for log lines: the user's own folder never appears in a log.

use std::path::{Path, PathBuf};

/// `path` for a log line: inside the user's home folder it reads from `~`, so a log line never
/// carries the Windows user name. Other paths are unchanged. Only log text uses this: stored data
/// and the paths shown in the window stay absolute.
pub fn log_path(path: &Path) -> String {
    redact_with(home().as_deref(), &path.to_string_lossy())
}

/// `text` for a log line: every mention of the user's home folder reads `~` (an error message that
/// quotes a path). The message kept in the window is not changed.
pub fn redact_home(text: &str) -> String {
    redact_with(home().as_deref(), text)
}

/// The home folder is matched case-insensitively and with either separator; a path that merely
/// starts with the same letters (`C:\Users\sam2`) is left alone.
fn redact_with(home: Option<&Path>, text: &str) -> String {
    // canonicalized paths carry this Windows prefix; it says nothing useful in a log
    let text = text.strip_prefix(r"\\?\").unwrap_or(text);
    let Some(home) = home else { return text.to_string() };
    let home = home.to_string_lossy();
    let home = home.strip_prefix(r"\\?\").unwrap_or(&home);
    let home = home.trim_end_matches(['\\', '/']);
    if home.is_empty() {
        return text.to_string();
    }
    let mut pattern = String::new();
    for (i, part) in home.split(['\\', '/']).enumerate() {
        if i > 0 {
            pattern.push_str(r"[\\/]");
        }
        pattern.push_str(&regex::escape(part));
    }
    // the separator after the home folder is kept, so `~` replaces only the user's part
    let Ok(folder) = regex::RegexBuilder::new(&format!(r"(?:{pattern})([\\/])")).case_insensitive(true).build() else {
        return text.to_string();
    };
    let out = folder.replace_all(text, "~$1").to_string();
    let Ok(exact) = regex::RegexBuilder::new(&format!("^(?:{pattern})$")).case_insensitive(true).build() else {
        return out;
    };
    exact.replace_all(&out, "~").to_string()
}

/// `USERPROFILE` on Windows, `HOME` elsewhere.
fn home() -> Option<PathBuf> {
    ["USERPROFILE", "HOME"].into_iter().find_map(|key| std::env::var_os(key).map(PathBuf::from))
}

#[cfg(test)]
mod tests {
    use super::*;

    const HOME: &str = r"C:\Users\sam";

    fn redact(text: &str) -> String {
        redact_with(Some(Path::new(HOME)), text)
    }

    #[test]
    fn a_path_under_home_starts_at_the_tilde() {
        assert_eq!(redact(r"C:\Users\sam\.claude\projects\p\s.jsonl"), r"~\.claude\projects\p\s.jsonl");
        assert_eq!(redact(r"\\?\C:\Users\sam\.codex\sessions"), r"~\.codex\sessions", "canonicalized path");
        assert_eq!(redact(HOME), "~");
        assert_eq!(redact(r"c:\users\SAM\.claude"), r"~\.claude", "case does not matter");
        assert_eq!(redact("C:/Users/sam/.claude"), "~/.claude", "either separator");
    }

    #[test]
    fn a_sibling_or_other_folder_is_unchanged() {
        assert_eq!(redact(r"C:\Users\sam2\.claude"), r"C:\Users\sam2\.claude");
        assert_eq!(redact(r"D:\work\app\.claude"), r"D:\work\app\.claude");
        assert_eq!(redact_with(None, r"C:\Users\sam\x"), r"C:\Users\sam\x", "no home known");
    }

    #[test]
    fn a_message_quoting_a_path_loses_the_user_name() {
        assert_eq!(
            redact(r"cannot watch C:\Users\sam\AppData\Local\com.agenticoffice.desktop\projects: access denied"),
            r"cannot watch ~\AppData\Local\com.agenticoffice.desktop\projects: access denied"
        );
        assert_eq!(redact("nothing to hide here"), "nothing to hide here");
    }
}
