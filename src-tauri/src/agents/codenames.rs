//! Agent codenames (prompt-02): memorable names that say nothing about the app, model or task.
//! Every agent, helpers too, gets a random free one for its whole session.

use std::collections::HashSet;
use std::hash::{BuildHasher, RandomState};

/// The approved names, in the spec's order.
pub const CODENAMES: [&str; 50] = [
    "Atlas", "Nova", "Orion", "Nexus", "Astra", "Cipher", "Axiom", "Vega", "Helix", "Titan", "Apollo", "Odin", "Loki", "Athena", "Hermes",
    "Iris", "Argo", "Cosmo", "Sirius", "Lyra", "Sol", "Luna", "Eclipse", "Pulse", "Orbit", "Echo", "Flux", "Neon", "Vortex", "Zenith",
    "Comet", "Frost", "Ember", "Blaze", "Prism", "Quartz", "Onyx", "Obsidian", "Cobalt", "Indigo", "Rune", "Sage", "Scout", "Ghost",
    "Shade", "Phantom", "Zero", "Alpha", "Sigma", "Omega",
];

/// A random codename no name in `in_use` takes; when all 50 are taken, a free numbered repeat ("Atlas 2", then "Atlas 3", ...).
pub fn pick(in_use: &HashSet<String>, seed: u64) -> String {
    for n in 1u32.. {
        let free: Vec<String> = CODENAMES
            .iter()
            .map(|base| if n == 1 { (*base).to_string() } else { format!("{base} {n}") })
            .filter(|name| !in_use.contains(name))
            .collect();
        if !free.is_empty() {
            return free[(seed % free.len() as u64) as usize].clone();
        }
    }
    unreachable!("u32 numbers run out long after memory does")
}

/// A name this module hands out: a codename, or a codename and a number of 2 or more.
pub fn is_codename(name: &str) -> bool {
    let (base, n) = name.rsplit_once(' ').map_or((name, None), |(b, n)| (b, Some(n)));
    CODENAMES.contains(&base) && n.is_none_or(|n| n.parse::<u32>().is_ok_and(|n| n >= 2))
}

/// A fresh random number (std's per-process random keys; no extra crate).
pub fn random_seed() -> u64 {
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_nanos());
    RandomState::new().hash_one(nanos)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fifty_approved_names() {
        assert_eq!(CODENAMES.len(), 50);
        assert_eq!(CODENAMES.iter().collect::<HashSet<_>>().len(), 50);
        assert_eq!((CODENAMES[0], CODENAMES[49]), ("Atlas", "Omega"));
    }

    #[test]
    fn picks_a_free_name_and_the_seed_decides_which() {
        let none = HashSet::new();
        assert!(CODENAMES.contains(&pick(&none, 7).as_str()));
        assert_ne!(pick(&none, 0), pick(&none, 1), "different seeds give different names");
        let taken: HashSet<String> = CODENAMES.iter().take(49).map(|s| s.to_string()).collect();
        assert_eq!(pick(&taken, 12345), "Omega", "the only free one");
    }

    #[test]
    fn all_fifty_in_use_gives_a_numbered_repeat() {
        let mut taken: HashSet<String> = CODENAMES.iter().map(|s| s.to_string()).collect();
        let n = pick(&taken, 3);
        assert!(n.ends_with(" 2") && is_codename(&n), "{n}");
        taken.extend(CODENAMES.iter().map(|b| format!("{b} 2")));
        assert!(pick(&taken, 3).ends_with(" 3"));
    }

    #[test]
    fn recognises_its_own_names_only() {
        for n in ["Atlas", "Omega", "Atlas 2", "Nova 17"] {
            assert!(is_codename(n), "{n}");
        }
        for n in ["demo-app-1", "Explore: find auth", "Atlas 1", "Atlas two", "atlas", "Claude Code", ""] {
            assert!(!is_codename(n), "{n}");
        }
    }
}
