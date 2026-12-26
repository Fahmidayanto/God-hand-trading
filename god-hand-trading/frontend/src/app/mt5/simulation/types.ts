import type { LLMMSAReport } from "../components/LLMMSAReport";

export interface ReplayCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ema200: number | null;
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
  entry_price: number | null;
  exit_price: number | null;
  sl: number | null;
  tp: number | null;
  net_profit: number | null;
  session: string;
  entry_time: number | null;
  exit_time: number | null;
  lot_size: number | null;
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

export interface StrategyParams {
  trailing_distance: number;   // USD, default 30.00 (3000 poin)
  tp_trigger: number;          // USD, default 10.00 (1000 poin)
  tp_ekspansi: number;         // USD, default 20.00 (2000 poin)
  max_ekspansi: number;        // 0 = unlimited
  enable_breakeven: boolean;
  breakeven_trigger: number;   // USD profit from entry, default 15.00 (1500 poin)
  breakeven_buffer: number;    // USD above entry, default 1.00 (100 poin)
  lot_override: number;        // 0.00 = Auto
  initial_sl_dist: number;     // USD, default 3.00 (300 poin)
  initial_tp_dist: number;     // USD, default 30.00 (3000 poin)
  sl_min_distance: number;     // USD, default 5.00 (500 poin)
  sl_safety_buffer: number;    // USD, default 10.00 (1000 poin)
  force_24h_close: boolean;
}

export interface SimAgentState {
  status: "fired" | "skipped" | "error";
  signal: string | null;
  confidence: number;
  approved?: boolean | null;
  filtered?: boolean | null;
  adjustment?: number | null;
  reasoning?: string | null;
  meta?: Record<string, any> | null;
}

export interface SimFrame {
  event_time: number;
  event_type: string;
  event_direction: string;
  agents: {
    market_structure: SimAgentState;
    ml_prediction: SimAgentState;
    sentiment: SimAgentState;
    risk_management: SimAgentState;
  };
  final_signal: string;
  approved: boolean | null;
  consensus_level: string;
  consensus_confidence: number;
  // Trade execution context — populated by backend _build_frame when the
  // orchestrator approves a BUY/SELL signal. Consumed by TradesOverlayPrimitive
  // (via setAgentTrades) to draw SL/TP zones and entry line on the chart.
  sl_tp?: {
    entry_price?: number;
    sl_price?: number;
    tp_price?: number;
    sl_distance_pips?: number;
    tp_distance_pips?: number;
    rr_ratio?: number;
  } | null;
  position_sizing?: {
    lot_size?: number;
    risk_pct?: number;
    risk_usd?: number;
    multiplier?: number;
  } | null;
  event_price?: number;
  // Sentiment debug context — only populated by the single-event endpoint
  // (trading.py:simulate-event). Consumed by the modal's News & Calendar block.
  debug_news?: Array<{ headline?: string; timestamp?: string }>;
  debug_events?: Array<{ event?: string; impact?: string; time?: string }>;
  // Counter-swing flag: frontend should NOT update Agent Consensus panel
  // when true — keeps warm-up values from the setup swing event visible.
  is_counter_swing?: boolean;
  llm_msa?: {
    status?: string;
    mode?: string;
    display_report?: Parameters<typeof LLMMSAReport>[0]["report"];
  } | null;
}

export interface PatternCandleData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  ema200: number | null;
}

export interface PatternStructureData {
  type: string;
  direction: string;
  price: number | null;
  time: number | null;
}

export interface MarketStructure3DVisualizerProps {
  allowChoch: boolean;
  allowBos1: boolean;
  allowBos2: boolean;
  allowBos3Plus: boolean;
}

export interface VetoConsensus3DVisualizerProps {
  vetoMode: "hard" | "soft" | "none";
}

export interface PatternCandle3DVisualizerProps {
  candles: PatternCandleData[];
  structures: PatternStructureData[];
}
