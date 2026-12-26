import bosBear2026 from "./bosBear2026.json";
import bosBull2026 from "./bosBull2026.json";

export type BosMode = "bull" | "bear";

export interface BosCandle {
  index: number;
  offset: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface BosEvents {
  preChoch: number;
  choch: number;
  postChoch: number;
  pullback: number;
  bos: number;
  expansion: number;
  pullback2: number;
  bos2: number;
  expansion2: number;
}

export interface BosPriorEvent {
  label: string;
  price: number;
  index: number;
}

export interface BosDataset {
  mode: string;
  date: string;
  tradesDate: string;
  trendBadge: string;
  totalBars: number;
  events: BosEvents;
  priorEvents: BosPriorEvent[];
  candles: { time: string; open: number; high: number; low: number; close: number }[];
}

export interface BosPhase {
  step: 1 | 2 | 3;
  label: string;
  flags: Record<string, boolean | string>;
  focusStart: number;
  focusEnd: number;
  note: string;
}

export interface BosMeta {
  label: string;
  dateLabel: string;
  lineRef: string;
  summary: string;
  trendBadge: "BULLISH" | "BEARISH";
  accent: "blue" | "emerald";
}

export const BOS_MODE_ORDER: BosMode[] = ["bull", "bear"];

export const BOS_DATASETS: Record<BosMode, BosDataset> = {
  bull: bosBull2026 as BosDataset,
  bear: bosBear2026 as BosDataset,
};

export const BOS_META: Record<BosMode, BosMeta> = {
  bull: {
    label: "BoS Bullish 2x — 2026-01-09",
    dateLabel: "8–12 Jan 2026",
    lineRef: "DetectAndDraw_M15 baris 7810-7920",
    summary:
      "Data real XAUUSD M15 siklus penuh MaxBoSCycle_M15 = 2: preChochLL 4407.73 -> CHoCH Bullish 4439.75 (close 4447.98) -> BoS Bullish #1 4483.92 (9 Jan 15:30, close 4486.95) -> HH 4517.20 -> pullback HL 4481.98 -> BoS Bullish #2 4517.20 (12 Jan 01:00, close 4530.02) -> ekspansi HH 4601.17.",
    trendBadge: "BULLISH",
    accent: "emerald",
  },
  bear: {
    label: "BoS Bearish 2x — 2026-03-18",
    dateLabel: "18–19 Mar 2026",
    lineRef: "DetectAndDraw_M15 baris 8063-8138",
    summary:
      "Data real XAUUSD M15 siklus penuh MaxBoSCycle_M15 = 2: preChochHH 5016.30 -> CHoCH Bearish 4973.51 (close 4967.86) -> BoS Bearish #1 4834.17 (18 Mar 22:00, close 4825.80) -> LL 4805.23 -> pullback LH 4866.95 -> BoS Bearish #2 4805.23 (19 Mar 08:30, close 4786.21) -> ekspansi LL 4502.57.",
    trendBadge: "BEARISH",
    accent: "blue",
  },
};

export function getBosCandles(dataset: BosDataset): BosCandle[] {
  return dataset.candles.map((c, idx) => ({
    index: idx,
    offset: idx - dataset.events.bos,
    time: c.time,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  }));
}

export function getBosPhases(mode: BosMode, dataset: BosDataset): BosPhase[] {
  const e = dataset.events;
  const last = dataset.totalBars - 1;
  const clamp = (n: number) => Math.max(0, Math.min(last, n));
  if (mode === "bull") {
    return [
      {
        step: 1,
        label: "Konteks — preChoch & CHoCH",
        flags: {
          preChochLL_M15: "4407.73",
          chochBullish: "4439.75 (8 Jan 17:00)",
          lastAcceptedLL_M15: "4452.87 (HL pullback)",
        },
        focusStart: clamp(e.preChoch - 4),
        focusEnd: clamp(e.pullback + 6),
        note: "CHoCH Bullish 8 Jan 17:00 (close 4447.98) memulai tren naik. HH 4483.92 menjadi target BoS #1 setelah pullback HL 4452.87.",
      },
      {
        step: 2,
        label: "BoS Bullish #1",
        flags: {
          bosBullishConfirmedFlag_M15: true,
          closeBreak: "4486.95 > 4483.92 + 50 x _Point",
          bosCycleBuy_M15: "1 / 2",
        },
        focusStart: clamp(e.postChoch - 2),
        focusEnd: clamp(e.expansion + 4),
        note: "9 Jan 15:30 — close menembus HH 4483.92, counter bosCycleBuy_M15 = 1 / 2, lalu membentuk HH baru 4517.20.",
      },
      {
        step: 3,
        label: "BoS Bullish #2 & Ekspansi",
        flags: {
          bosCycleBuy_M15: "2 / 2 (MaxBoSCycle)",
          closeBreak: "4530.02 > 4517.20 + 50 x _Point",
          expansionHH: "4601.17",
        },
        focusStart: clamp(e.pullback2 - 2),
        focusEnd: clamp(e.expansion2 + 6),
        note: "12 Jan 01:00 — setelah pullback HL 4481.98, close menembus HH 4517.20 (BoS #2). Ekspansi berlanjut ke HH 4601.17.",
      },
    ];
  }
  return [
    {
      step: 1,
      label: "Konteks — preChoch & CHoCH",
      flags: {
        preChochHH_M15: "5016.30",
        chochBearish: "4973.51 (18 Mar 12:45)",
        llTarget: "4834.17 (18 Mar 15:15)",
      },
      focusStart: clamp(e.preChoch - 4),
      focusEnd: clamp(e.pullback + 6),
      note: "CHoCH Bearish 18 Mar 12:45 (close 4967.86) memulai tren turun. LL 4834.17 menjadi target BoS #1; blok BoS Bearish tidak menghitung ulang lastAcceptedHH_M15.",
    },
    {
      step: 2,
      label: "BoS Bearish #1",
      flags: {
        bosBearishConfirmedFlag_M15: true,
        closeBreak: "4825.80 < 4834.17 - 50 x _Point",
        bosCycleSell_M15: "1 / 2",
      },
      focusStart: clamp(e.postChoch - 2),
      focusEnd: clamp(e.expansion + 4),
      note: "18 Mar 22:00 — close menembus LL 4834.17, counter bosCycleSell_M15 = 1 / 2, lalu membentuk LL baru 4805.23.",
    },
    {
      step: 3,
      label: "BoS Bearish #2 & Ekspansi",
      flags: {
        bosCycleSell_M15: "2 / 2 (MaxBoSCycle)",
        closeBreak: "4786.21 < 4805.23 - 50 x _Point",
        expansionLL: "4502.57",
      },
      focusStart: clamp(e.pullback2 - 2),
      focusEnd: clamp(e.expansion2 + 6),
      note: "19 Mar 08:30 — setelah pullback LH 4866.95, close menembus LL 4805.23 (BoS #2). Ekspansi turun tajam ke LL 4502.57.",
    },
  ];
}
