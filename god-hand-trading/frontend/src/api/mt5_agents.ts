import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { apiClient } from "@/lib/api-client";

// AI Agents Types
export interface AgentConsensus {
  consensus: string;
  confidence: number;
  agents: {
    agent_name: string;
    prediction: string;
    confidence: number;
  }[];
  timestamp: string;
}

export interface AgentMetrics {
  agent_name: string;
  total_predictions: number;
  correct_predictions: number;
  accuracy: number;
  avg_confidence: number;
  last_active: string;
}

// Market Structure Types
export interface MarketStructure {
  phase: number;
  phase_name: string;
  direction: string;
  choch_price: number;
  choch_time: string | null;
  choch_direction: string;
  bos_target_price: number;
  bos_price: number;
  bos_time: string | null;
  bos_direction: string;
  bars_since_bos: number;
  bos_chain_count: number;
  h1_above_ema200: boolean;
  h1_trend_aligned: boolean;
  is_entry_valid: boolean;
  last_updated: string | null;
}

// Market Structure Lines for Chart
export interface MarketStructurePoint {
  time: string;
  timestamp: number;
  price: number;
  type: string;
  direction: string;
  timeframe: string;
  status?: string;
  // For BoS/CHoCH: the price level that was broken (used to find formation time)
  previous_price?: number;
}

export interface MarketStructureLines {
  bos_lines: MarketStructurePoint[];
  choch_lines: MarketStructurePoint[];
  hh_points: MarketStructurePoint[];
  ll_points: MarketStructurePoint[];
  total_points: number;
  time_range_hours: number;
  last_updated: string;
}

// API Hooks
export const useAgentConsensus = () => {
  return useQuery({
    queryKey: ["agents", "consensus"],
    queryFn: () => apiClient.get<AgentConsensus>("/agents/consensus"),
    refetchInterval: 15000, // Refresh every 15 seconds
  });
};

export const useAgentMetrics = () => {
  return useQuery({
    queryKey: ["agents", "metrics"],
    queryFn: () => apiClient.get<AgentMetrics[]>("/agents/metrics"),
  });
};

export const useMarketStructure = () => {
  return useQuery({
    queryKey: ["agents", "market-structure"],
    queryFn: () => apiClient.get<MarketStructure>("/agents/market-structure"),
    refetchInterval: 15000, // Refresh every 15 seconds
  });
};

export const useMarketStructureLines = (
  fromDate?: string,
  toDate?: string,
  symbol: string = "XAUUSD"
) => {
  const params = new URLSearchParams();
  if (fromDate) params.set("from_date", fromDate);
  if (toDate) params.set("to_date", toDate);
  params.set("symbol", symbol);
  const queryString = params.toString();
  return useQuery({
    queryKey: ["agents", "market-structure-lines", symbol, fromDate ?? "2020-01-01"],
    queryFn: () => apiClient.get<MarketStructureLines>(`/agents/market-structure-lines?${queryString}`),
    refetchInterval: 900000, // Refresh every 15 minutes
    staleTime: 900000, // Don't refetch within 15 minutes
  });
};

// Session Zones (shadow background bands on the chart)
export interface SessionZone {
  start_time: number; // unix seconds
  end_time: number; // unix seconds
  session: string;
  status: string; // "CLOSED" | "OPEN"
  open_price: number;
  high_price: number;
  low_price: number;
  close_price: number;
  range_points: number;
  duration_bars: number;
  is_dst: boolean;
}

export interface SessionZonesResponse {
  zones: SessionZone[];
  total_zones: number;
}

export const useSessionZones = (
  daysOrFromDate: number | string = 2,
  symbol: string = "XAUUSD"
) => {
  // Determine if parameter is a date string (YYYY-MM-DD) or number of days
  const isDateString = typeof daysOrFromDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(daysOrFromDate);
  
  const queryString = isDateString
    ? `/trading/session-zones?symbol=${symbol}&from_date=${daysOrFromDate}`
    : `/trading/session-zones?symbol=${symbol}&days=${daysOrFromDate}`;

  return useQuery({
    queryKey: ["trading", "session-zones", symbol, daysOrFromDate],
    queryFn: () => apiClient.get<SessionZonesResponse>(queryString),
    refetchInterval: 30000, // Refresh every 30 seconds to extend the live session
  });
};

// Backtest Trades (Entry/SL/TP overlay on chart)
export interface BacktestTrade {
  type: "BUY" | "SELL";
  entry_price: number;
  sl: number | null;
  tp: number | null;
  profit: number;
  lot_size: number;
  session: string;
  entry_time: string;
  entry_time_ts: number; // unix seconds
  exit_time: string | null;
  exit_time_ts: number | null; // unix seconds
}

export interface BacktestTradesResponse {
  trades: BacktestTrade[];
  total_trades: number;
  last_updated: string;
}

export const useBacktestTrades = (symbol: string = "XAUUSD") => {
  return useQuery({
    queryKey: ["trading", "backtest-trades", symbol],
    queryFn: () => apiClient.get<BacktestTradesResponse>(`/trading/backtest-trades?symbol=${encodeURIComponent(symbol)}`),
    staleTime: 900000, // 15 min stale
  });
};

// Rongsokan API Hooks
export const useRongsokanMarketStructureLines = (fromDate?: string, toDate?: string) => {
  const params = new URLSearchParams();
  if (fromDate) params.set("from_date", fromDate);
  if (toDate) params.set("to_date", toDate);
  const queryString = params.toString();
  return useQuery({
    queryKey: ["trading", "rongsokan-structure-lines", fromDate ?? "2020-01-01"],
    queryFn: () => apiClient.get<MarketStructureLines>(`/trading/rongsokan-structure-lines?${queryString}`),
    refetchInterval: 900000, // Refresh every 15 minutes
    staleTime: 900000, // Don't refetch within 15 minutes
  });
};

export const useRongsokanBacktestTrades = () => {
  return useQuery({
    queryKey: ["trading", "rongsokan-trades"],
    queryFn: () => apiClient.get<BacktestTradesResponse>("/trading/rongsokan-trades"),
    staleTime: 900000, // 15 min stale
  });
};

export interface RongsokanChartDataResponse {
  symbol: string;
  timeframe: string;
  candles: Array<{
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    ema200?: number;
  }>;
  ema_periods: { ema200: number };
  mode: string;
  from_date: string;
  center_date?: string;
  candles_count: number;
  timezone: {
    broker_offset_hours: number;
    display_mode: string;
    candle_times_are_utc: boolean;
  };
}

export const useRongsokanChartData = (
  symbol: string = "XAUUSD",
  timeframe: string = "M15",
  fromDate: string = "2020-01-01",
  mode: "recent" | "full" | "window" = "recent",
  centerDate?: string
) => {
  const params = new URLSearchParams();
  params.set("symbol", symbol);
  params.set("timeframe", timeframe);
  params.set("from_date", fromDate);
  params.set("mode", mode);
  if (centerDate) params.set("center_date", centerDate);

  const url = timeframe === "M1"
    ? `/trading/chart/data?symbol=${symbol}&timeframe=M1&count=6000`
    : `/trading/chart/rongsokan-data?${params.toString()}`;

  return useQuery({
    queryKey: ["trading", "rongsokan-chart-data", symbol, timeframe, fromDate, mode, centerDate ?? ""],
    queryFn: () => apiClient.get<RongsokanChartDataResponse>(url),
    refetchInterval: timeframe === "M1" ? 10000 : (mode === "recent" ? 30000 : false),
    staleTime: timeframe === "M1" ? 10000 : (mode === "recent" ? 30000 : 900000),
  });
};

export const useRongsokanTauriChartData = (
  symbol: string = "XAUUSD",
  timeframe: string = "M15",
  fromDate: string,
  mode: "quick" | "recent" | "full" | "window" = "quick",
  centerDate?: string
) => {
  return useQuery({
    queryKey: ["trading", "rongsokan-tauri-chart-data", symbol, timeframe, fromDate, mode, centerDate ?? ""],
    queryFn: async () => {
      const res = await invoke<RongsokanChartDataResponse>("get_rongsokan_candles", {
        req: {
          symbol,
          timeframe,
          mode,
          from_date: fromDate,
          center_date: centerDate,
        },
      });
      return res;
    },
    refetchInterval: mode === "recent" || mode === "quick" ? 30000 : false,
    staleTime: mode === "recent" || mode === "quick" ? 30000 : 900000,
  });
};
