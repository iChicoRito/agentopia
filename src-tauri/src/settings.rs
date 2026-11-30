//! What the user sets on the Settings screen. Kept in the `settings` table; read and written only here.

use serde::{Deserialize, Serialize};

use crate::storage::Db;

pub const RETENTION_KEY: &str = "history.retention_days";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    /// Start with Windows, in the tray. Not stored: Windows' own registration is the truth.
    pub autostart: bool,
    /// Events older than this many days are removed (7, 30 or 90).
    pub retention_days: u32,
    /// Desktop notifications (while the window is in the background) for permission prompts,
    /// failed tools and finished turns.
    pub notify_permission: bool,
    pub notify_error: bool,
    pub notify_completed: bool,
    /// The office layout: "default" (the bundled Default office), the name of a file in the layouts folder, or
    /// `@office:<name>` for an office saved from My Office (ADR-0017).
    pub layout: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        AppSettings {
            autostart: false,
            retention_days: 30,
            notify_permission: true,
            notify_error: true,
            notify_completed: true,
            layout: DEFAULT_LAYOUT.into(),
        }
    }
}

pub const DEFAULT_LAYOUT: &str = "default";

/// An office saved from My Office, as a layout: this prefix, then its name (a file in the offices folder).
pub const OFFICE_PREFIX: &str = "@office:";

/// A layout setting is the Default office, a valid layout file name, or a saved office's name.
fn known_layout(l: &str) -> bool {
    l == DEFAULT_LAYOUT
        || crate::layouts::valid_name(l)
        || l.strip_prefix(OFFICE_PREFIX).is_some_and(crate::layouts::valid_name)
}

/// Choices for how long events are kept.
pub const RETENTION_CHOICES: [u32; 3] = [7, 30, 90];

/// The saved settings, with defaults for anything not saved or not valid. `autostart` is always
/// false here: `get_settings` asks Windows.
pub fn load(db: &Db) -> AppSettings {
    let get = |key: &str| db.get_setting(key).ok().flatten();
    let on = |key: &str| get(key).as_deref() != Some("false");
    let d = AppSettings::default();
    AppSettings {
        retention_days: get(RETENTION_KEY).and_then(|v| v.parse().ok()).filter(|d| RETENTION_CHOICES.contains(d)).unwrap_or(d.retention_days),
        notify_permission: on(NOTIFY_KEYS[0]),
        notify_error: on(NOTIFY_KEYS[1]),
        notify_completed: on(NOTIFY_KEYS[2]),
        layout: get(LAYOUT_KEY).filter(|l| known_layout(l)).unwrap_or(d.layout),
        ..d
    }
}

const LAYOUT_KEY: &str = "office.layout";

/// Validates the request before changing autostart or storing the other settings.
pub fn save(db: &Db, s: &AppSettings, set_autostart: impl FnOnce() -> anyhow::Result<()>) -> anyhow::Result<()> {
    anyhow::ensure!(RETENTION_CHOICES.contains(&s.retention_days), "keep activity for 7, 30 or 90 days, not {}", s.retention_days);
    anyhow::ensure!(known_layout(&s.layout), "not a layout name: {:?}", s.layout);
    set_autostart()?;
    db.batch(|| {
        db.set_setting(RETENTION_KEY, &s.retention_days.to_string())?;
        db.set_setting(LAYOUT_KEY, &s.layout)?;
        for (key, on) in NOTIFY_KEYS.iter().zip([s.notify_permission, s.notify_error, s.notify_completed]) {
            db.set_setting(key, if on { "true" } else { "false" })?;
        }
        Ok(())
    })
}

/// `notify_permission`, `notify_error`, `notify_completed`, in that order.
const NOTIFY_KEYS: [&str; 3] = ["notify.permission", "notify.error", "notify.completed"];

impl From<&AppSettings> for crate::notify::NotifyPrefs {
    fn from(s: &AppSettings) -> Self {
        crate::notify::NotifyPrefs { permission: s.notify_permission, error: s.notify_error, completed: s.notify_completed }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn save(db: &Db, settings: &AppSettings) -> anyhow::Result<()> {
        super::save(db, settings, || Ok(()))
    }

    #[test]
    fn invalid_settings_do_not_change_autostart() {
        let db = Db::open_in_memory().unwrap();
        for invalid in [
            AppSettings { autostart: true, retention_days: 1, ..Default::default() },
            AppSettings { autostart: true, layout: "..\\escape".into(), ..Default::default() },
        ] {
            let mut changed = false;
            let result = super::save(&db, &invalid, || {
                changed = true;
                Ok(())
            });
            assert!(result.is_err());
            assert!(!changed, "autostart must be untouched when validation fails");
        }
    }

    #[test]
    fn settings_default_and_round_trip() {
        let db = Db::open_in_memory().unwrap();
        assert_eq!(load(&db), AppSettings::default());
        assert!(!load(&db).autostart, "off by default");
        save(&db, &AppSettings { autostart: true, ..Default::default() }).unwrap();
        assert!(!load(&db).autostart, "autostart is never stored: Windows' registration is the truth");
        let d = load(&db);
        assert!(d.notify_permission && d.notify_error && d.notify_completed, "notifications on by default");
        save(&db, &AppSettings { notify_error: false, ..Default::default() }).unwrap();
        let s = load(&db);
        assert!(s.notify_permission && !s.notify_error && s.notify_completed);
    }

    #[test]
    fn retention_accepts_only_7_30_90() {
        let db = Db::open_in_memory().unwrap();
        assert_eq!(load(&db).retention_days, 30, "default");
        for days in [7, 30, 90] {
            save(&db, &AppSettings { retention_days: days, ..Default::default() }).unwrap();
            assert_eq!(load(&db).retention_days, days);
        }
        assert!(save(&db, &AppSettings { retention_days: 1, ..Default::default() }).is_err());
        assert_eq!(load(&db).retention_days, 90, "a refused value is not saved");
        db.set_setting(RETENTION_KEY, "banana").unwrap();
        assert_eq!(load(&db).retention_days, 30, "a bad stored value reads as the default");
    }

    #[test]
    fn layout_is_default_or_a_layout_name() {
        let db = Db::open_in_memory().unwrap();
        assert_eq!(load(&db).layout, "default");
        save(&db, &AppSettings { layout: "my office".into(), ..Default::default() }).unwrap();
        assert_eq!(load(&db).layout, "my office");
        assert!(save(&db, &AppSettings { layout: r"..\escape".into(), ..Default::default() }).is_err());
        assert_eq!(load(&db).layout, "my office", "a refused name is not saved");
        assert!(save(&db, &AppSettings { layout: "@builtin".into(), ..Default::default() }).is_err());
        assert_eq!(load(&db).layout, "my office", "a refused name is not saved");
        assert!(save(&db, &AppSettings { layout: "@other".into(), ..Default::default() }).is_err());
    }

    #[test]
    fn stored_builtin_setting_loads_as_the_default_office() {
        let db = Db::open_in_memory().unwrap();
        db.set_setting(LAYOUT_KEY, "@builtin").unwrap();
        assert_eq!(load(&db).layout, "default", "@builtin is no longer a layout, so it falls back");
    }

    #[test]
    fn layout_can_be_an_office_saved_from_my_office() {
        let db = Db::open_in_memory().unwrap();
        save(&db, &AppSettings { layout: "@office:Loft 3".into(), ..Default::default() }).unwrap();
        assert_eq!(load(&db).layout, "@office:Loft 3");
        // The prefix and a valid office name, nothing else: no empty name, no path, no other prefix.
        for bad in ["@office:", r"@office:..\x", "@office:a/b", "@offices:Loft", "office:Loft"] {
            assert!(save(&db, &AppSettings { layout: bad.into(), ..Default::default() }).is_err(), "{bad:?} must be refused");
        }
        assert_eq!(load(&db).layout, "@office:Loft 3", "a refused name is not saved");
    }
}
