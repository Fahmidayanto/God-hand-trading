import pivotFlowHL2026 from "./pivotFlowHL2026.json";
import pivotFlowLH2026 from "./pivotFlowLH2026.json";
import pivotFlowLH2026_2 from "./pivotFlowLH2026_2.json";

export type PivotMode = "combined" | "lh" | "hl";

interface RealFlowData {
  mode: string;
  trendBadge: string;
  totalBars: number;
  events: {
    oldPivot: number;
    choch: number;
    postChoch: number;
    bos: number;
    anchor: number;
    target: number;
  };
  candles: { time: string; open: number; high: number; low: number; close: number }[];
}

const HL_FLOW = pivotFlowHL2026 as RealFlowData;
const LH_FLOW = pivotFlowLH2026 as RealFlowData;
const LH_FLOW_2 = pivotFlowLH2026_2 as RealFlowData;

export function getLHFlowData(slideIdx: 0 | 1): RealFlowData {
  return slideIdx === 1 ? LH_FLOW_2 : LH_FLOW;
}

export function buildLHModeMeta(base: PivotModeMeta, slideIdx: 0 | 1): PivotModeMeta {
  if (slideIdx === 0) return base;
  const f = LH_FLOW_2;
  return {
    ...base,
    anchorIndex: f.events.anchor,
    title: "Lower High (LH) — Window Asimetris (XAUUSD M15 2026-11-19)",
    summary:
      "Data real XAUUSD M15 16-19 Nov 2026 (TRUE Asimetris): BoS Bearish (18 Nov 02:15), LL pasca-BoS 3693.38 (19 Nov 05:00) sebagai batas kiri, lalu LH 3744.40 (19 Nov 07:30) — jarak 10 bar dari anchor, gagal simetris karena 12 bar lebih tinggi sebelum anchor (puncak 3744.61).",
    totalBars: f.totalBars,
    flowEvents: {
      oldPivotIdx: f.events.oldPivot,
      chochBarIndex: f.events.choch,
      postChochPivotIdx: f.events.postChoch,
      bosBarIndex: f.events.bos,
      anchorIndex: f.events.anchor,
      targetPivotIndex: f.events.target,
    },
    flowPhases: [
      {
        step: 1,
        label: "CHoCH Bearish",
        trendBadge: "BEARISH",
        flags: { chochBearish_M15: true, chochBearishConfirmedFlag_M15: true },
        focusStart: f.events.oldPivot,
        focusEnd: f.events.choch + 4,
        note: "12 Nov 2026 15:15 — CHoCH Bearish 3914.40 mengawali leg turun menuju BoS 16 Nov & 18 Nov.",
      },
      {
        step: 2,
        label: "BoS Bearish",
        trendBadge: "BEARISH",
        flags: { bosBearishConfirmedFlag_M15: true, postChoCH_LL_M15: "3832.35" },
        focusStart: Math.max(0, f.events.postChoch - 4),
        focusEnd: f.events.bos + 4,
        note: "18 Nov 2026 02:15 — BoS Bearish menembus LL 3832.35 mengonfirmasi tren turun.",
      },
      {
        step: 3,
        label: "LL pasca-BoS",
        trendBadge: "BEARISH",
        flags: { llAfterBosConfirmedFlag_M15: true, lastTimeLL_M15: "3693.38" },
        focusStart: Math.max(0, f.events.anchor - 20),
        focusEnd: Math.min(f.totalBars - 1, f.events.anchor + 4),
        note: "19 Nov 2026 05:00 — LL pasca-BoS 3693.38 menjadi batas kiri window asimetris (lastTimeLL_M15).",
      },
      {
        step: 4,
        label: "LH Asimetris",
        trendBadge: "BEARISH",
        flags: { isLHCandidate_M15: true, windowKiri: "lastTimeLL_M15", windowKanan: "25 bar" },
        focusStart: f.events.anchor + 1,
        focusEnd: f.totalBars - 1,
        note: "LH 19 Nov 07:30 (3744.40): jarak 10 bar dari anchor; 12 bar lebih tinggi sebelum anchor (3744.61) diabaikan, kanan tetap 25 bar penuh.",
      },
    ],
    pivots: [
      {
        type: "LH",
        label: "LH",
        index: f.events.target,
        isHigh: true,
        color: "#d97706",
        leftStart: f.events.anchor + 1,
        leftEnd: f.events.target - 1,
        rightStart: f.events.target + 1,
        rightEnd: f.totalBars - 1,
      },
    ],
  };
}

export interface PivotCandle {
  index: number; // 0..totalBars-1
  offset: number; // relative to primary pivot index (25)
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface PivotMarkerDef {
  type: string;
  label: string;
  acceptedLabel?: string;
  index: number;
  isHigh: boolean;
  color: string;
  leftStart: number; // inclusive
  leftEnd: number; // inclusive
  rightStart: number; // inclusive
  rightEnd: number; // inclusive
}

export interface PivotMarker extends PivotMarkerDef {
  price: number;
}

export type TrendBadge = "BEARISH" | "BULLISH" | "NETRAL";

export interface FlowPhase {
  step: 1 | 2 | 3 | 4;
  label: string;
  trendBadge: TrendBadge;
  flags: Record<string, boolean | string>;
  focusStart: number;
  focusEnd: number;
  note: string;
}

export interface FlowEvents {
  oldPivotIdx: number;
  chochBarIndex: number;
  postChochPivotIdx: number;
  bosBarIndex: number;
  anchorIndex: number;
  targetPivotIndex: number;
}

export interface PivotModeMeta {
  id: PivotMode;
  label: string;
  shortLabel: string;
  isHigh: boolean;
  isAsymmetric: boolean;
  anchorIndex: number | null; // For asymmetric mode: LL / HH boundary index
  anchorLabel: string;
  title: string;
  lineRef: string;
  condition: string;
  summary: string;
  accent: "blue" | "emerald" | "amber" | "purple";
  totalBars: number;
  pivots: PivotMarkerDef[];
  trendBadge: TrendBadge;
  flowPhases?: FlowPhase[];
  flowEvents?: FlowEvents;
}

export const WINDOW_SIZE = 25;
export const PIVOT_INDEX = 25; // primary pivot index on 51-bar modes
export const TOTAL_BARS = WINDOW_SIZE * 2 + 1; // 51 bars

const LL_PIVOT_INDEX = 60;
const COMBINED_TOTAL_BARS = 86; // 0..85, enough for LL (60) + 25 right bars

export const PIVOT_MODES: PivotModeMeta[] = [
  {
    id: "combined",
    label: "HH + LL Gabungan",
    shortLabel: "HH + LL",
    isHigh: true,
    isAsymmetric: false,
    anchorIndex: null,
    anchorLabel: "",
    title: "Swing High (HH) + Swing Low (LL) — Timeline Kontinu",
    lineRef: "Dev_Bot_v14_Vibranium.cs baris 6142-6235",
    condition: "HH[i] >= 25 kiri & 25 kanan | LL[j] <= 25 kiri & 25 kanan",
    summary:
      "Satu timeline M15 kontinu memuat satu Swing High (HH) di bar 25 dan satu Swing Low (LL) di bar 60. Masing-masing pivot punya 25 bar kiri dan 25 bar kanan penuh sehingga validasi WindowSize_M15 = 25 berjalan nyata.",
    accent: "blue",
    trendBadge: "NETRAL",
    totalBars: COMBINED_TOTAL_BARS,
    pivots: [
      {
        type: "HH",
        label: "HH",
        acceptedLabel: "lastAcceptedHH_M15",
        index: 25,
        isHigh: true,
        color: "#1d4ed8",
        leftStart: 0,
        leftEnd: 24,
        rightStart: 26,
        rightEnd: 50,
      },
      {
        type: "LL",
        label: "LL",
        acceptedLabel: "lastAcceptedLL_M15",
        index: LL_PIVOT_INDEX,
        isHigh: false,
        color: "#047857",
        leftStart: 35,
        leftEnd: 59,
        rightStart: 61,
        rightEnd: 85,
      },
    ],
  },
  {
    id: "lh",
    label: "LH Asimetris (Post-BoS Bear)",
    shortLabel: "LH Asimetris",
    isHigh: true,
    isAsymmetric: true,
    anchorIndex: LH_FLOW.events.anchor,
    anchorLabel: "lastTimeLL_M15",
    title: "Lower High (LH) — Window Asimetris (XAUUSD M15 2026)",
    lineRef: "Dev_Bot_v14_Vibranium.cs baris 6154-6180",
    condition: "kiri berhenti di lastTimeLL_M15 | kanan tetap 25 bar",
    summary:
      "Data real XAUUSD M15 20-23 Okt 2026 (TRUE Asimetris): CHoCH Bearish (21 Okt 04:00), BoS Bearish (23 Okt 17:15), LL pasca-BoS 3975.49 (23 Okt 17:30) sebagai batas kiri, lalu LH 4006.42 (23 Okt 19:45) — jarak 9 bar dari anchor, gagal simetris karena 16 bar lebih tinggi sebelum anchor (puncak 4025.51).",
    accent: "amber",
    trendBadge: "BEARISH",
    totalBars: LH_FLOW.totalBars,
    flowEvents: {
      oldPivotIdx: LH_FLOW.events.oldPivot,
      chochBarIndex: LH_FLOW.events.choch,
      postChochPivotIdx: LH_FLOW.events.postChoch,
      bosBarIndex: LH_FLOW.events.bos,
      anchorIndex: LH_FLOW.events.anchor,
      targetPivotIndex: LH_FLOW.events.target,
    },
    flowPhases: [
      {
        step: 1,
        label: "CHoCH Bearish",
        trendBadge: "BEARISH",
        flags: { chochBearish_M15: true, chochBearishConfirmedFlag_M15: true },
        focusStart: LH_FLOW.events.oldPivot,
        focusEnd: LH_FLOW.events.choch + 4,
        note: "21 Okt 2026 04:00 — close menembus LL lama 4111.60 (buffer 5 x _Point); HH 4155.32 dicatat sebagai referensi preChochHH.",
      },
      {
        step: 2,
        label: "BoS Bearish",
        trendBadge: "BEARISH",
        flags: { bosBearishConfirmedFlag_M15: true, postChoCH_LL_M15: "acuan break" },
        focusStart: Math.max(0, LH_FLOW.events.postChoch - 4),
        focusEnd: LH_FLOW.events.bos + 4,
        note: "23 Okt 2026 17:15 — BoS Bearish menembus LL 3986.60 mengonfirmasi tren turun.",
      },
      {
        step: 3,
        label: "LL pasca-BoS",
        trendBadge: "BEARISH",
        flags: { llAfterBosConfirmedFlag_M15: true, lastTimeLL_M15: "batas kiri terkunci" },
        focusStart: Math.max(0, LH_FLOW.events.anchor - 20),
        focusEnd: Math.min(LH_FLOW.totalBars - 1, LH_FLOW.events.anchor + 4),
        note: "23 Okt 2026 17:30 — LL pasca-BoS 3975.49 menjadi batas kiri window asimetris (lastTimeLL_M15).",
      },
      {
        step: 4,
        label: "LH Asimetris",
        trendBadge: "BEARISH",
        flags: { isLHCandidate_M15: true, windowKiri: "lastTimeLL_M15", windowKanan: "25 bar" },
        focusStart: LH_FLOW.events.anchor + 1,
        focusEnd: LH_FLOW.totalBars - 1,
        note: "LH 23 Okt 19:45 (4006.42): jarak 9 bar dari anchor; 16 bar lebih tinggi sebelum anchor (hingga 4025.51) diabaikan, kanan tetap 25 bar penuh.",
      },
    ],
    pivots: [
      {
        type: "LH",
        label: "LH",
        index: LH_FLOW.events.target,
        isHigh: true,
        color: "#d97706",
        leftStart: LH_FLOW.events.anchor + 1,
        leftEnd: LH_FLOW.events.target - 1,
        rightStart: LH_FLOW.events.target + 1,
        rightEnd: LH_FLOW.totalBars - 1,
      },
    ],
  },
  {
    id: "hl",
    label: "HL Asimetris (Post-BoS Bull)",
    shortLabel: "HL Asimetris",
    isHigh: false,
    isAsymmetric: true,
    anchorIndex: HL_FLOW.events.anchor,
    anchorLabel: "time_lastHHAfterBos_M15",
    title: "Higher Low (HL) — Window Asimetris (XAUUSD M15 2026)",
    lineRef: "Dev_Bot_v14_Vibranium.cs baris 6187-6211",
    condition: "kiri berhenti di time_lastHHAfterBos_M15 | kanan tetap 25 bar",
    summary:
      "Data real XAUUSD M15 16-21 Sep 2026 (TRUE Asimetris): CHoCH Bullish (17 Sep 15:15), BoS Bullish (18 Sep 09:00), HH pasca-BoS 4397.03 (18 Sep 20:45) sebagai batas kiri, lalu HL 4353.10 (21 Sep 01:00) — jarak 9 bar dari anchor, gagal simetris karena 9 bar lebih rendah sebelum anchor (terendah 4347.23).",
    accent: "purple",
    trendBadge: "BULLISH",
    totalBars: HL_FLOW.totalBars,
    flowEvents: {
      oldPivotIdx: HL_FLOW.events.oldPivot,
      chochBarIndex: HL_FLOW.events.choch,
      postChochPivotIdx: HL_FLOW.events.postChoch,
      bosBarIndex: HL_FLOW.events.bos,
      anchorIndex: HL_FLOW.events.anchor,
      targetPivotIndex: HL_FLOW.events.target,
    },
    flowPhases: [
      {
        step: 1,
        label: "CHoCH Bullish",
        trendBadge: "BULLISH",
        flags: { chochBullish_M15: true, chochBullishConfirmedFlag_M15: true },
        focusStart: HL_FLOW.events.oldPivot,
        focusEnd: HL_FLOW.events.choch + 4,
        note: "17 Sep 2026 15:15 — close menembus HH lama 4367.15 (buffer 50 x _Point); LL 4234.94 dicatat sebagai referensi preChochLL.",
      },
      {
        step: 2,
        label: "BoS Bullish",
        trendBadge: "BULLISH",
        flags: { bosBullishConfirmedFlag_M15: true, postChoCH_HH_M15: "acuan break" },
        focusStart: Math.max(0, HL_FLOW.events.postChoch - 4),
        focusEnd: HL_FLOW.events.bos + 4,
        note: "18 Sep 2026 09:00 — BoS Bullish menembus HH 4381.27 mengonfirmasi tren naik.",
      },
      {
        step: 3,
        label: "HH pasca-BoS",
        trendBadge: "BULLISH",
        flags: { hhAfterBosConfirmedFlag_M15: true, time_lastHHAfterBos_M15: "batas kiri terkunci" },
        focusStart: Math.max(0, HL_FLOW.events.anchor - 20),
        focusEnd: Math.min(HL_FLOW.totalBars - 1, HL_FLOW.events.anchor + 4),
        note: "18 Sep 2026 20:45 — HH pasca-BoS 4397.03 menjadi batas kiri window asimetris (time_lastHHAfterBos_M15).",
      },
      {
        step: 4,
        label: "HL Asimetris",
        trendBadge: "BULLISH",
        flags: { isHLCandidate_M15: true, windowKiri: "time_lastHHAfterBos_M15", windowKanan: "25 bar" },
        focusStart: HL_FLOW.events.anchor + 1,
        focusEnd: HL_FLOW.totalBars - 1,
        note: "HL 21 Sep 01:00 (4353.10): jarak 9 bar dari anchor; 9 bar lebih rendah sebelum anchor (hingga 4347.23) diabaikan, kanan tetap 25 bar penuh.",
      },
    ],
    pivots: [
      {
        type: "HL",
        label: "HL",
        index: HL_FLOW.events.target,
        isHigh: false,
        color: "#7c3aed",
        leftStart: HL_FLOW.events.anchor + 1,
        leftEnd: HL_FLOW.events.target - 1,
        rightStart: HL_FLOW.events.target + 1,
        rightEnd: HL_FLOW.totalBars - 1,
      },
    ],
  },
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

interface CandleSeed {
  level: number;
  bodyDir: number;
  extraHigh?: number;
  extraLow?: number;
}

function candlesFromSeeds(seeds: CandleSeed[], baseIndex: number): PivotCandle[] {
  return seeds.map((s, idx) => {
    const body = idx === baseIndex ? 1.1 : 0.45 + ((idx * 7) % 5) * 0.14;
    const open = round2(s.level - s.bodyDir * body * 0.5);
    const close = round2(s.level + s.bodyDir * body * 0.5);
    const upperWick = 0.4 + ((idx * 3) % 4) * 0.18 + (s.extraHigh ?? 0);
    const lowerWick = 0.4 + ((idx * 5) % 4) * 0.18 + (s.extraLow ?? 0);
    return {
      index: idx,
      offset: idx - baseIndex,
      open,
      close,
      high: round2(Math.max(open, close) + upperWick),
      low: round2(Math.min(open, close) - lowerWick),
    };
  });
}

function buildCombinedCandles(): PivotCandle[] {
  const seeds: CandleSeed[] = [];
  for (let idx = 0; idx < COMBINED_TOTAL_BARS; idx++) {
    let level: number;
    if (idx <= PIVOT_INDEX) {
      // rise into HH at bar 25
      level = 3196 + (idx / PIVOT_INDEX) * 8;
    } else if (idx <= LL_PIVOT_INDEX) {
      // decline into LL at bar 60
      level = 3204 - ((idx - PIVOT_INDEX) / (LL_PIVOT_INDEX - PIVOT_INDEX)) * 10;
    } else {
      // recover after LL
      level = 3194 + ((idx - LL_PIVOT_INDEX) / (COMBINED_TOTAL_BARS - 1 - LL_PIVOT_INDEX)) * 5;
    }
    const wiggle = ((idx * 11) % 7) * 0.12 - 0.36; // small deterministic noise
    const bodyDir = idx % 2 === 0 ? 1 : -1;
    seeds.push({
      level: level + wiggle,
      bodyDir,
      extraHigh: idx === PIVOT_INDEX ? 2.4 : 0,
      extraLow: idx === LL_PIVOT_INDEX ? 2.4 : 0,
    });
  }
  return candlesFromSeeds(seeds, PIVOT_INDEX);
}

function buildRealFlowCandles(data: RealFlowData): PivotCandle[] {
  return data.candles.map((c, idx) => ({
    index: idx,
    offset: idx - data.events.target,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  }));
}

export function buildPivotCandles(mode: PivotMode, lhSlideIdx: 0 | 1 = 0): PivotCandle[] {
  if (mode === "combined") return buildCombinedCandles();
  return buildRealFlowCandles(mode === "lh" ? getLHFlowData(lhSlideIdx) : HL_FLOW);
}

export function getModePivots(mode: PivotModeMeta, candles: PivotCandle[]): PivotMarker[] {
  return mode.pivots.map((def) => {
    const pivotCandle = candles[def.index];
    return {
      ...def,
      price: def.isHigh ? pivotCandle.high : pivotCandle.low,
    };
  });
}

export function getActiveScanIndices(mode: PivotModeMeta): number[] {
  const seen = new Set<number>();
  const indices: number[] = [];
  const push = (i: number) => {
    if (seen.has(i)) return;
    seen.add(i);
    indices.push(i);
  };
  for (const pivot of mode.pivots) {
    for (let i = pivot.leftStart; i <= pivot.leftEnd; i++) push(i);
    for (let i = pivot.rightStart; i <= pivot.rightEnd; i++) push(i);
  }
  return indices;
}

export function isPivotValidated(pivot: PivotMarker, checkedSet: Set<number>): boolean {
  for (let i = pivot.leftStart; i <= pivot.leftEnd; i++) {
    if (!checkedSet.has(i)) return false;
  }
  for (let i = pivot.rightStart; i <= pivot.rightEnd; i++) {
    if (!checkedSet.has(i)) return false;
  }
  return true;
}
