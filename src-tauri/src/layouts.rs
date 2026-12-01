//! Custom office layouts: Tiled maps the user keeps in our data folder's `layouts\`. They are only
//! read here; the window checks them before drawing. A starter copy of the bundled map is
//! written when the user asks for the folder. My Office keeps its own saved offices in `offices\`.

use std::path::{Path, PathBuf};

use anyhow::Context;

/// A layout file larger than this is refused.
pub const MAX_LAYOUT_BYTES: u64 = 2 * 1024 * 1024;
/// At most this many layouts are listed.
const MAX_LAYOUTS: usize = 50;
/// At most this many saved offices are listed: a higher cap, so a saved office cannot be hidden from the
/// list and become impossible to load.
const MAX_OFFICES: usize = 500;

/// The Default map and its tileset: the starter copies for making a layout in Tiled.
const STARTER: [(&str, &[u8]); 3] = [
    ("default-office.tmj", include_bytes!("../../src/assets/office/default.tmj")),
    ("tiles.tsj", include_bytes!("../../src/assets/office/tiles.tsj")),
    ("tiles.png", include_bytes!("../../src/assets/office/tiles.png")),
];

/// A layout name (its file name without `.tmj`): a letter or digit, then letters, digits, space,
/// `_`, `.` or `-`, at most 64 characters. No path separators, so a name never leaves the folder.
pub fn valid_name(name: &str) -> bool {
    let mut chars = name.chars();
    chars.next().is_some_and(|c| c.is_ascii_alphanumeric())
        && name.len() <= 64
        && chars.all(|c| c.is_ascii_alphanumeric() || matches!(c, ' ' | '_' | '.' | '-'))
}

/// The layouts in `dir`: the names of its `*.tmj` files, sorted (none if the folder does not exist).
pub fn list(dir: &Path) -> Vec<String> {
    names_in(dir, true, MAX_LAYOUTS)
}

/// The user's saved offices: the `*.tmj` names in `dir`, sorted. Unlike `list` it keeps
/// `default-office`, since a saved office may use that name, and it lists up to
/// `MAX_OFFICES`: a hidden office could never be loaded.
pub fn list_offices(dir: &Path) -> Vec<String> {
    names_in(dir, false, MAX_OFFICES)
}

/// The `*.tmj` names in `dir`, sorted, at most `max`. `skip_starter` hides the bundled office's name.
fn names_in(dir: &Path, skip_starter: bool, max: usize) -> Vec<String> {
    let Ok(entries) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut names: Vec<String> = entries
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
        .filter_map(|e| {
            let path = e.path();
            let tmj = path.extension().is_some_and(|x| x.eq_ignore_ascii_case("tmj"));
            tmj.then(|| path.file_stem()?.to_str().map(str::to_owned)).flatten()
        })
        .filter(|n| valid_name(n))
        // The starter copy is the bundled office, already listed as "Default".
        .filter(|n| !skip_starter || !STARTER.iter().any(|(file, _)| file.strip_suffix(".tmj").is_some_and(|s| s.eq_ignore_ascii_case(n))))
        .collect();
    names.sort();
    names.truncate(max);
    names
}

/// Names Windows keeps for its own devices (`CON.tmj` is still the console, so a save there would
/// "succeed" with no file). Matched case-insensitively, without the extension.
fn is_device_name(name: &str) -> bool {
    const DEVICES: [&str; 22] = ["con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9"];
    DEVICES.iter().any(|d| d.eq_ignore_ascii_case(name))
}

/// One layout's text (the window parses and checks it).
pub fn read(dir: &Path, name: &str) -> anyhow::Result<String> {
    read_named(dir, name, "a layout", "layout")
}

/// One saved office's text, with the office wording the My Office view shows.
pub fn read_office(dir: &Path, name: &str) -> anyhow::Result<String> {
    read_named(dir, name, "an office", "office")
}

/// A `.tmj` file's text. `article_noun` and `noun` are what the user calls it ("a layout", "an office"), so
/// the message names their screen.
fn read_named(dir: &Path, name: &str, article_noun: &str, noun: &str) -> anyhow::Result<String> {
    anyhow::ensure!(valid_name(name), "not {article_noun} name: {name:?}");
    // Windows opens the device instead of a file for these, so there is no file to read.
    anyhow::ensure!(!is_device_name(name), "\"{name}\" is a name Windows keeps for devices");
    let path = dir.join(format!("{name}.tmj"));
    let size = std::fs::metadata(&path)?.len();
    anyhow::ensure!(size <= MAX_LAYOUT_BYTES, "{noun} {name} is over 2 MiB");
    Ok(std::fs::read_to_string(&path)?)
}

/// Saves one office under `name`, replacing a file of that name. The folder is created. The text is
/// written to a temp file first and renamed over the target, so a reader sees the old or the new
/// bytes.
pub fn write(dir: &Path, name: &str, text: &str) -> anyhow::Result<()> {
    anyhow::ensure!(valid_name(name), "not an office name: {name:?}");
    // Windows writes to a device instead of a file for these, so the save would fail silently.
    anyhow::ensure!(!is_device_name(name), "\"{name}\" is a name Windows keeps for devices");
    anyhow::ensure!(text.len() as u64 <= MAX_LAYOUT_BYTES, "office {name} is over 2 MiB");
    std::fs::create_dir_all(dir)?;
    let file = dir.join(format!("{name}.tmj"));
    let mut tmp_name = file.as_os_str().to_owned();
    tmp_name.push(".agentic-office-tmp");
    let tmp = PathBuf::from(tmp_name);
    std::fs::write(&tmp, text).with_context(|| format!("cannot write {}", tmp.display()))?;
    std::fs::rename(&tmp, &file).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        anyhow::Error::new(e).context(format!("cannot replace {}", file.display()))
    })
}

/// Deletes one saved office (`<name>.tmj`). A valid name never leaves the folder, so only that file can go.
pub fn delete(dir: &Path, name: &str) -> anyhow::Result<()> {
    anyhow::ensure!(valid_name(name), "not an office name: {name:?}");
    // Windows would target the device, not a file.
    anyhow::ensure!(!is_device_name(name), "\"{name}\" is a name Windows keeps for devices");
    let file = dir.join(format!("{name}.tmj"));
    std::fs::remove_file(&file).with_context(|| format!("cannot delete {}", file.display()))
}

/// Renames one saved office. Refused when another office has the new name; Windows file names ignore case, so
/// `lab` to `Lab` is the same file and only its spelling changes.
pub fn rename(dir: &Path, from: &str, to: &str) -> anyhow::Result<()> {
    anyhow::ensure!(valid_name(from), "not an office name: {from:?}");
    anyhow::ensure!(valid_name(to), "not an office name: {to:?}");
    anyhow::ensure!(!is_device_name(to), "\"{to}\" is a name Windows keeps for devices");
    let source = dir.join(format!("{from}.tmj"));
    let target = dir.join(format!("{to}.tmj"));
    anyhow::ensure!(source.is_file(), "there is no office called {from}");
    anyhow::ensure!(from.eq_ignore_ascii_case(to) || !target.exists(), "an office called {to} already exists");
    std::fs::rename(&source, &target).with_context(|| format!("cannot rename {} to {}", source.display(), target.display()))
}

/// Creates the folder and copies the Default map (as `default-office.tmj`) and its tileset
/// (`tiles.tsj`, `tiles.png`) into it. Files already there are never overwritten.
pub fn write_starter(dir: &Path) -> anyhow::Result<()> {
    std::fs::create_dir_all(dir)?;
    for (file, bytes) in STARTER {
        let path = dir.join(file);
        if !path.exists() {
            std::fs::write(path, bytes)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_only_valid_tmj_names() {
        let dir = tempfile::tempdir().unwrap();
        for f in ["b office.tmj", "A.tmj", "notes.txt", ".hidden.tmj", "x.TMJ", "bad$name.tmj", "default-office.tmj"] {
            std::fs::write(dir.path().join(f), "{}").unwrap();
        }
        std::fs::create_dir(dir.path().join("folder.tmj")).unwrap();
        assert_eq!(list(dir.path()), ["A", "b office", "x"]);
        assert!(list(&dir.path().join("missing")).is_empty(), "no folder yet: no layouts");
    }

    #[test]
    fn read_refuses_bad_names_and_big_files() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("ok.tmj"), r#"{"type":"map"}"#).unwrap();
        assert_eq!(read(dir.path(), "ok").unwrap(), r#"{"type":"map"}"#);
        for bad in [r"..\x", "a/b", ".hidden", "", "con:"] {
            assert!(read(dir.path(), bad).is_err(), "{bad:?} must be refused");
        }
        std::fs::write(dir.path().join("big.tmj"), vec![b' '; MAX_LAYOUT_BYTES as usize + 1]).unwrap();
        assert!(read(dir.path(), "big").is_err(), "over 2 MiB");
        assert!(read(dir.path(), "absent").is_err());
    }

    #[test]
    fn office_errors_use_office_wording() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("ok.tmj"), r#"{"type":"map"}"#).unwrap();
        assert_eq!(read_office(dir.path(), "ok").unwrap(), r#"{"type":"map"}"#);
        // Loading a saved office says "office", not "layout": the user is on the My Office screen.
        let bad = read_office(dir.path(), r"..\x").unwrap_err().to_string();
        assert!(bad.contains("not an office name"), "{bad}");
        std::fs::write(dir.path().join("big.tmj"), vec![b' '; MAX_LAYOUT_BYTES as usize + 1]).unwrap();
        let big = read_office(dir.path(), "big").unwrap_err().to_string();
        assert!(big.contains("office big is over 2 MiB"), "{big}");
        // An io error keeps its own text: a missing file says the system message, not our wording.
        let absent = read_office(dir.path(), "absent").unwrap_err().to_string();
        assert!(!absent.contains("office name"), "{absent}");
        assert!(!absent.is_empty(), "a missing office still reports why");
        // The layouts path is unchanged.
        assert!(read(dir.path(), r"..\x").unwrap_err().to_string().contains("not a layout name"));
    }

    #[test]
    fn read_and_delete_refuse_windows_device_names() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("offices");
        std::fs::create_dir(&offices).unwrap();
        for bad in ["con", "Nul", "com1", "LPT9"] {
            let err = read(&offices, bad).unwrap_err().to_string();
            assert!(err.contains("Windows keeps for devices"), "{bad:?}: {err}");
            let err = read_office(&offices, bad).unwrap_err().to_string();
            assert!(err.contains("Windows keeps for devices"), "{bad:?}: {err}");
            let err = delete(&offices, bad).unwrap_err().to_string();
            assert!(err.contains("Windows keeps for devices"), "{bad:?}: {err}");
        }
        // a name that merely starts with a device name is ordinary
        std::fs::write(offices.join("console.tmj"), "{}").unwrap();
        assert_eq!(read(&offices, "console").unwrap(), "{}");
        delete(&offices, "console").unwrap();
        assert!(!offices.join("console.tmj").exists());
    }

    #[test]
    fn starter_files_never_overwrite() {
        let dir = tempfile::tempdir().unwrap();
        let layouts = dir.path().join("layouts");
        write_starter(&layouts).unwrap();
        for f in ["default-office.tmj", "tiles.tsj", "tiles.png"] {
            assert!(layouts.join(f).is_file(), "{f} written");
        }
        std::fs::write(layouts.join("default-office.tmj"), "mine").unwrap();
        write_starter(&layouts).unwrap();
        assert_eq!(std::fs::read_to_string(layouts.join("default-office.tmj")).unwrap(), "mine", "the user's edit is kept");
    }

    #[test]
    fn write_saves_and_lists_an_office() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("offices");
        write(&offices, "workshop", r#"{"type":"map","name":"workshop"}"#).unwrap();
        write(&offices, "Lab", r#"{"type":"map","name":"Lab"}"#).unwrap();
        assert_eq!(list_offices(&offices), ["Lab", "workshop"]);
        assert_eq!(read(&offices, "workshop").unwrap(), r#"{"type":"map","name":"workshop"}"#);
    }

    #[test]
    fn write_refuses_bad_names_and_big_text() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("offices");
        for bad in [r"..\x", "a/b", ".hidden", "", "con:"] {
            assert!(write(&offices, bad, "{}").is_err(), "{bad:?} must be refused");
            assert!(!offices.exists(), "nothing written for {bad:?}");
        }
        let big = " ".repeat(MAX_LAYOUT_BYTES as usize + 1);
        assert!(write(&offices, "big", &big).is_err(), "over 2 MiB");
    }

    #[test]
    fn write_refuses_windows_device_names() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("offices");
        for bad in ["con", "Nul", "com1", "LPT9"] {
            let err = write(&offices, bad, "{}").unwrap_err();
            assert!(err.to_string().contains("Windows keeps for devices"), "{bad:?}: {err}");
            assert!(!offices.exists(), "nothing written for {bad:?}");
        }
        for ok in ["console", "nullable"] {
            write(&offices, ok, "{}").unwrap();
            assert!(offices.join(format!("{ok}.tmj")).is_file(), "{ok} is an ordinary name");
        }
    }

    #[test]
    fn list_offices_is_not_capped_like_layouts() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("offices");
        for i in 0..60 {
            write(&offices, &format!("office {i}"), "{}").unwrap();
        }
        assert_eq!(list_offices(&offices).len(), 60, "every saved office stays loadable");
    }

    #[test]
    fn replace_leaves_no_temp_file() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("offices");
        write(&offices, "lab", "one").unwrap();
        write(&offices, "lab", "two").unwrap();
        assert_eq!(read(&offices, "lab").unwrap(), "two");
        let tmp = std::fs::read_dir(&offices)
            .unwrap()
            .filter_map(|e| e.ok())
            .any(|e| e.file_name().to_string_lossy().ends_with(".agentic-office-tmp"));
        assert!(!tmp, "the temp file is renamed away");
    }

    #[test]
    fn delete_removes_only_that_office() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("offices");
        write(&offices, "lab", "{}").unwrap();
        write(&offices, "loft", "{}").unwrap();
        delete(&offices, "lab").unwrap();
        assert_eq!(list_offices(&offices), ["loft"]);
        assert!(delete(&offices, "lab").is_err(), "already gone");
        for bad in [r"..\loft", "a/b", ".hidden", ""] {
            assert!(delete(&offices, bad).is_err(), "{bad:?} must be refused");
        }
        assert_eq!(list_offices(&offices), ["loft"], "a refused name deletes nothing");
    }

    #[test]
    fn rename_moves_and_refuses_a_taken_name() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("offices");
        write(&offices, "lab", "one").unwrap();
        write(&offices, "loft", "two").unwrap();
        rename(&offices, "lab", "studio").unwrap();
        assert_eq!(list_offices(&offices), ["loft", "studio"]);
        assert_eq!(read(&offices, "studio").unwrap(), "one");
        let taken = rename(&offices, "studio", "LOFT").unwrap_err().to_string();
        assert!(taken.contains("already exists"), "{taken}");
        assert_eq!(read(&offices, "loft").unwrap(), "two", "the other office is untouched");
        // Only the spelling changes: Windows sees one file.
        rename(&offices, "studio", "Studio").unwrap();
        assert_eq!(list_offices(&offices), ["Studio", "loft"]);
        for bad in [r"..\x", "con", ""] {
            assert!(rename(&offices, "Studio", bad).is_err(), "{bad:?} must be refused");
        }
        assert!(rename(&offices, "absent", "other").is_err(), "no such office");
        assert_eq!(list_offices(&offices), ["Studio", "loft"]);
    }

    #[test]
    fn write_creates_the_folder() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("mine").join("offices");
        write(&offices, "lab", "{}").unwrap();
        assert!(offices.is_dir(), "the folder was created");
    }

    #[test]
    fn list_hides_only_the_default_office_starter_copy() {
        let dir = tempfile::tempdir().unwrap();
        let offices = dir.path().join("offices");
        std::fs::create_dir(&offices).unwrap();
        std::fs::write(offices.join("default-office.tmj"), "{}").unwrap();
        std::fs::write(offices.join("Other-office.tmj"), "{}").unwrap();
        assert_eq!(list(&offices), ["Other-office"], "the layouts list hides only the bundled copy");
        let saved: Vec<String> = list_offices(&offices).iter().map(|n| n.to_lowercase()).collect();
        assert_eq!(saved, ["other-office", "default-office"]);
        assert!(list(&dir.path().join("missing")).is_empty());
        assert!(list_offices(&dir.path().join("missing")).is_empty());
    }
}
