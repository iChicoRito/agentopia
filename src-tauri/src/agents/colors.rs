//! Agent color assignment: palette indices, unique among live agents while the palette lasts.

pub const PALETTE_SIZE: u8 = 16;

/// Next color in rotation that no live agent uses. When all are taken, the next one in rotation
/// is shared. Rotation means a just-released color is not handed out again right away.
pub fn pick_color(in_use: &[u8], cursor: &mut u8) -> u8 {
    let start = *cursor % PALETTE_SIZE;
    let color = (0..PALETTE_SIZE)
        .map(|i| (start + i) % PALETTE_SIZE)
        .find(|c| !in_use.contains(c))
        .unwrap_or(start);
    *cursor = (color + 1) % PALETTE_SIZE;
    color
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sixteen_live_agents_get_distinct_colors() {
        let mut cursor = 0;
        let mut used = Vec::new();
        for _ in 0..PALETTE_SIZE {
            let c = pick_color(&used, &mut cursor);
            assert!(!used.contains(&c), "{c} reused while live: {used:?}");
            assert!(c < PALETTE_SIZE);
            used.push(c);
        }
    }

    #[test]
    fn full_palette_shares_next_color_in_rotation() {
        let used: Vec<u8> = (0..PALETTE_SIZE).collect();
        let mut cursor = 5;
        assert_eq!(pick_color(&used, &mut cursor), 5);
        assert_eq!(pick_color(&used, &mut cursor), 6);
    }

    #[test]
    fn released_color_is_not_reused_immediately() {
        // colors 0..=3 were handed out, 3 was just released, cursor sits at 4
        let used = [0, 1, 2];
        let mut cursor = 4;
        assert_eq!(pick_color(&used, &mut cursor), 4);
        assert_eq!(pick_color(&[0, 1, 2, 4], &mut cursor), 5);
    }

    #[test]
    fn rotation_wraps_and_skips_used_colors() {
        let mut cursor = 15;
        assert_eq!(pick_color(&[15, 0], &mut cursor), 1);
    }
}
