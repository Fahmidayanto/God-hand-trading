export interface Trade {
  trade_id: string;
  symbol: string;
  type: string;
  entry_price: number;
  exit_price: number | null;
  lot_size: number;
  pnl: number;
  status: string;
  open_time: string;
}

export type ChartCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  ema200?: number;
};

export type CandleData = ChartCandle;

export interface StructurePoint {
  time: string;
  timestamp: number;
  price: number;
  type: string;
  direction: string;
  timeframe: string;
  status?: string;
  previous_price?: number;
}

export interface MonthlyPnlItem {
  year: number;
  month_num: number;
  month?: string;
  month_label?: string;
  executed_trades?: number;
  trades?: number;
  win_rate?: number;
  profit?: number;
  loss?: number;
  net_profit?: number;
}

export interface MonthlyTradeDetail {
  ticket: number | string;
  type: string;
  entry_price: number;
  exit_price: number;
  net_profit: number;
  lot_size?: number;
  entry_time: string;
  exit_time: string;
}

export interface TradesStats {
  total_trades: number;
  win_rate: number;
  total_pnl: number;
  open_positions: number;
}

export interface LoadProgressState {
  visible: boolean;
  percent: number;
  step: string;
  total: number;
}

export interface DrawLineProgressState {
  visible: boolean;
  percent: number;
  current: number;
  total: number;
}

export interface ChartTimezoneState {
  broker_offset_hours: number;
  display_mode: string;
  candle_times_are_utc: boolean;
}

export interface AvailableMonthOption {
  value: string;
  label: string;
}

export interface CandleCacheEntry {
  candles: ChartCandle[];
  loadedAt: number;
  fromDate: string;
  toDate: string;
  totalCount: number;
}

export interface BacktestTradeInput {
  type: "BUY" | "SELL";
  entry_price: number;
  exit_price?: number | null;
  sl: number | null;
  tp: number | null;
  profit: number;
  lot_size: number;
  session: string;
  entry_time: string;
  entry_time_ts: number;
  exit_time: string | null;
  exit_time_ts: number | null;
  ticket?: number | string;
  trade_id?: string;
  symbol?: string;
}

export interface StructureLinesInput {
  bos_lines: StructurePoint[];
  choch_lines: StructurePoint[];
  hh_points: StructurePoint[];
  ll_points: StructurePoint[];
  total_points: number;
}

export interface StructureLineRenderItem {
  price: number;
  startTime: number;
  endTime: number;
  color: string;
  lineWidth: number;
  lineStyle: number;
  label: string;
  isResistance: boolean;
}
