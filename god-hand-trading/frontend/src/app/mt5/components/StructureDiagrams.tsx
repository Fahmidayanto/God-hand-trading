export interface StructureImageSpec {
  src: string;
  caption: string;
}

export const CARD_PNG_MAP: Record<string, StructureImageSpec> = {
  // Tab 1: Structure
  "struct-pivot": {
    src: "/images/vibranium/struct-pivot.png?v=2",
    caption: "Ilustrasi Chart — Swing Pivot HH / LL (WindowSize 25)",
  },
  "struct-choch": {
    src: "/images/vibranium/struct-choch.png?v=2",
    caption: "Ilustrasi Chart — CHoCH Bullish & preChochLL",
  },
  "struct-bos": {
    src: "/images/vibranium/struct-bos.png?v=2",
    caption: "Ilustrasi Chart — BoS #1 & BoS #2 (MaxBoSCycle = 2)",
  },
  "struct-ema": {
    src: "/images/vibranium/struct-ema.png?v=2",
    caption: "Ilustrasi Chart — EMA200 Multi-Timeframe (M15 / H1 / H4)",
  },
  "struct-warmup": {
    src: "/images/vibranium/struct-warmup.png?v=2",
    caption: "Ilustrasi Chart — WarmUp 200 Bar & Resume State",
  },

  // Tab 2: Eksekusi & Filter
  "entry-trigger": {
    src: "/images/vibranium/entry-trigger.png?v=3",
    caption: "Ilustrasi Chart — Trigger Entry BUY (CHoCH / BoS + EMA200 M15)",
  },
  "entry-reject": {
    src: "/images/vibranium/entry-reject.png?v=2",
    caption: "Ilustrasi Alur — 5 Gate Filter & Pencatatan REJECTED",
  },
  "entry-size": {
    src: "/images/vibranium/entry-size.png?v=2",
    caption: "Ilustrasi Aturan — Hybrid SL 3 Zona & TP Entry",
  },

  // Tab 3: Risk & Exit
  "risk-scaling": {
    src: "/images/vibranium/risk-scaling.png?v=2",
    caption: "Ilustrasi Chart — Price-Ratio Dynamic Scaling (Base 4500)",
  },
  "risk-sltp": {
    src: "/images/vibranium/risk-sltp.png?v=2",
    caption: "Ilustrasi Level — Peta Jarak SL / TP Awal",
  },
  "risk-trailing": {
    src: "/images/vibranium/risk-trailing.png?v=3",
    caption: "Ilustrasi Chart — Dynamic Trailing Stop 3 Tahap & TP Expansion",
  },
  "risk-exit": {
    src: "/images/vibranium/risk-exit.png?v=2",
    caption: "Ilustrasi Jalur — Aturan Exit (SL/TP, 3_BOS_EXIT, 24H_FORCE, PROFIT_TARGET)",
  },
};
