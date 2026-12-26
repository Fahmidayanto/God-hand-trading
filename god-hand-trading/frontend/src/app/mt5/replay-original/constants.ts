import type { EntryFilterParams, StrategyParams } from "./types.ts";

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

export const DEFAULT_ENTRY_FILTER_PARAMS: EntryFilterParams = {
  entry_choch: false,
  entry_bos: false,
  entry_bos_cycle_2_plus: false,
  max_bos_cycle: 2,
  h1_ema200_filter: false,
  h4_ema_filter: false,
  ema_slope_filter: false,
  body_ratio_filter: false,
  session_filter: false,
  ema_stretch_filter: false,
  bos_cycle_filter: false,
};

export const DEFAULT_STRATEGY_PARAMS: StrategyParams = {
  trailing_distance: 30.00,
  tp_trigger: 10.00,
  tp_ekspansi: 20.00,
  max_ekspansi: 0,
  enable_breakeven: false,
  breakeven_trigger: 15.00,
  breakeven_buffer: 1.00,
  lot_override: 0.05,
  initial_tp_dist: 30.00,
  sl_safety_buffer: 10.00,
  min_sl_dist: 15.00,
  max_sl_dist: 30.00,
  force_24h_close: true,
  enable_profit_target_exit: false,
  profit_target_exit_usd: 300.00,
  initial_balance: 1000.00,
  use_atr_sltp: false,
  atr_period: 14,
  atr_sl_multiplier: 1.5,
  atr_tp_multiplier: 2.0,
  show_supply_demand: false,
  show_liquidity_pools: false,
  use_price_ratio_scaling: false,
  base_reference_price: 2000.00,
};

export const SELECT_ACCENTS = {
  blue: { border: "rgba(59, 130, 246, 0.45)", bg: "rgba(239, 246, 255, 0.95)", text: "#1e40af", shadow: "rgba(59, 130, 246, 0.15)" },
  purple: { border: "rgba(139, 92, 246, 0.45)", bg: "rgba(250, 245, 255, 0.95)", text: "#6b21a8", shadow: "rgba(139, 92, 246, 0.15)" },
  cyan: { border: "rgba(6, 182, 212, 0.45)", bg: "rgba(236, 254, 255, 0.95)", text: "#0e7490", shadow: "rgba(6, 182, 212, 0.15)" },
  emerald: { border: "rgba(16, 185, 129, 0.45)", bg: "rgba(236, 253, 245, 0.95)", text: "#047857", shadow: "rgba(16, 185, 129, 0.15)" },
  amber: { border: "rgba(245, 158, 11, 0.45)", bg: "rgba(254, 252, 232, 0.95)", text: "#b45309", shadow: "rgba(245, 158, 11, 0.15)" },
  rose: { border: "rgba(239, 68, 68, 0.45)", bg: "rgba(254, 242, 242, 0.95)", text: "#b91c1c", shadow: "rgba(239, 68, 68, 0.15)" },
};

export const INITIAL_BALANCE = 1000.00;

export const BASE_URL =
  (typeof import.meta !== "undefined" && import.meta.env
    ? import.meta.env.VITE_API_BASE_URL
    : undefined) ?? "http://localhost:8000";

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
