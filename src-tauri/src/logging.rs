use std::path::Path;

use tracing_appender::non_blocking::WorkerGuard;
use tracing_appender::rolling::{Builder, Rotation};
use tracing_subscriber::{EnvFilter, fmt, prelude::*};

/// Sets up the global logger: a daily rolling file in `log_dir` (7 days kept) plus stderr.
/// Filter comes from `AGENTIC_OFFICE_LOG` (same syntax as `RUST_LOG`).
/// Keep the returned guard alive for the whole app run, or buffered lines are lost.
pub fn init(log_dir: &Path) -> anyhow::Result<WorkerGuard> {
    std::fs::create_dir_all(log_dir)?;
    let appender = Builder::new()
        .rotation(Rotation::DAILY)
        .filename_prefix("agentic-office")
        .filename_suffix("log")
        .max_log_files(7)
        .build(log_dir)?;
    let (writer, guard) = tracing_appender::non_blocking(appender);
    let filter = EnvFilter::try_from_env("AGENTIC_OFFICE_LOG")
        .unwrap_or_else(|_| EnvFilter::new("info,agentic_office_lib=debug"));

    tracing_subscriber::registry()
        .with(filter)
        .with(fmt::layer().with_writer(writer).with_ansi(false))
        .with(fmt::layer().with_writer(std::io::stderr))
        .try_init()?;

    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        tracing::error!(%info, "panic");
        default_hook(info);
    }));
    Ok(guard)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn init_creates_log_file_with_message() {
        let dir = tempfile::tempdir().unwrap();
        let guard = init(dir.path()).expect("logger init");
        tracing::info!("hello from the logging test");
        drop(guard); // flushes the background writer

        let mut text = String::new();
        for entry in std::fs::read_dir(dir.path()).unwrap() {
            text.push_str(&std::fs::read_to_string(entry.unwrap().path()).unwrap());
        }
        assert!(text.contains("hello from the logging test"), "log text was: {text:?}");
    }
}
