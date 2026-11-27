//! Adds and removes Agentic Office's entries in a harness hooks file (Codex `hooks.json`) and
//! leaves every byte of every other tool's entries as it was.

use serde::Serialize;
use serde_json::ser::PrettyFormatter;
use serde_json::{Map, Value, json};

/// Our handlers are the ones whose command contains this (the relay's file name).
pub const MARKER: &str = "agentic-office-hook";

/// What to install: one handler per event, each in a group of its own.
#[derive(Debug, Clone, PartialEq)]
pub struct HookSpec {
    /// Event name, and whether its handler runs in the background (`"async": true`).
    pub events: Vec<(String, bool)>,
    pub command: String,
    pub timeout_s: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum EditError {
    /// Not JSON.
    Unparseable,
    /// JSON, but not shaped like a hooks file; says where.
    UnexpectedShape(String),
    /// Writing the file back unchanged would already change its bytes (hand formatting), so it is not edited.
    NotRoundTrip,
}

impl std::fmt::Display for EditError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            EditError::Unparseable => write!(f, "the file is not valid JSON"),
            EditError::UnexpectedShape(at) => write!(f, "the file is not shaped like a hooks file ({at})"),
            EditError::NotRoundTrip => write!(f, "the file is formatted by hand; editing it would change other entries' bytes"),
        }
    }
}

impl std::error::Error for EditError {}

/// The file with our handler added for every event of `spec` that has none yet. A new group goes
/// at the end of its event's list and a new event at the end of `hooks`: Codex keys hook trust by
/// position, so nothing that is already there may move.
pub fn add_hooks(text: &str, spec: &HookSpec) -> Result<String, EditError> {
    let (mut root, format) = load(text)?;
    let hooks = root
        .as_object_mut()
        .expect("load checked the root")
        .entry("hooks")
        .or_insert_with(|| Value::Object(Map::new()))
        .as_object_mut()
        .expect("load checked hooks");
    for (event, is_async) in &spec.events {
        let groups = hooks.entry(event.clone()).or_insert_with(|| Value::Array(Vec::new()));
        let groups = groups.as_array_mut().expect("load checked every event");
        if !groups.iter().any(has_ours) {
            groups.push(json!({ "hooks": [handler(spec, *is_async)] }));
        }
    }
    Ok(render(&root, &format))
}

/// The file without any handler of ours. Groups and events that only our handlers filled go too;
/// everything else stays byte for byte.
pub fn remove_hooks(text: &str) -> Result<String, EditError> {
    if text.trim().is_empty() {
        return Ok(text.to_string());
    }
    let (mut root, format) = load(text)?;
    if let Some(hooks) = root.get_mut("hooks").and_then(Value::as_object_mut) {
        hooks.retain(|_, groups| {
            let groups = groups.as_array_mut().expect("load checked every event");
            let mut emptied_by_us = false;
            groups.retain_mut(|group| {
                let Some(handlers) = group.get_mut("hooks").and_then(Value::as_array_mut) else { return true };
                let before = handlers.len();
                handlers.retain(|h| !is_ours(h));
                let emptied = handlers.is_empty() && handlers.len() < before;
                emptied_by_us |= emptied;
                !emptied
            });
            !(emptied_by_us && groups.is_empty())
        });
    }
    Ok(render(&root, &format))
}

/// The events of `spec` that have no handler of ours (all of them for an empty or missing file).
pub fn hook_status(text: &str, spec: &HookSpec) -> Result<Vec<String>, EditError> {
    let hooks = if text.trim().is_empty() {
        None
    } else {
        let root = parse(text)?;
        check_shape(&root)?;
        root.get("hooks").cloned()
    };
    let installed = |event: &str| {
        hooks.as_ref().and_then(|h| h.get(event)).and_then(Value::as_array).is_some_and(|groups| groups.iter().any(has_ours))
    };
    Ok(spec.events.iter().filter(|(event, _)| !installed(event)).map(|(event, _)| event.clone()).collect())
}

fn handler(spec: &HookSpec, is_async: bool) -> Value {
    let mut handler = json!({ "type": "command", "command": spec.command, "timeout": spec.timeout_s });
    if is_async {
        handler["async"] = Value::Bool(true);
    }
    handler
}

fn is_ours(handler: &Value) -> bool {
    handler.get("command").and_then(Value::as_str).is_some_and(|c| c.contains(MARKER))
}

fn has_ours(group: &Value) -> bool {
    group.get("hooks").and_then(Value::as_array).is_some_and(|handlers| handlers.iter().any(is_ours))
}

/// How the file is written, so it can be written back the same way.
#[derive(Debug, Clone, PartialEq)]
struct Format {
    bom: bool,
    crlf: bool,
    final_newline: bool,
    /// The indent of one level; None for a file on one line.
    indent: Option<String>,
}

/// A new file: 2-space JSON with a final newline, as Codex and Orca write it.
const NEW_FILE: Format = Format { bom: false, crlf: false, final_newline: true, indent: None };

fn detect(text: &str) -> Format {
    let body = text.strip_prefix('\u{feff}').unwrap_or(text);
    // the first indented line is one level deep
    let indent = body.lines().skip(1).find_map(|line| {
        let ws: String = line.chars().take_while(|c| *c == ' ' || *c == '\t').collect();
        (!ws.is_empty()).then_some(ws)
    });
    Format { bom: body.len() < text.len(), crlf: body.contains("\r\n"), final_newline: body.ends_with('\n'), indent }
}

fn parse(text: &str) -> Result<Value, EditError> {
    serde_json::from_str(text.strip_prefix('\u{feff}').unwrap_or(text)).map_err(|_| EditError::Unparseable)
}

/// The parsed file and its format; refuses files whose bytes a rewrite would change.
fn load(text: &str) -> Result<(Value, Format), EditError> {
    if text.trim().is_empty() {
        let new_file = Format { indent: Some("  ".to_string()), ..NEW_FILE };
        return Ok((json!({ "hooks": {} }), new_file));
    }
    let root = parse(text)?;
    check_shape(&root)?;
    let format = detect(text);
    if render(&root, &format) != text {
        return Err(EditError::NotRoundTrip);
    }
    Ok((root, format))
}

fn check_shape(root: &Value) -> Result<(), EditError> {
    let shape = |at: &str| EditError::UnexpectedShape(at.to_string());
    let root = root.as_object().ok_or_else(|| shape("the file is not a JSON object"))?;
    let Some(hooks) = root.get("hooks") else { return Ok(()) };
    let hooks = hooks.as_object().ok_or_else(|| shape("\"hooks\" is not an object"))?;
    match hooks.iter().find(|(_, groups)| !groups.is_array()) {
        Some((event, _)) => Err(shape(&format!("hooks.{event} is not a list"))),
        None => Ok(()),
    }
}

fn render(value: &Value, format: &Format) -> String {
    let mut out = match &format.indent {
        None => serde_json::to_string(value).expect("a JSON value always serializes"),
        Some(indent) => {
            let mut buf = Vec::new();
            let mut ser = serde_json::Serializer::with_formatter(&mut buf, PrettyFormatter::with_indent(indent.as_bytes()));
            value.serialize(&mut ser).expect("a JSON value always serializes");
            String::from_utf8(buf).expect("serde_json writes UTF-8")
        }
    };
    if format.final_newline {
        out.push('\n');
    }
    if format.crlf {
        // JSON strings hold no raw newlines, so only line breaks change
        out = out.replace('\n', "\r\n");
    }
    if format.bom {
        out.insert(0, '\u{feff}');
    }
    out
}

const CONTEXT: usize = 3;

#[derive(Debug, Clone, Copy, PartialEq)]
enum Op {
    Same,
    Removed,
    Added,
}

/// A unified diff of two texts, line by line, with 3 lines of context around each change.
pub fn unified_diff(before: &str, after: &str) -> String {
    let a: Vec<&str> = before.lines().collect();
    let b: Vec<&str> = after.lines().collect();
    let ops = edit_script(&a, &b);
    let changes: Vec<usize> = (0..ops.len()).filter(|&k| ops[k].0 != Op::Same).collect();
    let mut out = String::new();
    let mut c = 0;
    while c < changes.len() {
        // one hunk: a run of changes whose gaps are small enough to share context
        let first = changes[c];
        while c + 1 < changes.len() && changes[c + 1] - changes[c] <= 2 * CONTEXT {
            c += 1;
        }
        let hunk = &ops[first.saturating_sub(CONTEXT)..(changes[c] + CONTEXT + 1).min(ops.len())];
        let (a_len, b_len) =
            (hunk.iter().filter(|o| o.0 != Op::Added).count(), hunk.iter().filter(|o| o.0 != Op::Removed).count());
        out.push_str(&format!("@@ -{},{a_len} +{},{b_len} @@\n", hunk[0].1 + 1, hunk[0].2 + 1));
        for &(op, i, j) in hunk {
            let line = match op {
                Op::Same => format!(" {}\n", a[i]),
                Op::Removed => format!("-{}\n", a[i]),
                Op::Added => format!("+{}\n", b[j]),
            };
            out.push_str(&line);
        }
        c += 1;
    }
    out
}

/// The shortest edit from `a` to `b` (longest common subsequence), as (op, index in a, index in b).
fn edit_script(a: &[&str], b: &[&str]) -> Vec<(Op, usize, usize)> {
    let (n, m) = (a.len(), b.len());
    // lcs[i][j]: length of the longest common subsequence of a[i..] and b[j..]
    let mut lcs = vec![vec![0u32; m + 1]; n + 1];
    for i in (0..n).rev() {
        for j in (0..m).rev() {
            lcs[i][j] = if a[i] == b[j] { lcs[i + 1][j + 1] + 1 } else { lcs[i + 1][j].max(lcs[i][j + 1]) };
        }
    }
    let (mut i, mut j) = (0, 0);
    let mut ops = Vec::with_capacity(n + m);
    while i < n || j < m {
        if i < n && j < m && a[i] == b[j] {
            ops.push((Op::Same, i, j));
            i += 1;
            j += 1;
        } else if i < n && (j == m || lcs[i + 1][j] >= lcs[i][j + 1]) {
            ops.push((Op::Removed, i, j));
            i += 1;
        } else {
            ops.push((Op::Added, i, j));
            j += 1;
        }
    }
    ops
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const ORCA_RTK: &str = include_str!("../../tests/fixtures/codex/hooks-orca-rtk.json");
    const COMMAND: &str = "C:/Users/u/AppData/Local/com.agenticoffice.desktop/bin/agentic-office-hook.exe codex";

    fn spec() -> HookSpec {
        HookSpec {
            events: vec![("SessionStart".into(), true), ("PreToolUse".into(), true), ("SessionEnd".into(), false)],
            command: COMMAND.into(),
            timeout_s: 2,
        }
    }

    fn parse(text: &str) -> Value {
        serde_json::from_str(text.trim_start_matches('\u{feff}')).unwrap()
    }

    /// The canonical 2-space form, as JSON.stringify(v, null, 2) plus a newline writes it.
    fn pretty(v: &Value) -> String {
        serde_json::to_string_pretty(v).unwrap() + "\n"
    }

    #[test]
    fn orca_entries_untouched_byte_for_byte() {
        let after = add_hooks(ORCA_RTK, &spec()).unwrap();
        let diff = unified_diff(ORCA_RTK, &after);
        assert!(diff.lines().any(|l| l.starts_with('+')), "nothing was added:\n{after}");
        // every line of the file is still there, in order: the change is insertions only
        assert!(!diff.lines().any(|l| l.starts_with('-')), "an existing line changed:\n{diff}");
        // Codex keys hook trust by position: every existing group keeps its index
        let (before_v, after_v) = (parse(ORCA_RTK), parse(&after));
        for (event, groups) in before_v["hooks"].as_object().unwrap() {
            for (i, group) in groups.as_array().unwrap().iter().enumerate() {
                assert_eq!(&after_v["hooks"][event][i], group, "{event} group {i} moved or changed");
            }
        }
        assert_eq!(
            after_v["hooks"]["PreToolUse"][2],
            json!({"hooks": [{"type": "command", "command": COMMAND, "timeout": 2, "async": true}]})
        );
        assert_eq!(after_v["hooks"]["PreToolUse"].as_array().unwrap().len(), 3);
        assert_eq!(after_v["hooks"].as_object().unwrap().keys().next_back().map(String::as_str), Some("SessionEnd"));
        assert_eq!(after_v["hooks"]["SessionEnd"], json!([{"hooks": [{"type": "command", "command": COMMAND, "timeout": 2}]}]));
        assert_eq!(remove_hooks(&after).unwrap(), ORCA_RTK, "remove did not restore the file byte for byte");
    }

    #[test]
    fn install_is_idempotent() {
        let once = add_hooks(ORCA_RTK, &spec()).unwrap();
        assert_eq!(add_hooks(&once, &spec()).unwrap(), once);
    }

    #[test]
    fn remove_only_removes_ours() {
        let mut v = parse(ORCA_RTK);
        let foreign = json!({"hooks": [{"type": "command", "command": "C:/tools/agentic-office-sync.exe"}]});
        v["hooks"]["Stop"].as_array_mut().unwrap().push(foreign);
        let with_foreign = pretty(&v);
        let installed = add_hooks(&with_foreign, &spec()).unwrap();
        assert_eq!(remove_hooks(&installed).unwrap(), with_foreign);
        assert_eq!(remove_hooks(ORCA_RTK).unwrap(), ORCA_RTK, "a file without our entries changed");
    }

    #[test]
    fn unparseable_file_is_not_written() {
        assert_eq!(add_hooks("{\"hooks\": {", &spec()), Err(EditError::Unparseable));
        assert_eq!(remove_hooks("not json"), Err(EditError::Unparseable));
        for bad in [r#"{"hooks": []}"#, r#"{"hooks": {"PreToolUse": {}}}"#, "[]"] {
            assert!(matches!(add_hooks(bad, &spec()), Err(EditError::UnexpectedShape(_))), "{bad}");
            assert!(matches!(remove_hooks(bad), Err(EditError::UnexpectedShape(_))), "{bad}");
        }
    }

    #[test]
    fn status_detects_removed_entries() {
        let names = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(hook_status(ORCA_RTK, &spec()).unwrap(), names(&["SessionStart", "PreToolUse", "SessionEnd"]));
        let installed = add_hooks(ORCA_RTK, &spec()).unwrap();
        assert_eq!(hook_status(&installed, &spec()).unwrap(), names(&[]));
        // another tool rewrote the file and dropped our PreToolUse group
        let mut v = parse(&installed);
        v["hooks"]["PreToolUse"].as_array_mut().unwrap().pop();
        assert_eq!(hook_status(&pretty(&v), &spec()).unwrap(), names(&["PreToolUse"]));
        assert_eq!(hook_status("", &spec()).unwrap().len(), 3, "a missing file has none of ours");
        assert_eq!(hook_status("{oops", &spec()), Err(EditError::Unparseable));
    }

    #[test]
    fn hand_formatted_file_is_refused() {
        assert_eq!(add_hooks("{\n  \"hooks\" : {}\n}\n", &spec()), Err(EditError::NotRoundTrip));
        // 3 spaces at the first level, 2 at the second: no single indent writes this back
        assert_eq!(remove_hooks("{\n   \"hooks\": {\n  \"Stop\": []\n   }\n}\n"), Err(EditError::NotRoundTrip));
        // a consistent 3-space file is a format like any other
        assert!(add_hooks("{\n   \"hooks\": {}\n}\n", &spec()).is_ok());
    }

    #[test]
    fn crlf_bom_and_four_space_files_round_trip() {
        let v = parse(ORCA_RTK);
        let mut buf = Vec::new();
        let mut ser = serde_json::Serializer::with_formatter(&mut buf, serde_json::ser::PrettyFormatter::with_indent(b"    "));
        serde::Serialize::serialize(&v, &mut ser).unwrap();
        // four spaces, CRLF, a BOM and no final newline
        let odd = format!("\u{feff}{}", String::from_utf8(buf).unwrap().replace('\n', "\r\n"));
        let installed = add_hooks(&odd, &spec()).unwrap();
        assert!(installed.starts_with("\u{feff}{\r\n    \"hooks\": {\r\n"), "format not kept: {installed:?}");
        assert!(!installed.replace("\r\n", "").contains('\n'), "a bare LF crept in");
        assert!(installed.ends_with('}'), "a final newline appeared");
        assert_eq!(remove_hooks(&installed).unwrap(), odd);

        let compact = r#"{"hooks":{"Stop":[]}}"#;
        let installed = add_hooks(compact, &spec()).unwrap();
        assert!(!installed.contains('\n'), "a one-line file must stay one line: {installed}");
        assert_eq!(remove_hooks(&installed).unwrap(), compact);
    }

    #[test]
    fn missing_file_gets_a_new_hooks_object() {
        let created = add_hooks("", &spec()).unwrap();
        assert!(created.starts_with("{\n  \"hooks\": {\n    \"SessionStart\": ["), "{created}");
        assert!(created.ends_with("}\n"));
        let handler = |is_async: bool| {
            let mut h = json!({"type": "command", "command": COMMAND, "timeout": 2});
            if is_async {
                h["async"] = json!(true);
            }
            json!([{"hooks": [h]}])
        };
        assert_eq!(
            parse(&created),
            json!({"hooks": {"SessionStart": handler(true), "PreToolUse": handler(true), "SessionEnd": handler(false)}})
        );
        assert_eq!(remove_hooks(&created).unwrap(), "{\n  \"hooks\": {}\n}\n");
    }

    #[test]
    fn unified_diff_marks_added_lines_with_context() {
        let before = "a\nb\nc\nd\ne\nf\ng\nh\n";
        let after = "a\nb\nc\nd\nX\ne\nf\ng\nh\n";
        assert_eq!(unified_diff(before, after), "@@ -2,6 +2,7 @@\n b\n c\n d\n+X\n e\n f\n g\n");
        assert_eq!(unified_diff("a\nb\n", "a\n"), "@@ -1,2 +1,1 @@\n a\n-b\n");
        assert_eq!(unified_diff("same\n", "same\n"), "");
    }
}
