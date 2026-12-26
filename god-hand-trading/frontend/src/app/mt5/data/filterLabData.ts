import filterPassBuy2026 from "./filterPassBuy2026.json";
import filterRejectH12026 from "./filterRejectH12026.json";
import filterRejectH42026 from "./filterRejectH42026.json";
import filterRejectBos2026 from "./filterRejectBos2026.json";

export type FilterMode = "pass_buy" | "reject_h1" | "reject_h4" | "reject_bos";

export interface FilterCandle {
  index: number;
  offset: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface FilterEvents {
  preChoch: number;
  choch: number;
  postChoch: number;
  pullback: number;
  bos: number;
  expansion: number;
  pullback2: number;
  bos2: number;
  expansion2: number;
  entry: number;
}

export interface FilterPriorEvent {
  label: string;
  price: number;
  index: number;
}

export interface FilterDataset {
  mode: FilterMode;
  date: string;
  tradesDate: string;
  direction: "BUY" | "SELL";
  entryStructure: string;
  entryTime: string;
  entryPrice: number;
  status: "EXECUTED" | "REJECTED";
  rejectReason: string;
  netProfit: number | null;
  totalBars: number;
  events: FilterEvents;
  priorEvents: FilterPriorEvent[];
  candles: { time: string; open: number; high: number; low: number; close: number }[];
  emaM15: number[];
  emaH1: number[];
  emaH4: number[];
  gapThreshold: number[];
}

export interface FilterPhase {
  step: 1 | 2 | 3;
  label: string;
  flags: Record<string, boolean | string>;
  focusStart: number;
  focusEnd: number;
  note: string;
}

export interface FilterMeta {
  label: string;
  dateLabel: string;
  lineRef: string;
  summary: string;
  resultBadge: "BULLISH" | "BEARISH" | "REJECTED";
  accent: "blue" | "emerald" | "ruby";
}

export const FILTER_MODE_ORDER: FilterMode[] = ["pass_buy", "reject_h1", "reject_h4", "reject_bos"];

export const FILTER_DATASETS: Record<FilterMode, FilterDataset> = {
  pass_buy: filterPassBuy2026 as FilterDataset,
  reject_h1: filterRejectH12026 as FilterDataset,
  reject_h4: filterRejectH42026 as FilterDataset,
  reject_bos: filterRejectBos2026 as FilterDataset,
};

export interface FilterGateResult {
  gate0: "PASS" | "REJECT" | "SKIPPED";
  gate1: "PASS" | "REJECT" | "SKIPPED";
  gate2: "PASS" | "REJECT" | "SKIPPED";
  gate3: "PASS" | "REJECT" | "SKIPPED";
  summary: string;
}

/**
 * Hasil 4 gate pertama pipeline Filter Entry ON per slide (angka real export EA).
 * Sesuai short-circuit if/else if di Dev_Bot_v14_Vibranium.cs:
 * semua gate setelah titik gagal berstatus SKIPPED (angka arsip tetap dicatat di summary).
 */
export const FILTER_GATE_RESULTS: Record<FilterMode, FilterGateResult> = {
  pass_buy: {
    gate0: "PASS",
    gate1: "PASS",
    gate2: "PASS",
    gate3: "PASS",
    summary:
      "Gate 0: bosCycleBuy 1/2 (<= MaxBoSCycle_M15 = 2) PASS · Gate 1: 4695.25 > 4576.55 (+118.70) PASS · Gate 2: 4669.75 > 4450.95 + 11.13 (+207.67) PASS · Gate 3: slope +0.5311 PASS -> EXECUTED, Net_Profit +852.72 (EXPERT_CLOSE).",
  },
  reject_h1: {
    gate0: "PASS",
    gate1: "REJECT",
    gate2: "SKIPPED",
    gate3: "SKIPPED",
    summary:
      "Gate 0: bosCycle 0/2 PASS · Gate 1: 3594.26 < 3672.80 (-78.54) REJECT · Gate 2: SKIPPED (short-circuit; arsip -320.08) · Gate 3: SKIPPED (short-circuit; slope arsip +0.48).",
  },
  reject_h4: {
    gate0: "PASS",
    gate1: "PASS",
    gate2: "REJECT",
    gate3: "SKIPPED",
    summary:
      "Gate 0: bosCycle 0/2 PASS · Gate 1: PASS di EA live (EMA200 H1 dari history penuh MT5; arsip 3639.57 vs 3652.17 = -12.60 tipis) · Gate 2: 3623.42 < 3855.28 + 9.64 (-241.50) REJECT · Gate 3: SKIPPED (short-circuit; slope arsip +0.3729 naik).",
  },
  reject_bos: {
    gate0: "REJECT",
    gate1: "SKIPPED",
    gate2: "SKIPPED",
    gate3: "SKIPPED",
    summary:
      "Gate 0: bosCycleSell > MaxBoSCycle_M15 (2) -> REJECT · Gate 1/2/3: SKIPPED (short-circuit EA). Pembanding arsip: H1 3530.48 < 3821.85, H4 3530.48 < 4000.75 - 10.00, slope -1.1163 (turun).",
  },
};

export const FILTER_META: Record<FilterMode, FilterMeta> = {
  pass_buy: {
    label: "PASS BoS_1 BUY — 20 Jan 2026",
    dateLabel: "19–20 Jan 2026",
    lineRef: "Dev_Bot_v14_Vibranium.cs baris 5485-5627 + 7415-8142",
    summary:
      "Data real XAUUSD 20 Jan 2026 — sinyal BoS_1 BUY 4695.28 (07:00) lolos seluruh gate: Gate 0 bosCycle 1/2 (di bawah MaxBoSCycle_M15 = 2), Gate 1 close H1 4695.25 > EMA200 H1 4576.55 (+118.70), Gate 2 close H4 4669.75 > EMA200 H4 4450.95 + gap 11.13 (+207.67), Gate 3 slope EMA200 M15 +0.5311. Order dieksekusi dan ditutup EXPERT_CLOSE dengan Net_Profit +852.72.",
    resultBadge: "BULLISH",
    accent: "emerald",
  },
  reject_h1: {
    label: "REJECT H1 EMA200 — 27 Nov 2026",
    dateLabel: "25–27 Nov 2026",
    lineRef: "Dev_Bot_v14_Vibranium.cs baris 5485-5627 + 7415-8142",
    summary:
      "Data real XAUUSD 27 Nov 2026 — sinyal CHoCH BUY 3614.84 (04:15) ditolak Gate 1: close H1 3594.26 masih −78.54 di bawah EMA200 H1 3672.80. Gate 2 dan Gate 3 tidak dievaluasi (short-circuit setelah titik gagal); hitungan arsip Gate 2 −320.08 hanya pembanding.",
    resultBadge: "REJECTED",
    accent: "blue",
  },
  reject_h4: {
    label: "REJECT H4 EMA+Gap — 2 Des 2026",
    dateLabel: "1–2 Des 2026",
    lineRef: "Dev_Bot_v14_Vibranium.cs baris 5485-5627 + 7415-8142",
    summary:
      "Data real XAUUSD 2 Des 2026 — sinyal CHoCH BUY 3679.28 (15:45) ditolak Gate 2: close H4 3623.42 masih −241.50 di bawah EMA200 H4 3855.28 + gap 9.64. Catatan jujur data: close H1 data arsip 3639.57 hanya −12.60 di bawah EMA200 H1 3652.17, namun EA live meloloskan Gate 1 karena EMA200 H1 dihitung dari history penuh MT5. Gate 3 slope +0.3729 tetap PASS — reject murni disebabkan H4.",
    resultBadge: "REJECTED",
    accent: "blue",
  },
  reject_bos: {
    label: "REJECT Max BoS Cycle — 20 Nov 2026",
    dateLabel: "19–23 Nov 2026",
    lineRef: "Dev_Bot_v14_Vibranium.cs baris 5485-5627 + 7415-8142",
    summary:
      "Data real XAUUSD 20 Nov 2026 — sinyal BoS SELL 3506.41 (20:45) lolos semua gate EMA (Gate 1 3530.48 < EMA200 H1 3821.85; Gate 2 3530.48 < EMA200 H4 4000.75 − gap 10.00; Gate 3 slope −1.1163 turun) tetapi ditolak Gate 0 karena bosCycleSell sudah 2/2 (MaxBoSCycle_M15 = 2). Contoh siklus BoS habis meski arah tren benar.",
    resultBadge: "REJECTED",
    accent: "ruby",
  },
};

// Angka siklus BoS M15 saat evaluasi entry (CHoCH = siklus baru, 0 konfirmasi BoS).
const CYCLE_FLAGS: Record<FilterMode, string> = {
  pass_buy: "1 / 2",
  reject_h1: "0 / 2",
  reject_h4: "0 / 2",
  reject_bos: "> 2 (MaxBoSCycle_M15 = 2)",
};

// String gate dari angka real export EA (close H1/H4 tidak tersimpan di JSON window M15).
const GATE1_FLAGS: Record<FilterMode, string> = {
  pass_buy: "4695.25 > 4576.55 (+118.70) PASS",
  reject_h1: "3594.26 < 3672.80 (−78.54) REJECT",
  reject_h4: "PASS di EA live (arsip −12.60)",
  reject_bos: "3530.48 < 3821.85 PASS",
};

const GATE2_FLAGS: Record<FilterMode, string> = {
  pass_buy: "4669.75 > 4450.95 + 11.13 (+207.67) PASS",
  reject_h1: "SKIPPED (hitungan arsip −320.08)",
  reject_h4: "3623.42 < 3855.28 + 9.64 (−241.50) REJECT",
  reject_bos: "3530.48 < 4000.75 − 10.00 PASS",
};

// Slope EMA200 M15 versi EA (array JSON dibulatkan 2 desimal → +0.54 / +0.48 / +0.37 / −1.11).
const SLOPE_FLAGS: Record<FilterMode, string> = {
  pass_buy: "+0.5311",
  reject_h1: "+0.48 (arsip, gate SKIPPED)",
  reject_h4: "+0.3729",
  reject_bos: "−1.1163",
};

const PHASE_NOTES: Record<FilterMode, [string, string, string]> = {
  pass_buy: [
    "Struktur M15 15–20 Jan 2026: LL 4536.85 (sebelum CHoCH) -> CHoCH Bullish 4624.82 (19 Jan 01:00) -> LL 4653.23 (19 Jan 04:00) -> BoS Bullish #1 menembus 4690.69 (20 Jan 06:45). Close bar entry 4699.59 > EMA200 M15 4646.75 dan bosCycleBuy 1 / 2 — Gate 0 lolos.",
    "Gate 1 lolos: close H1 4695.25 (+118.70) > EMA200 H1 4576.55. Gate 2 lolos: close H4 4669.75 (+207.67) > EMA200 H4 4450.95 + gap 11.13.",
    "Gate 3 lolos: slope EMA200 M15 +0.5311 (naik) searah BUY. Semua gate hijau -> order BUY 4695.28 dieksekusi 20 Jan 07:00 dan ditutup EXPERT_CLOSE dengan Net_Profit +852.72.",
  ],
  reject_h1: [
    "CHoCH Bullish 27 Nov 04:00 menembus HH 3607.20 (26 Nov 04:30) dengan LL terendah 3557.75 (27 Nov 03:00); entry BUY dievaluasi bar 100 (04:15). Close 3616.16 > EMA200 M15 3568.92 dan bosCycle 0 / 2 — Gate 0 lolos.",
    "Gate 1 gagal: close H1 3594.26 (-78.54) < EMA200 H1 3672.80. Gate 2 SKIPPED (short-circuit; hitungan arsip -320.08 hanya pembanding).",
    "Gate 3 SKIPPED karena Gate 1 sudah gagal (slope arsip +0.48 naik). Keputusan akhir REJECT 'CHoCH H1 EMA200 Filter' — tidak ada order dikirim.",
  ],
  reject_h4: [
    "CHoCH Bullish 2 Des 15:30 menembus HH 3677.37 (1 Des 14:30) dengan LL terendah 3570.75 (2 Des 05:15); entry BUY dievaluasi 15:45. Close 3660.08 > EMA200 M15 3622.97 dan bosCycle 0 / 2 — Gate 0 lolos.",
    "Gate 1 lolos di EA live (EMA200 H1 dari history penuh MT5; arsip 3639.57 vs 3652.17 = -12.60 tipis). Gate 2 gagal: close H4 3623.42 (-241.50) < EMA200 H4 3855.28 + gap 9.64.",
    "Gate 3 SKIPPED karena Gate 2 sudah gagal (slope arsip +0.3729 naik). Keputusan akhir REJECT 'CHoCH H4 EMA Filter' — arus H4 masih bearish.",
  ],
  reject_bos: [
    "BoS Bearish #1 3514.45 (20 Nov 20:30) ditarik dari LL 3514.45 (20 Nov 07:15) dengan HH tertinggi 3595.15 (20 Nov 12:30); entry SELL dievaluasi 20:45. Close 3535.28 < EMA200 M15 3646.36, tetapi bosCycleSell > MaxBoSCycle_M15 (2) — Gate 0 menolak.",
    "Gate 1 & Gate 2 SKIPPED (short-circuit EA). Pembanding arsip: H1 3530.48 < EMA200 H1 3821.85 dan H4 3530.48 < EMA200 H4 4000.75 - gap 10.00.",
    "Gate 3 SKIPPED (short-circuit EA; slope arsip -1.1163 turun). Keputusan akhir REJECT 'Max BOS Cycle Limit (2)' — siklus BoS M15 sudah habis.",
  ],
};

export function getFilterCandles(dataset: FilterDataset): FilterCandle[] {
  return dataset.candles.map((c, idx) => ({
    index: idx,
    offset: idx - dataset.events.entry,
    time: c.time,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  }));
}

export function getFilterPhases(mode: FilterMode, dataset: FilterDataset): FilterPhase[] {
  const e = dataset.events;
  const last = dataset.totalBars - 1;
  const clamp = (n: number) => Math.max(0, Math.min(last, n));
  const entryIdx = e.entry;
  const entryCandle = dataset.candles[entryIdx];
  const buy = dataset.direction === "BUY";
  const closeM15 = entryCandle.close;
  const emaM15Entry = dataset.emaM15[entryIdx];
  const emaM15Prev = dataset.emaM15[Math.max(0, entryIdx - 1)];
  const positionOK = buy ? closeM15 > emaM15Entry : closeM15 < emaM15Entry;
  const slopeOK = buy ? emaM15Entry > emaM15Prev : emaM15Entry < emaM15Prev;
  // Slide BoS: CHoCH terjadi sebelum window (events.choch = 0) → anchor struktur = BoS/entry.
  const structAnchor = e.choch > 0 ? e.choch : Math.max(e.bos, entryIdx);
  const phase1EndAnchor = e.choch > 0 ? e.choch : entryIdx;

  return [
    {
      step: 1,
      label: "Struktur & Gate 0 (M15 EMA200 + BoS Cycle)",
      flags: {
        close_M15: closeM15.toFixed(2),
        ema200_M15: emaM15Entry.toFixed(2),
        close_vs_ema200_M15: `${closeM15.toFixed(2)} ${buy ? ">" : "<"} ${emaM15Entry.toFixed(2)} (${positionOK ? "OK" : "FAIL"})`,
        bosCycle_M15: CYCLE_FLAGS[mode],
      },
      focusStart: clamp(e.preChoch - 4),
      focusEnd: clamp(phase1EndAnchor + 8),
      note: PHASE_NOTES[mode][0],
    },
    {
      step: 2,
      label: "Gate 1 & Gate 2 (H1 EMA200 + H4 EMA Gap)",
      flags: {
        ema200_H1: dataset.emaH1[entryIdx].toFixed(2),
        ema200_H4: dataset.emaH4[entryIdx].toFixed(2),
        gapThreshold_H4: dataset.gapThreshold[entryIdx].toFixed(2),
        gate1_H1_EMA200: GATE1_FLAGS[mode],
        gate2_H4_EMA_gap: GATE2_FLAGS[mode],
      },
      focusStart: clamp(structAnchor - 6),
      focusEnd: clamp(entryIdx + 10),
      note: PHASE_NOTES[mode][1],
    },
    {
      step: 3,
      label: "Gate 3 (EMA Slope) & Keputusan Akhir",
      flags: {
        emaM15_bar1: emaM15Entry.toFixed(2),
        emaM15_bar2: emaM15Prev.toFixed(2),
        slope_EMA200_M15: SLOPE_FLAGS[mode],
        slopeOK,
        status: dataset.status,
        rejectReason: dataset.rejectReason || "—",
        netProfit: dataset.netProfit === null ? "—" : `+${dataset.netProfit.toFixed(2)}`,
      },
      focusStart: clamp(entryIdx - 14),
      focusEnd: last,
      note: PHASE_NOTES[mode][2],
    },
  ];
}
