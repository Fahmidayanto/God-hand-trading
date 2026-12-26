// Pure deterministic rAF delta-time scheduling helpers for MT5 Replay playback.

export const MAX_RAF_DELTA_MS = 100;
export const HIGH_SPEED_HEAVY_SYNC_INTERVAL_MS = 100;

export interface PlaybackSpeedConfig {
  msPerBar: number;
  isHighSpeed: boolean;
}

export function getPlaybackSpeedConfig(
  speed: string,
  speedMap: Record<string, number>,
): PlaybackSpeedConfig {
  if (speed === "1000x") return { msPerBar: 20 / 50, isHighSpeed: true };
  if (speed === "100x") return { msPerBar: 20 / 10, isHighSpeed: true };
  if (speed === "50x") return { msPerBar: 25 / 5, isHighSpeed: true };
  return { msPerBar: speedMap[speed] || 50, isHighSpeed: false };
}

export interface PlaybackFrameStepInput {
  deltaMs: number;
  accumulatorMs: number;
  msPerBar: number;
  isHighSpeed: boolean;
  currentIndex: number;
  totalCandles: number;
  nowMs: number;
  lastHeavySyncMs: number;
}

export interface PlaybackFrameStepResult {
  stepCount: number;
  nextAccumulatorMs: number;
  shouldFullSync: boolean;
  reachedEnd: boolean;
}

export function computePlaybackFrameStep(
  input: PlaybackFrameStepInput,
): PlaybackFrameStepResult {
  const clampedDelta = Math.min(Math.max(0, input.deltaMs), MAX_RAF_DELTA_MS);
  const totalAccumulated = input.accumulatorMs + clampedDelta;
  const remaining = Math.max(0, input.totalCandles - input.currentIndex);
  const barsDue = Math.floor((totalAccumulated + 1e-9) / input.msPerBar);
  const stepCount = Math.min(barsDue, remaining);
  const nextAccumulatorMs = Math.max(0, totalAccumulated - barsDue * input.msPerBar);
  const nextIndex = input.currentIndex + stepCount;
  const reachedEnd = nextIndex >= input.totalCandles;
  const shouldFullSync =
    stepCount > 0
    && (
      !input.isHighSpeed
      || reachedEnd
      || input.nowMs - input.lastHeavySyncMs >= HIGH_SPEED_HEAVY_SYNC_INTERVAL_MS
    );

  return {
    stepCount,
    nextAccumulatorMs,
    shouldFullSync,
    reachedEnd,
  };
}
