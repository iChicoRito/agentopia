//! Reads only the new complete lines of append-only files (JSONL transcripts), resumable by cursor.

use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::io::{self, BufRead, BufReader, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

use crate::storage::Cursor;

pub const MAX_LINE_BYTES: usize = 16 * 1024 * 1024;
/// One read returns about this much (plus at most one line); the rest waits for the next read.
pub const READ_BUDGET_BYTES: usize = 4 * 1024 * 1024;

pub struct Tailer {
    /// Per file: end of the last complete line handed out, and the file size then.
    cursors: HashMap<PathBuf, Cursor>,
    dirty: HashSet<PathBuf>,
    /// Files currently inside an oversized line: drop bytes until its newline.
    skipping: HashSet<PathBuf>,
    /// Files whose last read stopped at the budget with complete lines still unread.
    pending: HashSet<PathBuf>,
    max_line: usize,
    budget: usize,
}

impl Tailer {
    pub fn new(cursors: HashMap<PathBuf, Cursor>) -> Self {
        Tailer {
            cursors,
            dirty: HashSet::new(),
            skipping: HashSet::new(),
            pending: HashSet::new(),
            max_line: MAX_LINE_BYTES,
            budget: READ_BUDGET_BYTES,
        }
    }

    #[cfg(test)]
    pub fn with_max_line(mut self, bytes: usize) -> Self {
        self.max_line = bytes;
        self
    }

    #[cfg(test)]
    pub fn with_budget(mut self, bytes: usize) -> Self {
        self.budget = bytes;
        self
    }

    /// Files to read again: their last read stopped at the budget.
    pub fn take_pending(&mut self) -> Vec<PathBuf> {
        self.pending.drain().collect()
    }

    /// New `\n`-terminated lines since the last call, without the newline, `\r` or a leading BOM.
    /// A half-written last line is left for the next call. A file that shrank is read from the start.
    /// One call returns about the budget (plus at most one line); then the file is pending.
    pub fn read_new_lines(&mut self, path: &Path) -> io::Result<Vec<String>> {
        // A rescan asks about every historical file, most of them unchanged: the size alone
        // answers those without opening a handle per file (and the antivirus scan one brings).
        let size = std::fs::metadata(path)?.len();
        let mut cursor = self.cursors.get(path).copied().unwrap_or_default();
        if size < cursor.offset {
            tracing::debug!(path = %crate::monitor::log_path::log_path(path), "file shrank, reading from the start");
            cursor = Cursor::default();
            self.skipping.remove(path);
        }
        if size == cursor.offset {
            self.pending.remove(path);
            return Ok(Vec::new());
        }
        let mut file = File::open(path)?;
        file.seek(SeekFrom::Start(cursor.offset))?;
        // read only up to the size seen above, so a concurrent append is picked up next time
        let mut reader = BufReader::new(file.take(size - cursor.offset));
        let mut lines = Vec::new();
        let mut raw = Vec::new();
        let mut committed = cursor.offset;
        let mut at_budget = false;
        loop {
            if committed - cursor.offset >= self.budget as u64 {
                at_budget = true;
                break;
            }
            raw.clear();
            // at most one byte over the limit, so an oversized line never sits in memory whole
            let n = (&mut reader).take(self.max_line as u64 + 1).read_until(b'\n', &mut raw)?;
            if n == 0 {
                break;
            }
            let ends = raw.last() == Some(&b'\n');
            if !ends && raw.len() <= self.max_line && !self.skipping.contains(path) {
                break; // a half-written last line: read again next time
            }
            let line_start = committed;
            let ended = if ends {
                committed += n as u64;
                true
            } else {
                let (rest, found) = skip_line(&mut reader)?;
                committed += n as u64 + rest;
                found
            };
            if !ended {
                // still being written: drop it up to its newline in a later read
                if self.skipping.insert(path.to_path_buf()) {
                    tracing::warn!(path = %crate::monitor::log_path::log_path(path), "skipping oversized line still being written");
                }
                break;
            }
            if self.skipping.remove(path) {
                continue; // tail of a line already reported as oversized
            }
            if !ends {
                tracing::warn!(path = %crate::monitor::log_path::log_path(path), bytes = committed - line_start, "skipping oversized line");
                continue;
            }
            raw.pop();
            let mut line = String::from_utf8_lossy(&raw).into_owned();
            if line.ends_with('\r') {
                line.pop();
            }
            if line_start == 0
                && let Some(rest) = line.strip_prefix('\u{feff}')
            {
                line = rest.to_string();
            }
            lines.push(line);
        }
        if at_budget && committed < size {
            self.pending.insert(path.to_path_buf());
        } else {
            self.pending.remove(path);
        }
        let next = Cursor { offset: committed, size };
        if next != cursor || !self.cursors.contains_key(path) {
            self.cursors.insert(path.to_path_buf(), next);
            self.dirty.insert(path.to_path_buf());
        }
        Ok(lines)
    }

    /// Cursors changed since the last call, for saving.
    pub fn dirty_cursors(&mut self) -> Vec<(PathBuf, Cursor)> {
        let dirty: Vec<PathBuf> = self.dirty.drain().collect();
        dirty.into_iter().filter_map(|p| self.cursors.get(&p).map(|c| (p.clone(), *c))).collect()
    }

    pub fn knows(&self, path: &Path) -> bool {
        self.cursors.contains_key(path)
    }

    /// Marks everything currently in the file as read, without reading it (history we don't replay).
    pub fn skip_to_end(&mut self, path: &Path) -> io::Result<()> {
        let size = std::fs::metadata(path)?.len();
        if self.cursors.get(path).is_some_and(|c| c.offset == size) {
            return Ok(());
        }
        let mut file = File::open(path)?;
        if size > 0 {
            file.seek(SeekFrom::Start(size - 1))?;
            let mut last = [0u8; 1];
            file.read_exact(&mut last)?;
            if last[0] != b'\n' {
                // the file ends inside a line; its rest belongs to the skipped history
                self.skipping.insert(path.to_path_buf());
            }
        }
        let cursor = Cursor { offset: size, size };
        if self.cursors.insert(path.to_path_buf(), cursor) != Some(cursor) {
            self.dirty.insert(path.to_path_buf());
        }
        Ok(())
    }
}

/// Drops bytes up to and including the next newline without keeping them. Returns the bytes
/// dropped and whether the newline was found (false: the reader ended first).
fn skip_line(reader: &mut impl BufRead) -> io::Result<(u64, bool)> {
    let mut skipped = 0;
    loop {
        let buf = reader.fill_buf()?;
        if buf.is_empty() {
            return Ok((skipped, false));
        }
        if let Some(i) = buf.iter().position(|&b| b == b'\n') {
            reader.consume(i + 1);
            return Ok((skipped + i as u64 + 1, true));
        }
        let len = buf.len();
        reader.consume(len);
        skipped += len as u64;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn append(path: &Path, text: &[u8]) {
        let mut f = std::fs::OpenOptions::new().create(true).append(true).open(path).unwrap();
        f.write_all(text).unwrap();
    }

    #[test]
    fn partial_line_waits_for_newline() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.jsonl");
        let mut tailer = Tailer::new(HashMap::new());
        append(&path, b"{\"a\":1}\n{\"b\":");
        assert_eq!(tailer.read_new_lines(&path).unwrap(), vec![r#"{"a":1}"#]);
        assert!(tailer.read_new_lines(&path).unwrap().is_empty());
        append(&path, b"2}\n");
        assert_eq!(tailer.read_new_lines(&path).unwrap(), vec![r#"{"b":2}"#]);
    }

    #[test]
    fn appended_lines_are_read_once() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.jsonl");
        let mut tailer = Tailer::new(HashMap::new());
        append(&path, b"one\ntwo\n");
        assert_eq!(tailer.read_new_lines(&path).unwrap(), vec!["one", "two"]);
        assert!(tailer.read_new_lines(&path).unwrap().is_empty());
        append(&path, b"three\n");
        assert_eq!(tailer.read_new_lines(&path).unwrap(), vec!["three"]);
    }

    #[test]
    fn truncated_file_restarts_from_zero() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.jsonl");
        let mut tailer = Tailer::new(HashMap::new());
        append(&path, b"first line\nsecond line\n");
        tailer.read_new_lines(&path).unwrap();
        std::fs::write(&path, b"new\n").unwrap();
        assert_eq!(tailer.read_new_lines(&path).unwrap(), vec!["new"]);
    }

    #[test]
    fn cursor_resume_skips_already_read_lines() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.jsonl");
        let mut first = Tailer::new(HashMap::new());
        append(&path, b"one\ntwo\npart");
        first.read_new_lines(&path).unwrap();
        let saved: HashMap<PathBuf, Cursor> = first.dirty_cursors().into_iter().collect();
        assert_eq!(saved[&path].offset, 8, "cursor stops at the last complete line");
        assert!(first.dirty_cursors().is_empty(), "dirty list is drained");

        let mut second = Tailer::new(saved);
        assert!(second.knows(&path));
        append(&path, b"ial\nfour\n");
        assert_eq!(second.read_new_lines(&path).unwrap(), vec!["partial", "four"]);
    }

    #[test]
    fn huge_line_is_handled() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.jsonl");
        let mut tailer = Tailer::new(HashMap::new()).with_max_line(1024);
        let mut big = vec![b'x'; 5 * 1024];
        big.push(b'\n');
        append(&path, &big);
        append(&path, b"small\n");
        assert_eq!(tailer.read_new_lines(&path).unwrap(), vec!["small"]);

        // an oversized line still being written is dropped up to its newline
        append(&path, &vec![b'y'; 3 * 1024]);
        assert!(tailer.read_new_lines(&path).unwrap().is_empty());
        append(&path, b"yyy\nafter\n");
        assert_eq!(tailer.read_new_lines(&path).unwrap(), vec!["after"]);
    }

    #[test]
    fn strips_bom_and_crlf() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.jsonl");
        let mut tailer = Tailer::new(HashMap::new());
        append(&path, "\u{feff}one\r\ntwo\r\n".as_bytes());
        assert_eq!(tailer.read_new_lines(&path).unwrap(), vec!["one", "two"]);
    }

    #[test]
    fn skip_to_end_ignores_existing_lines() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.jsonl");
        let mut tailer = Tailer::new(HashMap::new());
        append(&path, b"old one\nold two\nhalf");
        tailer.skip_to_end(&path).unwrap();
        assert!(tailer.knows(&path));
        assert!(tailer.read_new_lines(&path).unwrap().is_empty());
        append(&path, b"\nnew\n");
        assert_eq!(tailer.read_new_lines(&path).unwrap(), vec!["new"], "the skipped half line stays skipped");
        assert_eq!(tailer.dirty_cursors().len(), 1);
    }

    #[test]
    fn skip_to_end_marks_dirty_only_on_change() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.jsonl");
        let mut tailer = Tailer::new(HashMap::new());
        append(&path, b"one\n");
        tailer.skip_to_end(&path).unwrap();
        assert_eq!(tailer.dirty_cursors().len(), 1);
        tailer.skip_to_end(&path).unwrap();
        assert!(tailer.dirty_cursors().is_empty(), "nothing changed, nothing to save");
    }

    #[test]
    fn missing_file_is_an_error_not_a_panic() {
        let mut tailer = Tailer::new(HashMap::new());
        assert!(tailer.read_new_lines(Path::new("Z:/does/not/exist.jsonl")).is_err());
    }

    /// `n` lines of exactly 100 bytes each (99 characters and the newline), numbered.
    fn hundred_byte_lines(n: usize) -> Vec<String> {
        (0..n).map(|i| format!("{i:04}{}", "x".repeat(95))).collect()
    }

    fn write_lines(path: &Path, lines: &[String]) {
        append(path, lines.iter().map(|l| format!("{l}\n")).collect::<String>().as_bytes());
    }

    #[test]
    fn budget_splits_a_big_read_into_batches() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("big.jsonl");
        let all = hundred_byte_lines(100);
        write_lines(&path, &all);
        let mut tailer = Tailer::new(HashMap::new()).with_budget(1024);
        let (mut got, mut rounds) = (Vec::new(), 0);
        loop {
            let batch = tailer.read_new_lines(&path).unwrap();
            let bytes: usize = batch.iter().map(|l| l.len() + 1).sum();
            assert!(bytes <= 1024 + 100, "a batch of {bytes} bytes is over the budget plus one line");
            got.extend(batch);
            rounds += 1;
            if tailer.take_pending().is_empty() {
                break;
            }
            assert!(rounds < 100, "never finished");
        }
        assert_eq!(got, all, "every line once, in order");
        assert!(rounds >= 9, "read in batches, not at once ({rounds} rounds)");
    }

    #[test]
    fn pending_is_cleared_when_the_file_is_read_to_the_end() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.jsonl");
        let mut tailer = Tailer::new(HashMap::new()).with_budget(1024);
        write_lines(&path, &hundred_byte_lines(5));
        append(&path, b"half a line");
        assert_eq!(tailer.read_new_lines(&path).unwrap().len(), 5);
        assert!(tailer.take_pending().is_empty(), "only a half-written line is left: nothing to read again");
        write_lines(&path, &hundred_byte_lines(20));
        tailer.read_new_lines(&path).unwrap();
        assert_eq!(tailer.take_pending(), vec![path.clone()], "more complete lines wait");
        while !tailer.read_new_lines(&path).unwrap().is_empty() {}
        assert!(tailer.take_pending().is_empty());
    }
}
