// Shared types for the MT5 Replay module (moved verbatim from replay.tsx).
import type { SELECT_ACCENTS } from "./constants";

export type SelectAccent = keyof typeof SELECT_ACCENTS;

export interface LiquidityTargetToggles {
  pdhPdl: boolean;
  pwhPwl: boolean;
  session: boolean;
  equalHighLow: boolean;
  clearSwing: boolean;
  fvg: boolean;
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

export interface EntryToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  disabledReason?: string;
}

export interface SlideOnOffToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: () => void;
  accent?: "sky" | "purple" | "amber" | "cyan";
  badgeText?: string;
  disabled?: boolean;
  tooltipFungsi?: string;
  tooltipContoh?: string;
}

export interface StrategyTooltipProps {
  fungsi: string;
  contoh: string;
}

export interface CustomSelectProps<T> {
  value: T;
  onChange: (val: T) => void;
  options: T[];
  getLabel: (val: T) => string;
  accent?: keyof typeof SELECT_ACCENTS;
  className?: string;
}
