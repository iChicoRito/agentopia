use std::sync::LazyLock;

use regex::Regex;

const MAX_CHARS: usize = 160;

/// (pattern, replacement). Order matters: specific token shapes first, generic `name=value` last.
static SECRET_PATTERNS: LazyLock<Vec<(Regex, &'static str)>> = LazyLock::new(|| {
    [
        // an auth header: "Authorization: Bearer sk-…", "Authorization: Basic dXNlcjpwYXNz"
        (
            r"(?i)((?:authorization|proxy-authorization)\s*[:=]\s*(?:bearer|basic|digest)\s+)[A-Za-z0-9._~+/=-]+",
            "${1}***",
        ),
        // a bare bearer token (a header maybe quoted without its name): "Bearer sk-…"
        (r"(?i)(bearer\s+)[A-Za-z0-9._~+/=-]+", "${1}***"),
        // JSON Web Tokens: header.payload.signature
        (r"\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}", "***"),
        // known key prefixes: OpenAI/Anthropic, Stripe, GitHub, GitLab, Slack, Google, AWS
        (r"\bsk-[A-Za-z0-9_-]{6,}", "***"),
        (r"\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,}", "***"),
        (r"\bgh[pousr]_[A-Za-z0-9]{10,}", "***"),
        (r"\bgithub_pat_[A-Za-z0-9_]{10,}", "***"),
        (r"\bglpat-[A-Za-z0-9_-]{10,}", "***"),
        (r"\bxox[baprs]-[A-Za-z0-9-]{10,}", "***"),
        (r"\bAIza[0-9A-Za-z_-]{35}\b", "***"),
        (r"\bAKIA[0-9A-Z]{16}\b", "***"),
        // a private key block (whitespace was collapsed, so its body is on the same line)
        (r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", "***"),
        // a password in a URL: scheme://user:password@host
        (r"(?i)\b([a-z][a-z0-9+.-]*://)[^/\s:@]+:[^/\s@]+@", "${1}***@"),
        (
            r#"(?i)(--?(?:password|passwd|token|secret|api-key)[= ])("[^"]*"|'[^']*'|\S+)"#,
            "${1}***",
        ),
        // name=value, name: value, and JSON's "name": "value"
        (
            r#"(?i)\b([a-z0-9_]*(?:token|key|secret|password|passwd)[a-z0-9_]*)(["']?\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s&;]+)"#,
            "${1}${2}***",
        ),
    ]
    .into_iter()
    .map(|(p, r)| (Regex::new(p).expect("valid secret pattern"), r))
    .collect()
});

/// Masks common secrets in free text, touching nothing else: no shortening and no other rewriting,
/// so an ordinary title comes back exactly as it was.
pub fn secrets(text: &str) -> String {
    let mut out = text.to_string();
    for (re, replacement) in SECRET_PATTERNS.iter() {
        out = re.replace_all(&out, *replacement).into_owned();
    }
    out
}

/// Shortens a shell command for display and storage, masking common secrets.
/// Newlines collapse to spaces; output is at most 160 chars plus "…".
pub fn summarize_command(cmd: &str) -> String {
    let mut out = secrets(&cmd.split_whitespace().collect::<Vec<_>>().join(" "));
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
    fn redacts_every_common_secret_shape() {
        let google = format!("AIza{}", "A".repeat(35));
        let cases: Vec<(String, String)> = vec![
            ("curl -H 'Authorization: Basic dXNlcjpwYXNz' https://x.dev".into(), "dXNlcjpwYXNz".into()),
            ("export JWT=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123456".into(), "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123456".into()),
            ("stripe --key sk_live_51H8xyzABCDEFGH".into(), "sk_live_51H8xyzABCDEFGH".into()),
            ("slack xoxb-1234567890-abcdefghij".into(), "xoxb-1234567890-abcdefghij".into()),
            ("git clone https://glpat-abcdefghijklmnopqrst@gitlab.com/x".into(), "glpat-abcdefghijklmnopqrst".into()),
            (format!("curl 'https://maps.googleapis.com/x?key={google}'"), google),
            ("psql postgres://admin:s3cretpw@db.local/app".into(), "s3cretpw".into()),
            (r#"curl -d '{"api_key":"zzz999","x":1}'"#.into(), "zzz999".into()),
            ("cat k.pem -----BEGIN RSA PRIVATE KEY----- MIIEowIBAAKCAQEA -----END RSA PRIVATE KEY-----".into(), "MIIEowIBAAKCAQEA".into()),
        ];
        for (input, secret) in cases {
            let out = summarize_command(&input);
            assert!(!out.contains(&secret), "leaked {secret} in {out}");
        }
    }

    #[test]
    fn secrets_masks_without_rewriting_the_rest() {
        assert_eq!(secrets("Build the login page"), "Build the login page", "an ordinary title is unchanged");
        assert_eq!(secrets("Set token=abc123 and\nship it"), "Set token=*** and\nship it", "whitespace stays");
        assert_eq!(secrets(&"x".repeat(500)).chars().count(), 500, "nothing is shortened");
    }

    #[test]
    fn keeps_harmless_commands() {
        assert_eq!(summarize_command("cargo test -p core"), "cargo test -p core");
        assert_eq!(summarize_command("curl https://example.com:8443/api?q=1"), "curl https://example.com:8443/api?q=1");
        assert_eq!(summarize_command("git push origin feature/key-handling"), "git push origin feature/key-handling");
        assert_eq!(summarize_command("ssh git@github.com"), "ssh git@github.com", "a user with no password is not a secret");
        assert_eq!(summarize_command("echo basic auth works"), "echo basic auth works", "only an auth header, not the word");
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
