// Constants and pure formatters for the MT5 Replay module (moved verbatim from replay.tsx).
import type { LiquidityTargetToggles } from "./types";

export const DEFAULT_LIQUIDITY_TARGET_TOGGLES: LiquidityTargetToggles = {
  pdhPdl: true,
  pwhPwl: true,
  session: true,
  equalHighLow: true,
  clearSwing: true,
  fvg: true,
};

export function liquidityTradeKey(ticket: number, entryTime: number): string {
  return `${ticket}:${entryTime}`;
}

export const SPEED_MAP: Record<string, number> = {
  "1x": 400,
  "2x": 200,
  "3x": 100,
  "5x": 50,
  "10x": 20,
  "50x": 5,
  "100x": 1,
  "1000x": 1,
};

export const TIMEFRAME_SECONDS: Record<string, number> = {
  M1: 60,
  M5: 5 * 60,
  M15: 15 * 60,
  M30: 30 * 60,
  H1: 60 * 60,
  H4: 4 * 60 * 60,
  D1: 24 * 60 * 60,
  W1: 7 * 24 * 60 * 60,
};

export const MONTHS: readonly string[] = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const STRUCTURE_COLORS: Record<string, string> = {
  HH: "#22d3ee",
  HL: "#a3e635",
  LH: "#f97316",
  LL: "#ef4444",
  CHOCH: "#c084fc",
  BOS: "#facc15",
};

export function formatMT5Time(ts: number | null | undefined): string {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  const Y = d.getUTCFullYear();
  const M = String(d.getUTCMonth() + 1).padStart(2, "0");
  const D = String(d.getUTCDate()).padStart(2, "0");
  const h = String(d.getUTCHours()).padStart(2, "0");
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  const s = String(d.getUTCSeconds()).padStart(2, "0");
  return `${Y}.${M}.${D} ${h}:${m}:${s}`;
}

export const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export const SELECT_ACCENTS = {
  blue: { border: "rgba(59, 130, 246, 0.45)", bg: "rgba(239, 246, 255, 0.95)", text: "#1e40af", shadow: "rgba(59, 130, 246, 0.15)" },
  purple: { border: "rgba(139, 92, 246, 0.45)", bg: "rgba(250, 245, 255, 0.95)", text: "#6b21a8", shadow: "rgba(139, 92, 246, 0.15)" },
  cyan: { border: "rgba(6, 182, 212, 0.45)", bg: "rgba(236, 254, 255, 0.95)", text: "#0e7490", shadow: "rgba(6, 182, 212, 0.15)" },
  emerald: { border: "rgba(16, 185, 129, 0.45)", bg: "rgba(236, 253, 245, 0.95)", text: "#047857", shadow: "rgba(16, 185, 129, 0.15)" },
  amber: { border: "rgba(245, 158, 11, 0.45)", bg: "rgba(254, 252, 232, 0.95)", text: "#b45309", shadow: "rgba(245, 158, 11, 0.15)" },
  rose: { border: "rgba(239, 68, 68, 0.45)", bg: "rgba(254, 242, 242, 0.95)", text: "#b91c1c", shadow: "rgba(239, 68, 68, 0.15)" },
};

export const INITIAL_BALANCE = 1000.00;
