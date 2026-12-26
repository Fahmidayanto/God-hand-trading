import { Building2, Brain, Newspaper, Shield } from "lucide-react";

export { DEFAULT_STRATEGY_PARAMS } from "./engine/simulationEngine";

export const SPEED_MAP: Record<string, number> = {
  "1x": 400,
  "2x": 200,
  "3x": 100,
  "5x": 50,
  "10x": 20,
};

export const INITIAL_BALANCE = 1000.00;

export const MONTHS = [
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

export const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

export const SELECT_ACCENTS = {
  blue: { border: "rgba(59, 130, 246, 0.45)", bg: "rgba(239, 246, 255, 0.95)", text: "#1e40af", shadow: "rgba(59, 130, 246, 0.15)" },
  purple: { border: "rgba(139, 92, 246, 0.45)", bg: "rgba(250, 245, 255, 0.95)", text: "#6b21a8", shadow: "rgba(139, 92, 246, 0.15)" },
};

export const AGENT_PANEL_DEFS = [
  { key: "market_structure" as const, name: "Market Structure Agent", icon: Building2, color: "var(--neon-blue)", bg: "rgba(59,130,246,0.2)" },
  { key: "ml_prediction" as const, name: "ML Filter Agent", icon: Brain, color: "var(--neon-purple)", bg: "rgba(139,92,246,0.2)" },
  { key: "sentiment" as const, name: "Sentiment Agent", icon: Newspaper, color: "var(--neon-emerald)", bg: "rgba(16,185,129,0.2)" },
  { key: "risk_management" as const, name: "Risk Manager", icon: Shield, color: "var(--neon-amber)", bg: "rgba(251,191,36,0.2)" },
];

export const AVAILABLE_YEARS = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"];
