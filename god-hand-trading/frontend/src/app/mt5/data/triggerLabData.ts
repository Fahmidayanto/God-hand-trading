import triggerChochBuy2026 from "./triggerChochBuy2026.json";
import triggerChochSell2026 from "./triggerChochSell2026.json";
import triggerBosBuy2026 from "./triggerBosBuy2026.json";
import triggerBosSell2026 from "./triggerBosSell2026.json";
import type { FilterDataset, FilterPhase } from "./filterLabData";

export type TriggerMode = "choch_buy" | "choch_sell" | "bos_buy" | "bos_sell";

export interface TriggerMeta {
  label: string;
  dateLabel: string;
  lineRef: string;
  summary: string;
  resultBadge: "BULLISH" | "BEARISH";
  closeType: string;
}

export const TRIGGER_MODE_ORDER: TriggerMode[] = ["choch_buy", "choch_sell", "bos_buy", "bos_sell"];

export const TRIGGER_DATASETS: Record<TriggerMode, Omit<FilterDataset, "mode"> & { mode: TriggerMode }> = {
  choch_buy: triggerChochBuy2026 as Omit<FilterDataset, "mode"> & { mode: TriggerMode },
  choch_sell: triggerChochSell2026 as Omit<FilterDataset, "mode"> & { mode: TriggerMode },
  bos_buy: triggerBosBuy2026 as Omit<FilterDataset, "mode"> & { mode: TriggerMode },
  bos_sell: triggerBosSell2026 as Omit<FilterDataset, "mode"> & { mode: TriggerMode },
};

export const TRIGGER_META: Record<TriggerMode, TriggerMeta> = {
  choch_buy: {
    label: "CHoCH BUY — 27 Feb 2026",
    dateLabel: "25 Feb – 2 Mar 2026",
    lineRef: "DetectAndDraw_M15 baris 7412-7527",
    summary:
      "Data real XAUUSD 27 Feb 2026 — setelah LL terendah 5130.65, close bar menembus CHoCH Bullish 5200.37 dan lolos seluruh filter ON. Order CHoCH BUY 5212.99 dieksekusi (15:15) dan ditutup HIT_TP2 dengan Net_Profit +600.02.",
    resultBadge: "BULLISH",
    closeType: "HIT_TP2",
  },
  choch_sell: {
    label: "CHoCH SELL — 9 Jun 2026",
    dateLabel: "5 – 11 Jun 2026",
    lineRef: "DetectAndDraw_M15 baris 7638-7752",
    summary:
      "Data real XAUUSD 9 Jun 2026 — setelah HH tertinggi 4363.50, close bar menembus CHoCH Bearish 4312.79 dan lolos seluruh filter ON. Order CHoCH SELL 4284.99 dieksekusi (17:45) dan ditutup EXPERT_CLOSE dengan Net_Profit +675.42.",
    resultBadge: "BEARISH",
    closeType: "EXPERT_CLOSE",
  },
  bos_buy: {
    label: "BoS_1 BUY — 20 Jan 2026",
    dateLabel: "16 – 21 Jan 2026",
    lineRef: "DetectAndDraw_M15 baris 7907-8052",
    summary:
      "Data real XAUUSD 20 Jan 2026 — rantai penuh LL 4536.85 -> CHoCH Bullish 4624.82 -> LL 4653.23 -> BoS Bullish #1 4690.69 lolos seluruh filter ON. Order BoS_1 BUY 4695.28 dieksekusi (07:00) dan ditutup EXPERT_CLOSE dengan Net_Profit +852.72.",
    resultBadge: "BULLISH",
    closeType: "EXPERT_CLOSE",
  },
  bos_sell: {
    label: "BoS_1 SELL — 29 Okt 2026",
    dateLabel: "27 Okt – 31 Okt 2026",
    lineRef: "DetectAndDraw_M15 baris 8140-8285",
    summary:
      "Data real XAUUSD 29 Okt 2026 — rantai penuh HH 4082.54 -> CHoCH Bearish 4024.94 -> HH 4082.54 -> BoS Bearish #1 4015.59 lolos seluruh filter ON. Order BoS_1 SELL 4013.88 dieksekusi (18:30) dan ditutup EXPERT_CLOSE dengan Net_Profit +681.92.",
    resultBadge: "BEARISH",
    closeType: "EXPERT_CLOSE",
  },
};

export function getTriggerPhases(
  dataset: Omit<FilterDataset, "mode"> & { mode: TriggerMode },
  meta: TriggerMeta,
): FilterPhase[] {
  const e = dataset.events;
  const last = dataset.totalBars - 1;
  const clamp = (n: number) => Math.max(0, Math.min(last, n));
  const entryIdx = e.entry;
  const buy = dataset.direction === "BUY";
  const closeM15 = dataset.candles[entryIdx].close;
  const emaM15Entry = dataset.emaM15[entryIdx];
  const emaM15Prev = dataset.emaM15[Math.max(0, entryIdx - 1)];
  const slope = emaM15Entry - emaM15Prev;
  const isChoch = dataset.entryStructure === "CHoCH";
  const breakAnchor = isChoch ? e.choch : e.bos;

  return [
    {
      step: 1,
      label: isChoch ? "Struktur Pivot & Breakout CHoCH" : "Rantai CHoCH -> LL/HH -> BoS",
      flags: {
        entryStructure: dataset.entryStructure,
        direction: dataset.direction,
        close_M15: closeM15.toFixed(2),
        ema200_M15: emaM15Entry.toFixed(2),
      },
      focusStart: clamp(e.preChoch - 8),
      focusEnd: clamp(breakAnchor + 6),
      note: isChoch
        ? `Breakout ${dataset.entryStructure} ${dataset.direction} terkonfirmasi dari swing ${buy ? "HH" : "LL"} sebelumnya.`
        : `CHoCH memulai tren ${buy ? "naik" : "turun"}, diikuti breakout BoS #1 pada siklus 1 / 2.`,
    },
    {
      step: 2,
      label: "Konfirmasi EMA200 H1 & H4 + Gap",
      flags: {
        ema200_H1: dataset.emaH1[entryIdx].toFixed(2),
        ema200_H4: dataset.emaH4[entryIdx].toFixed(2),
        gapThreshold_H4: dataset.gapThreshold[entryIdx].toFixed(2),
        slope_EMA200_M15: `${slope >= 0 ? "+" : ""}${slope.toFixed(2)}`,
      },
      focusStart: clamp(breakAnchor - 8),
      focusEnd: clamp(entryIdx + 12),
      note: `Seluruh gate aktif (M15 EMA200, H1 EMA200, H4 EMA + gapThreshold, EMA Slope) lolos untuk ${dataset.direction}.`,
    },
    {
      step: 3,
      label: "Eksekusi Order & Hasil",
      flags: {
        status: dataset.status,
        entryPrice: dataset.entryPrice.toFixed(2),
        closeType: meta.closeType,
        netProfit: dataset.netProfit === null ? "—" : `+${dataset.netProfit.toFixed(2)}`,
      },
      focusStart: clamp(entryIdx - 10),
      focusEnd: last,
      note: `Order ${dataset.entryStructure} ${dataset.direction} dieksekusi di ${dataset.entryPrice.toFixed(2)} (${dataset.entryTime}) dan ditutup ${meta.closeType} dengan Net_Profit +${(dataset.netProfit ?? 0).toFixed(2)}.`,
    },
  ];
}
