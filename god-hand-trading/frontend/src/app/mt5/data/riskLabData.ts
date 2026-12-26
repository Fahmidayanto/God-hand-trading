import riskChochBuy2026 from "./riskChochBuy2026.json";
import riskChochSell2026 from "./riskChochSell2026.json";
import riskBosBuy2026 from "./riskBosBuy2026.json";
import riskBosSell2026 from "./riskBosSell2026.json";
import type { SlTpOverlay } from "../components/FilterEntryMotionChart";
import type { FilterDataset, FilterPhase } from "./filterLabData";

export type RiskStructure = "CHoCH" | "BoS";
export type RiskDirection = "BUY" | "SELL";
export type RiskZoneKey = "z1_min" | "z2_pure" | "z2_clamped" | "z3_max";

export interface RiskZoneDetail extends SlTpOverlay {
  lotSize: number;
  ratio: number;
  swingLabel: "LL" | "HH";
  swingPrice: number;
  swingDistPts: number;
  bufferPts: number;
  minSlPts: number;
  maxSlPts: number;
  actualSlPts: number;
  actualTpPts: number;
}

export interface RiskZoneDataset extends Omit<FilterDataset, "mode"> {
  mode: string;
  zoneKey: Exclude<RiskZoneKey, "z1_min">;
  zoneLabel: string;
  risk: RiskZoneDetail;
}

export const RISK_ZONE_ORDER: RiskZoneKey[] = ["z1_min", "z2_pure", "z2_clamped", "z3_max"];

export const RISK_ZONE_LABELS: Record<RiskZoneKey, { short: string; title: string; rule: string }> = {
  z1_min: {
    short: "1. < 1000 (MinSL)",
    title: "Zona 1 — Jarak < 1000 x ratio (Dilebarkan ke MinSL)",
    rule: "Entry -> Swing + buffer (2000 x ratio) < 3000 x ratio -> SL dilebarkan ke 3000 x ratio.",
  },
  z2_pure: {
    short: "2. 1000..4000 (Murni)",
    title: "Zona 2 — Jarak 1000..4000 x ratio (Buffer Murni)",
    rule: "SL = Swing -/+ (2000 x ratio). Hasil berada di antara MinSL dan MaxSL.",
  },
  z2_clamped: {
    short: "3. 4000..6000 (Potong)",
    title: "Zona 2 -> MaxSL — Jarak 4000..6000 x ratio (Buffer Melewati Max)",
    rule: "Ditambah buffer 2000 x ratio melebihi 6000 x ratio -> SL dipotong ke 6000 x ratio.",
  },
  z3_max: {
    short: "4. > 6000 (MaxSL)",
    title: "Zona 3 — Jarak > 6000 x ratio (Tanpa Buffer -> MaxSL)",
    rule: "Swing terlalu jauh dari Entry -> buffer dilewati, SL langsung dipotong ke 6000 x ratio.",
  },
};

export const RISK_GROUPS: Record<RiskStructure, Record<RiskDirection, RiskZoneDataset[]>> = {
  CHoCH: {
    BUY: riskChochBuy2026 as RiskZoneDataset[],
    SELL: riskChochSell2026 as RiskZoneDataset[],
  },
  BoS: {
    BUY: riskBosBuy2026 as RiskZoneDataset[],
    SELL: riskBosSell2026 as RiskZoneDataset[],
  },
};

export function getRiskZoneDataset(
  structure: RiskStructure,
  direction: RiskDirection,
  zoneKey: RiskZoneKey,
): RiskZoneDataset | null {
  if (zoneKey === "z1_min") return null;
  return RISK_GROUPS[structure][direction].find((d) => d.zoneKey === zoneKey) ?? null;
}

export function getHoldHours(entryTime: string, exitTime: string): number {
  const start = new Date(entryTime.replace(" ", "T")).getTime();
  const end = new Date(exitTime.replace(" ", "T")).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.round(((end - start) / 3600000) * 10) / 10;
}

export function getRiskPhases(ds: RiskZoneDataset): FilterPhase[] {
  const r = ds.risk;
  const e = ds.events;
  const last = ds.totalBars - 1;
  const clamp = (n: number) => Math.max(0, Math.min(last, n));
  const entryIdx = e.entry;
  const exitIdx = ds.candles.findIndex((c) => c.time === r.exitTime);
  const endFocus = exitIdx >= 0 ? exitIdx : last;
  const holdHours = getHoldHours(ds.entryTime, r.exitTime);
  const is24hExit = r.closeType === "24H_FORCE" || (r.closeType === "EXPERT_CLOSE" && holdHours >= 23.5);

  const proof =
    ds.zoneKey === "z2_pure"
      ? `${r.swingDistPts} + ${r.bufferPts} buffer = ${r.swingDistPts + r.bufferPts} pts (SL aktual ${r.actualSlPts} pts)`
      : ds.zoneKey === "z2_clamped"
        ? `${r.swingDistPts} + ${r.bufferPts} = ${r.swingDistPts + r.bufferPts} > ${r.maxSlPts} -> dipotong ke ${r.actualSlPts} pts`
        : `${r.swingDistPts} > ${r.maxSlPts} -> tanpa buffer, langsung ${r.actualSlPts} pts`;

  return [
    {
      step: 1,
      label: "SL / TP Awal & Scaling Lot",
      flags: {
        ratio: r.ratio.toFixed(4),
        lotSize: r.lotSize.toFixed(2),
        [r.swingLabel]: `${r.swingPrice.toFixed(2)} (${r.swingDistPts} pts)`,
        buffer: `${r.bufferPts} pts`,
        minMaxSL: `${r.minSlPts} / ${r.maxSlPts} pts`,
        initialSL: `${r.initialSL.toFixed(2)} (${r.actualSlPts} pts)`,
        initialTP: `${r.initialTP.toFixed(2)} (${r.actualTpPts} pts)`,
      },
      focusStart: clamp(entryIdx - 12),
      focusEnd: clamp(entryIdx + 12),
      note: `Pembuktian rumus: ${proof}.`,
    },
    {
      step: 2,
      label: "Dynamic Trailing & TP Expansion",
      flags: {
        trailingCount: `${r.trailingCount}x`,
        finalSL: r.finalSL.toFixed(2),
        tpExpandCount: `${r.tpExpandCount}x`,
        finalTP: r.finalTP.toFixed(2),
      },
      focusStart: entryIdx,
      focusEnd: clamp(endFocus),
      note: `Trailing SL one-way ratchet menggeser SL ${r.trailingCount}x ke ${r.finalSL.toFixed(2)}; TP diperluas ${r.tpExpandCount}x ke ${r.finalTP.toFixed(2)}.`,
    },
    {
      step: 3,
      label: "Exit & Net Profit",
      flags: {
        closeType: r.closeType,
        holdHours: `${holdHours} jam (max 24 jam)`,
        exitPrice: r.exitPrice.toFixed(2),
        exitTime: r.exitTime,
        netProfit: `${(ds.netProfit ?? 0) >= 0 ? "+" : ""}${(ds.netProfit ?? 0).toFixed(2)}`,
      },
      focusStart: clamp(endFocus - 14),
      focusEnd: last,
      note: is24hExit
        ? `Ditutup ${r.closeType} setelah ${holdHours} jam (aturan batas maksimal hold 24 jam / 24H_FORCE) di ${r.exitPrice.toFixed(2)} dengan Net_Profit ${(ds.netProfit ?? 0) >= 0 ? "+" : ""}${(ds.netProfit ?? 0).toFixed(2)}.`
        : `Ditutup ${r.closeType} setelah ${holdHours} jam (batas max hold 24 jam belum tercapai) di ${r.exitPrice.toFixed(2)} dengan Net_Profit ${(ds.netProfit ?? 0) >= 0 ? "+" : ""}${(ds.netProfit ?? 0).toFixed(2)}.`,
    },
  ];
}
