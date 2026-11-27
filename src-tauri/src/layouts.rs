//! Custom office layouts: Tiled maps the user keeps in our data folder's `layouts\`. They are only
//! read here; the window checks them before drawing. Starter copies of the two bundled maps are
//! written when the user asks for the folder.

use std::path::Path;

/// A layout file larger than this is refused.
pub const MAX_LAYOUT_BYTES: u64 = 2 * 1024 * 1024;
/// At most this many layouts are listed.
const MAX_LAYOUTS: usize = 50;

/// The Default and Built-in maps and their tileset: the starter copies for making a layout in Tiled.
const STARTER: [(&str, &[u8]); 4] = [
    ("default-office.tmj", include_bytes!("../../src/assets/office/default.tmj")),
    ("built-in-office.tmj", include_bytes!("../../src/assets/office/office.tmj")),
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
        // The starter copies are the two bundled offices, already listed as "Default" and "Built-in office".
        .filter(|n| !STARTER.iter().any(|(file, _)| file.strip_suffix(".tmj").is_some_and(|s| s.eq_ignore_ascii_case(n))))
        .collect();
    names.sort();
    names.truncate(MAX_LAYOUTS);
    names
}

/// One layout's text (the window parses and checks it).
pub fn read(dir: &Path, name: &str) -> anyhow::Result<String> {
    anyhow::ensure!(valid_name(name), "not a layout name: {name:?}");
    let path = dir.join(format!("{name}.tmj"));
    let size = std::fs::metadata(&path)?.len();
    anyhow::ensure!(size <= MAX_LAYOUT_BYTES, "layout {name} is over 2 MiB");
    Ok(std::fs::read_to_string(&path)?)
}

/// Creates the folder and copies the Default map (as `default-office.tmj`), the Built-in map (as
/// `built-in-office.tmj`) and their tileset into it.
/// Files already there are never overwritten.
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
        for f in ["b office.tmj", "A.tmj", "notes.txt", ".hidden.tmj", "x.TMJ", "bad$name.tmj", "default-office.tmj", "Built-in-office.tmj"] {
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
    fn starter_files_never_overwrite() {
        let dir = tempfile::tempdir().unwrap();
        let layouts = dir.path().join("layouts");
        write_starter(&layouts).unwrap();
        for f in ["default-office.tmj", "built-in-office.tmj", "tiles.tsj", "tiles.png"] {
            assert!(layouts.join(f).is_file(), "{f} written");
        }
        std::fs::write(layouts.join("default-office.tmj"), "mine").unwrap();
        write_starter(&layouts).unwrap();
        assert_eq!(std::fs::read_to_string(layouts.join("default-office.tmj")).unwrap(), "mine", "the user's edit is kept");
    }
}
