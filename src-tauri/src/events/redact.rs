use std::sync::LazyLock;

use regex::Regex;

const MAX_CHARS: usize = 160;

/// (pattern, replacement). Order matters: specific token shapes first, generic `name=value` last.
static SECRET_PATTERNS: LazyLock<Vec<(Regex, &'static str)>> = LazyLock::new(|| {
    [
        (r"(?i)(bearer\s+)[A-Za-z0-9._~+/=-]+", "${1}***"),
        (r"\bsk-[A-Za-z0-9_-]{6,}", "***"),
        (r"\bgh[pousr]_[A-Za-z0-9]{10,}", "***"),
        (r"\bgithub_pat_[A-Za-z0-9_]{10,}", "***"),
        (r"\bAKIA[0-9A-Z]{16}\b", "***"),
        (
            r#"(?i)(--?(?:password|passwd|token|secret|api-key)[= ])("[^"]*"|'[^']*'|\S+)"#,
            "${1}***",
        ),
        (
            r#"(?i)\b([a-z0-9_]*(?:token|key|secret|password|passwd)[a-z0-9_]*)(\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s&;]+)"#,
            "${1}${2}***",
        ),
    ]
    .into_iter()
    .map(|(p, r)| (Regex::new(p).expect("valid secret pattern"), r))
    .collect()
});

/// Shortens a shell command for display and storage, masking common secrets.
/// Newlines collapse to spaces; output is at most 160 chars plus "…".
pub fn summarize_command(cmd: &str) -> String {
    let mut out = cmd.split_whitespace().collect::<Vec<_>>().join(" ");
    for (re, replacement) in SECRET_PATTERNS.iter() {
        out = re.replace_all(&out, *replacement).into_owned();
    }
    if out.chars().count() > MAX_CHARS {
        out = out.chars().take(MAX_CHARS).collect::<String>() + "…";
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redacts_bearer_token() {
        let out = summarize_command(r#"curl -H "Authorization: Bearer abc.def-123" https://x.dev"#);
        assert!(out.contains("Bearer ***"), "{out}");
        assert!(!out.contains("abc.def-123"), "{out}");
    }

    #[test]
    fn redacts_known_key_prefixes() {
        let cases = [
            ("export OPENAI_API_KEY=sk-proj-123456789", "sk-proj-123456789"),
            ("git push https://ghp_abcdefghijklmnop1234@github.com/x", "ghp_abcdefghijklmnop1234"),
            ("echo github_pat_11ABCDEFG0123456789_xyz", "github_pat_11ABCDEFG0123456789_xyz"),
            ("aws configure set aws_access_key_id AKIAABCDEFGHIJKLMNOP", "AKIAABCDEFGHIJKLMNOP"),
            ("set GITHUB_TOKEN=plainsecretvalue", "plainsecretvalue"),
            ("mysql --password=hunter22 -u root", "hunter22"),
            ("curl https://api.x.dev/?api_key=zzz999&x=1", "zzz999"),
        ];
        for (input, secret) in cases {
            let out = summarize_command(input);
            assert!(!out.contains(secret), "leaked {secret} in {out}");
        }
    }

    #[test]
    fn keeps_harmless_commands() {
        assert_eq!(summarize_command("cargo test -p core"), "cargo test -p core");
    }

    #[test]
    fn collapses_newlines() {
        assert_eq!(summarize_command("cd app\n  npm test\r\n"), "cd app npm test");
    }

    #[test]
    fn truncates_long_commands() {
        let out = summarize_command(&"x".repeat(500));
        assert!(out.chars().count() <= 161, "{}", out.chars().count());
        assert!(out.ends_with('…'));
    }
}
