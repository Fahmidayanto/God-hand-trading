use serde::{Deserialize, Serialize};

pub const MAX_RAF_DELTA_MS: f64 = 100.0;
pub const HIGH_SPEED_HEAVY_SYNC_INTERVAL_MS: f64 = 100.0;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct PlaybackSpeedConfig {
    pub ms_per_bar: f64,
    pub is_high_speed: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct PlaybackFrameStepInput {
    pub delta_ms: f64,
    pub accumulator_ms: f64,
    pub ms_per_bar: f64,
    pub is_high_speed: bool,
    pub current_index: usize,
    pub total_candles: usize,
    pub now_ms: f64,
    pub last_heavy_sync_ms: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct PlaybackFrameStepResult {
    pub step_count: usize,
    pub next_accumulator_ms: f64,
    pub should_full_sync: bool,
    pub reached_end: bool,
}

pub fn speed_map_ms(speed: &str) -> f64 {
    match speed {
        "1x" => 400.0,
        "2x" => 200.0,
        "3x" => 100.0,
        "5x" => 50.0,
        "10x" => 20.0,
        "50x" => 5.0,
        "100x" => 1.0,
        "1000x" => 1.0,
        _ => 50.0,
    }
}

pub fn get_playback_speed_config(speed: &str) -> PlaybackSpeedConfig {
    match speed {
        "1000x" => PlaybackSpeedConfig {
            ms_per_bar: 20.0 / 50.0,
            is_high_speed: true,
        },
        "100x" => PlaybackSpeedConfig {
            ms_per_bar: 20.0 / 10.0,
            is_high_speed: true,
        },
        "50x" => PlaybackSpeedConfig {
            ms_per_bar: 25.0 / 5.0,
            is_high_speed: true,
        },
        _ => PlaybackSpeedConfig {
            ms_per_bar: speed_map_ms(speed),
            is_high_speed: false,
        },
    }
}

pub fn compute_playback_frame_step(input: PlaybackFrameStepInput) -> PlaybackFrameStepResult {
    let clamped_delta = input.delta_ms.max(0.0).min(MAX_RAF_DELTA_MS);
    let total_accumulated = input.accumulator_ms + clamped_delta;
    let remaining = input.total_candles.saturating_sub(input.current_index);
    let bars_due = ((total_accumulated + 1e-9) / input.ms_per_bar).floor() as usize;
    let step_count = bars_due.min(remaining);
    let next_accumulator_ms = (total_accumulated - (bars_due as f64) * input.ms_per_bar).max(0.0);
    let next_index = input.current_index + step_count;
    let reached_end = next_index >= input.total_candles;
    let should_full_sync = step_count > 0
        && (!input.is_high_speed
            || reached_end
            || (input.now_ms - input.last_heavy_sync_ms) >= HIGH_SPEED_HEAVY_SYNC_INTERVAL_MS);

    PlaybackFrameStepResult {
        step_count,
        next_accumulator_ms,
        should_full_sync,
        reached_end,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn speed_configs_match_ts() {
        assert_eq!(
            get_playback_speed_config("1x"),
            PlaybackSpeedConfig {
                ms_per_bar: 400.0,
                is_high_speed: false
            }
        );
        assert_eq!(
            get_playback_speed_config("50x"),
            PlaybackSpeedConfig {
                ms_per_bar: 5.0,
                is_high_speed: true
            }
        );
        assert_eq!(
            get_playback_speed_config("100x"),
            PlaybackSpeedConfig {
                ms_per_bar: 2.0,
                is_high_speed: true
            }
        );
        assert_eq!(
            get_playback_speed_config("1000x"),
            PlaybackSpeedConfig {
                ms_per_bar: 0.4,
                is_high_speed: true
            }
        );
    }

    #[test]
    fn delta_clamp_and_throttle_match_ts() {
        let clamped = compute_playback_frame_step(PlaybackFrameStepInput {
            delta_ms: 5000.0,
            accumulator_ms: 0.0,
            ms_per_bar: 0.4,
            is_high_speed: true,
            current_index: 0,
            total_candles: 1000,
            now_ms: 6000.0,
            last_heavy_sync_ms: 5990.0,
        });
        assert_eq!(clamped.step_count, 250);
        assert!(!clamped.should_full_sync);
        assert!(!clamped.reached_end);

        let end = compute_playback_frame_step(PlaybackFrameStepInput {
            delta_ms: 20.0,
            accumulator_ms: 0.0,
            ms_per_bar: 0.4,
            is_high_speed: true,
            current_index: 990,
            total_candles: 1000,
            now_ms: 1020.0,
            last_heavy_sync_ms: 1000.0,
        });
        assert_eq!(end.step_count, 10);
        assert!(end.should_full_sync);
        assert!(end.reached_end);
    }
}
