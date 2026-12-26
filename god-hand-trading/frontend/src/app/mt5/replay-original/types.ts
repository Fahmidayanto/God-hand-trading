export interface ReplayCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ema200: number | null;
  spread?: number | null;
}

export interface StructureEvent {
  type: string;
  direction: string;
  price: number;
  time: number;
  timeframe: string;
  status: string;
  previous_price: number | null;
  previous_time: number | null;
}

export interface ReplayTrade {
  ticket: number;
  type: string;
  status: string;
  reject_reason: string | null;
  entry_price: number | null;
  exit_price: number | null;
  sl: number | null;
  tp: number | null;
  net_profit: number | null;
  session: string;
  entry_time: number | null;
  exit_time: number | null;
  lot_size: number | null;
  spread_cost?: number | null;
  commission?: number | null;
  swap?: number | null;
}

export interface ReplayData {
  candles: ReplayCandle[];
  structures: StructureEvent[];
  trades: ReplayTrade[];
  available_months: { year: number; month: number }[];
  meta: {
    timeframe: string;
    date_from: string;
    date_to: string;
    total_candles: number;
    total_structures: number;
    total_trades: number;
  };
}

export interface PositionPlanner {
  type: "long" | "short";
  entryPrice: number;
  entryTime: number;
  exitTime?: number;
  durationBars?: number;
  slPrice: number;
  tpPrice: number;
  lotSize: number;
  riskRewardRatio: number;
  riskAmountUsd?: number;
  isAutoRisk?: boolean;
}

export interface EntryFilterParams {
  entry_choch: boolean;
  entry_bos: boolean;
  entry_bos_cycle_2_plus: boolean;
  max_bos_cycle: number;
  h1_ema200_filter: boolean;
  h4_ema_filter: boolean;
  ema_slope_filter: boolean;
  body_ratio_filter: boolean;
  session_filter: boolean;
  ema_stretch_filter: boolean;
  bos_cycle_filter: boolean;
}

export interface StrategyParams {
  trailing_distance: number;   // USD, default 30.00 (3000 poin)
  tp_trigger: number;          // USD, default 10.00 (1000 poin)
  tp_ekspansi: number;         // USD, default 20.00 (2000 poin)
  max_ekspansi: number;        // 0 = unlimited
  enable_breakeven: boolean;
  breakeven_trigger: number;   // USD profit from entry, default 15.00 (1500 poin)
  breakeven_buffer: number;    // USD above entry, default 1.00 (100 poin)
  lot_override: number;        // 0.00 = Auto
  initial_tp_dist: number;     // USD, default 30.00 (3000 poin)
  sl_safety_buffer: number;    // USD, default 10.00 (1000 poin)
  min_sl_dist: number;         // USD, default 15.00 (1500 poin)
  max_sl_dist: number;         // USD, default 30.00 (3000 poin)
  force_24h_close: boolean;
  enable_profit_target_exit: boolean; // Toggle Target Profit Exit (USD)
  profit_target_exit_usd: number;     // USD target profit, default 300.00
  initial_balance: number;     // USD, default 1000.00
  // ATR-based adaptive SL/TP
  use_atr_sltp: boolean;       // toggle ATR mode
  atr_period: number;          // ATR lookback, default 14
  atr_sl_multiplier: number;   // SL = ATR * multiplier, default 1.5
  atr_tp_multiplier: number;   // TP = ATR * multiplier, default 2.0
  show_supply_demand: boolean; // Visual Supply & Demand (Resistance & Support) Zones
  show_liquidity_pools: boolean; // Visual Buy-Side (BSL) & Sell-Side (SSL) Liquidity Pools
  // Price-Ratio Dynamic Scaling (Opsi 1: Adaptif Multi-Price Level)
  use_price_ratio_scaling: boolean; // Toggle Price-Ratio Dynamic Scaling
  base_reference_price: number;     // Baseline Reference Price (Default: 2000.0 USD)
  risk_pct?: number;
}

export interface StrategyTooltipProps {
  fungsi: string;
  contoh?: string;
}
