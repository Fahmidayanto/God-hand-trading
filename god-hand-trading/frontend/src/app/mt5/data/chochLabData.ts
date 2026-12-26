import chochBear2026 from "./chochBear2026.json";
import chochBull2026 from "./chochBull2026.json";

export type ChochMode = "bull" | "bear";

export interface ChochCandle {
  index: number;
  offset: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface ChochEvents {
  preChoch: number;
  choch: number;
  postChoch: number;
  pullback: number;
  bos: number;
  expansion: number;
}

export interface ChochPriorEvent {
  index: number;
  time: string;
  label: string;
  price: number;
  isHigh: boolean;
}

export interface ChochDataset {
  mode: string;
  date: string;
  tradesDate: string;
  trendBadge: string;
  totalBars: number;
  events: ChochEvents;
  priorEvents?: ChochPriorEvent[];
  candles: { time: string; open: number; high: number; low: number; close: number }[];
}

export interface ChochPhase {
  step: 1 | 2 | 3;
  label: string;
  flags: Record<string, boolean | string>;
  focusStart: number;
  focusEnd: number;
  note: string;
}

export interface ChochMeta {
  label: string;
  dateLabel: string;
  lineRef: string;
  summary: string;
  trendBadge: "BULLISH" | "BEARISH";
  accent: "blue" | "emerald";
}

export const CHOCH_MODE_ORDER: ChochMode[] = ["bull", "bear"];

export const CHOCH_DATASETS: Record<ChochMode, ChochDataset> = {
  bull: chochBull2026 as ChochDataset,
  bear: chochBear2026 as ChochDataset,
};

export const CHOCH_META: Record<ChochMode, ChochMeta> = {
  bull: {
    label: "CHoCH Bullish — 2026-11-23",
    dateLabel: "23 Nov 2026",
    lineRef: "DetectAndDraw_M15 baris 7303-7386",
    summary:
      "Data real XAUUSD M15: setelah LL 3514.45 & BoS Bearish 3514.45, swing low 3502.81 (preChochLL_M15) terkonfirmasi, lalu close 23 Nov 03:00 menembus HH lama 3595.15 + 50 x _Point. Diikuti BoS Bullish 23 Nov 15:45 dan ekspansi HH 3689.63.",
    trendBadge: "BULLISH",
    accent: "emerald",
  },
  bear: {
    label: "CHoCH Bearish — 2026-10-19",
    dateLabel: "19 Okt 2026",
    lineRef: "DetectAndDraw_M15 baris 7543-7585",
    summary:
      "Data real XAUUSD M15: setelah CHoCH Bullish 4168.51 & HH 4199.10, swing high 4190.33 (preChochHH_M15) terkonfirmasi, lalu close 19 Okt 17:00 menembus LL lama 4150.16 - 5 x _Point. Diikuti BoS Bearish 20 Okt 12:45 dan ekspansi LL 4111.60.",
    trendBadge: "BEARISH",
    accent: "blue",
  },
};

export function getChochCandles(dataset: ChochDataset): ChochCandle[] {
  return dataset.candles.map((c, idx) => ({
    index: idx,
    offset: idx - dataset.events.choch,
    time: c.time,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  }));
}

export function getChochPhases(mode: ChochMode, dataset: ChochDataset): ChochPhase[] {
  const e = dataset.events;
  const last = dataset.totalBars - 1;
  const clamp = (n: number) => Math.max(0, Math.min(last, n));
  if (mode === "bull") {
    return [
      {
        step: 1,
        label: "Sebelum — preChochLL",
        flags: { preChochLL_M15: "3502.81 swing low", lastAcceptedHH_M15: "3595.15" },
        focusStart: clamp(e.preChoch - 15),
        focusEnd: clamp(e.preChoch + 6),
        note: "Swing low 3502.81 (20 Nov 20:45) setelah BoS Bearish terkonfirmasi sebagai preChochLL_M15.",
      },
      {
        step: 2,
        label: "CHoCH Bullish",
        flags: {
          chochBullish_M15: true,
          chochBullishConfirmedFlag_M15: true,
          closeBreak: "3595.15 + 50 x _Point",
        },
        focusStart: clamp(e.preChoch - 2),
        focusEnd: clamp(e.choch + 10),
        note: "23 Nov 03:00 — close menembus HH lama 3595.15; flag bearish direset, preChochLL_M15 disimpan.",
      },
      {
        step: 3,
        label: "Sesudah — BoS & HH",
        flags: {
          bosBullishConfirmedFlag_M15: true,
          bosLevel: "3637.00",
          expansionHH: "3689.63",
        },
        focusStart: clamp(e.postChoch - 6),
        focusEnd: clamp(e.expansion + 8),
        note: "BoS Bullish 23 Nov 15:45 (3637.00) diikuti ekspansi HH 3689.63.",
      },
    ];
  }
  return [
    {
      step: 1,
      label: "Sebelum — preChochHH",
      flags: { preChochHH_M15: "4190.33 swing high", lastAcceptedLL_M15: "4150.16" },
      focusStart: clamp(e.preChoch - 15),
      focusEnd: clamp(e.preChoch + 6),
      note: "Swing high 4190.33 (19 Okt 10:30) setelah CHoCH Bull & HH 4199.10 terkonfirmasi sebagai preChochHH_M15.",
    },
    {
      step: 2,
      label: "CHoCH Bearish",
      flags: {
        chochBearish_M15: true,
        chochBearishConfirmedFlag_M15: true,
        closeBreak: "4150.16 - 5 x _Point",
      },
      focusStart: clamp(e.preChoch - 2),
      focusEnd: clamp(e.choch + 10),
      note: "19 Okt 17:00 — close menembus LL lama 4150.16; flag bullish direset, preChochHH_M15 disimpan.",
    },
    {
      step: 3,
      label: "Sesudah — BoS & LL",
      flags: {
        bosBearishConfirmedFlag_M15: true,
        bosLevel: "4115.49",
        expansionLL: "4111.60",
      },
      focusStart: clamp(e.postChoch - 6),
      focusEnd: clamp(e.bos + 12),
      note: "BoS Bearish 20 Okt 12:45 (4115.49) diikuti ekspansi LL 4111.60.",
    },
  ];
}
