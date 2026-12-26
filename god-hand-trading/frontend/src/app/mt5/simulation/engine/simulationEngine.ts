import type { StrategyParams } from "../types.ts";

export const DEFAULT_STRATEGY_PARAMS: StrategyParams = {
  trailing_distance: 30.00,
  tp_trigger: 10.00,
  tp_ekspansi: 20.00,
  max_ekspansi: 0,
  enable_breakeven: false,
  breakeven_trigger: 15.00,
  breakeven_buffer: 1.00,
  lot_override: 0.00,
  initial_sl_dist: 3.00,
  initial_tp_dist: 30.00,
  sl_min_distance: 5.00,
  sl_safety_buffer: 10.00,
  force_24h_close: false,
};

export const getActualLotSize = (t: any): number => {
  const entry = t.entry_price ?? 0;
  const exit = t.exit_price ?? 0;
  const netProfit = t.net_profit ?? 0;
  const priceDiff = Math.abs(exit - entry);

  if (priceDiff > 0.01) {
    const calculatedLot = Math.abs(netProfit) / (priceDiff * 100);
    const roundedLot = Math.round(calculatedLot * 100) / 100;
    if (roundedLot >= 0.01 && roundedLot <= 50.0) {
      return roundedLot;
    }
  }
  return t.lot_size ?? 0.05;
};

export const simulateTrailingSLTP = (
  t: any,
  candles: any[],
  currentCandleTime: number,
  params: StrategyParams = DEFAULT_STRATEGY_PARAMS
): {
  sl: number | null;
  tp: number | null;
  beTriggered: boolean;
  isClosedSimulated: boolean;
  exitPriceSimulated: number | null;
  exitTimeSimulated: number | null;
  expansionCount: number;
} => {
  const typeLower = (t.type ?? "").toLowerCase();
  const entryPrice = t.entry_price ?? 0;

  // Custom initial SL and TP overrides
  const baseSL = params.initial_sl_dist > 0
    ? (typeLower === "buy" ? entryPrice - params.initial_sl_dist : entryPrice + params.initial_sl_dist)
    : (t.sl ?? (typeLower === "buy" ? entryPrice - params.trailing_distance : entryPrice + params.trailing_distance));

  // Opsi A: Jika SL awal terlalu dekat ke entry (kurang dari sl_min_distance), maka SL dipasang di SL_lama - sl_safety_buffer (untuk BUY)
  let initialSL = baseSL;
  if (Math.abs(entryPrice - baseSL) < params.sl_min_distance) {
    initialSL = typeLower === "buy"
      ? baseSL - params.sl_safety_buffer
      : baseSL + params.sl_safety_buffer;
  }

  const initialTP = params.initial_tp_dist > 0
    ? (typeLower === "buy" ? entryPrice + params.initial_tp_dist : entryPrice - params.initial_tp_dist)
    : (t.tp ?? (typeLower === "buy" ? entryPrice + 30.00 : entryPrice - 30.00));

  let currentSL = initialSL;
  let currentTP = initialTP;

  // Compute effective Break-Even buffer
  let effectiveBuffer = params.breakeven_buffer;

  const entryTs = t.entry_time ?? 0;
  if (!candles || candles.length === 0 || entryTs > currentCandleTime) {
    return {
      sl: initialSL,
      tp: initialTP,
      beTriggered: false,
      isClosedSimulated: false,
      exitPriceSimulated: null,
      exitTimeSimulated: null,
      expansionCount: 0,
    };
  }

  let startIdx = 0, lo = 0, hi = candles.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time >= entryTs) {
      startIdx = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  let endIdx = candles.length - 1;
  lo = startIdx;
  hi = candles.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].time <= currentCandleTime) {
      endIdx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  let expansionCount = 0;
  let beTriggered = false;
  let isClosedSimulated = false;
  let exitPriceSimulated: number | null = null;
  let exitTimeSimulated: number | null = null;

  for (let i = startIdx; i <= endIdx; i++) {
    const c = candles[i];
    const price = c.close;

    // Force 24h Close
    if (params.force_24h_close && (c.time - (t.entry_time ?? 0)) >= 86400) {
      isClosedSimulated = true;
      exitPriceSimulated = price;
      exitTimeSimulated = c.time;
      break;
    }

    if (typeLower === "buy") {
      // 1. Check if stopped out by SL first
      if (c.low <= currentSL) {
        isClosedSimulated = true;
        exitPriceSimulated = currentSL;
        exitTimeSimulated = c.time;
        break;
      }

      // 2. Check if hits TP
      if (currentTP !== null && c.high >= currentTP) {
        isClosedSimulated = true;
        exitPriceSimulated = currentTP;
        exitTimeSimulated = c.time;
        break;
      }

      // Check if BE is triggered using candle High price
      if (params.enable_breakeven && c.high - entryPrice >= params.breakeven_trigger) {
        beTriggered = true;
      }

      // Trailing SL
      const targetSL = price - params.trailing_distance;
      const minSL = entryPrice - params.trailing_distance;
      const maxSL = price - 1.50;
      let newSL = Math.max(minSL, Math.min(maxSL, targetSL));

      // Break-even floor: once triggered, SL cannot go below entry + effectiveBuffer
      if (beTriggered) {
        newSL = Math.max(newSL, entryPrice + effectiveBuffer);
      }

      if (Math.abs(newSL - currentSL) >= 0.10) currentSL = newSL;

      // TP expansion (respect max_ekspansi limit)
      const canExpand = params.max_ekspansi === 0 || expansionCount < params.max_ekspansi;
      if (canExpand && currentTP - price <= params.tp_trigger) {
        const expandedTP = price + params.tp_ekspansi;
        if (expandedTP > currentTP) {
          currentTP = expandedTP;
          expansionCount++;
        }
      }
    } else if (typeLower === "sell") {
      // 1. Check if stopped out by SL first
      if (c.high >= currentSL) {
        isClosedSimulated = true;
        exitPriceSimulated = currentSL;
        exitTimeSimulated = c.time;
        break;
      }

      // 2. Check if hits TP
      if (currentTP !== null && c.low <= currentTP) {
        isClosedSimulated = true;
        exitPriceSimulated = currentTP;
        exitTimeSimulated = c.time;
        break;
      }

      // Check if BE is triggered using candle Low price
      if (params.enable_breakeven && entryPrice - c.low >= params.breakeven_trigger) {
        beTriggered = true;
      }

      // Trailing SL
      const targetSL = price + params.trailing_distance;
      const minSL = entryPrice + params.trailing_distance;
      const maxSL = price + 1.50;
      let newSL = Math.min(minSL, Math.max(maxSL, targetSL));

      // Break-even floor: once triggered, SL cannot go above entry - effectiveBuffer
      if (beTriggered) {
        newSL = Math.min(newSL, entryPrice - effectiveBuffer);
      }

      if (Math.abs(newSL - currentSL) >= 0.10) currentSL = newSL;

      // TP expansion (respect max_ekspansi limit)
      const canExpand = params.max_ekspansi === 0 || expansionCount < params.max_ekspansi;
      if (canExpand && price - currentTP <= params.tp_trigger) {
        const expandedTP = price - params.tp_ekspansi;
        if (expandedTP < currentTP) {
          currentTP = expandedTP;
          expansionCount++;
        }
      }
    }
  }

  return {
    sl: currentSL,
    tp: currentTP,
    beTriggered,
    isClosedSimulated,
    exitPriceSimulated,
    exitTimeSimulated,
    expansionCount,
  };
};

// Helper to dynamically resolve CHoCH and BOS cycle count from a chronological event list
export const getEventCycleInfo = (event: any, allEvents: any[]) => {
  const typeUpper = event.type?.toUpperCase() || "";
  if (typeUpper.includes("CHOCH")) {
    return { isChoch: true, isBos: false, cycle: 0 };
  }
  if (typeUpper.includes("BOS")) {
    // Find index of the last CHoCH event before this event
    let lastChochIndex = -1;
    for (let i = allEvents.length - 1; i >= 0; i--) {
      const e = allEvents[i];
      if (e.time < event.time && e.type?.toUpperCase().includes("CHOCH")) {
        lastChochIndex = i;
        break;
      }
    }

    if (lastChochIndex === -1) {
      // If no CHoCH found, count all BOS up to this event
      const bosBefore = allEvents.filter(e => e.time <= event.time && e.type?.toUpperCase().includes("BOS"));
      return { isChoch: false, isBos: true, cycle: bosBefore.length };
    }

    const lastChochTime = allEvents[lastChochIndex].time;
    const bosSince = allEvents.filter(e =>
      e.time > lastChochTime &&
      e.time <= event.time &&
      e.type?.toUpperCase().includes("BOS")
    );
    return { isChoch: false, isBos: true, cycle: bosSince.length };
  }
  return { isChoch: false, isBos: false, cycle: 0 };
};

// Helper to derive the signal type (CHOCH / BOS) from a structure event type
export const getSignalType = (eventType: string | null | undefined): string => {
  const t = (eventType || "").toUpperCase();
  if (t.includes("CHOCH")) return "CHOCH";
  if (t.includes("BOS")) return "BOS";
  return t || "-";
};

// Helper to derive a human-readable reject reason from a simulation frame.
// Returns { label, detail } — label is the short column text, detail is a
// plain-language explanation shown in a hover popup.
export const getRejectReason = (frame: any): { label: string; detail: string } => {
  if (!frame) return { label: "unknown", detail: "Tidak ada data frame." };
  const agents = frame.agents || {};
  const ms = agents.market_structure || {};
  const ml = agents.ml_prediction || {};
  const sent = agents.sentiment || {};
  const rm = agents.risk_management || {};

  const consensusPct = Math.round((frame.consensus_confidence ?? 0) * 100);
  const thresholdPct = 60;

  // Explicit filter flags (sentiment is the main one that hard-filters)
  if (sent.filtered) {
    return {
      label: "Sentiment filter",
      detail: "Sinyal ditolak karena ada berita atau peristiwa penting yang akan rilis. Sistem menghindari masuk pasar saat berita besar karena harga bisa bergerak liar dan tak terduga.",
    };
  }
  if (ml.filtered) {
    return {
      label: "ML filter",
      detail: "Sinyal ditolak karena model ML menilai peluang untung-rugi kurang menarik. Rasio R:R di bawah batas minimal, artinya risiko lebih besar daripada potensi profit, jadi sistem memilih tidak masuk.",
    };
  }
  if (ms.filtered) {
    return {
      label: "Market structure filter",
      detail: "Sinyal ditolak karena struktur pasar tidak mendukung. Pola harga yang terbentuk tidak memenuhi syarat untuk entry yang aman.",
    };
  }

  // Risk management veto (only runs after consensus approves)
  if (rm.approved === false) {
    return {
      label: "Risk management",
      detail: "Sinyal ditolak karena risikonya terlalu besar. Posisi ini akan mempertaruhkan lebih dari batas maksimal yang diizinkan, jadi sistem menjaga modal agar tidak terlalu berisiko.",
    };
  }

  // Market structure is the primary signal source — if it's HOLD, no setup
  if (ms.signal === "HOLD") {
    return {
      label: "Market structure HOLD",
      detail: "Sinyal ditolak karena struktur pasar belum membentuk pola yang jelas. Tidak ada setup yang valid untuk masuk, jadi sistem menahan diri.",
    };
  }

  // ML filter rejected the structure signal
  if (ml.signal === "HOLD") {
    return {
      label: "ML filter",
      detail: "Sinyal ditolak karena model ML tidak mendukung. Peluang profit yang diprediksi terlalu kecil atau tidak meyakinkan, jadi sistem memilih tidak masuk.",
    };
  }

  // Sentiment turned the signal to HOLD
  if (sent.signal === "HOLD") {
    return {
      label: "Sentiment filter",
      detail: "Sinyal ditolak karena sentimen pasar tidak mendukung. Berita atau kondisi ekonomi saat ini tidak sejalan dengan arah sinyal, jadi sistem menahan diri.",
    };
  }

  // Consensus level tells us how strong the agreement was
  if (frame.consensus_level === "no_consensus") {
    return {
      label: "No consensus",
      detail: `Sinyal ditolak karena para agen tidak sepakat. Kekuatan konsensus hanya ${consensusPct}%, padahal minimal dibutuhkan ${thresholdPct}%. Semua agen memilih HOLD (tidak ada sinyal jelas), jadi sistem menahan diri.`,
    };
  }
  if (frame.consensus_level === "weak" || frame.consensus_level === "moderate") {
    return {
      label: "Consensus too weak",
      detail: `Sinyal ditolak karena konsensus para agen terlalu lemah. Kekuatan konsensus hanya ${consensusPct}%, padahal minimal dibutuhkan ${thresholdPct}%. Sistem butuh kesepakatan yang lebih kuat sebelum masuk.`,
    };
  }

  if (frame.final_signal === "HOLD") {
    return {
      label: "No tradeable signal",
      detail: "Sinyal ditolak karena tidak ada sinyal yang layak diperdagangkan. Hasil akhir dari semua agen adalah HOLD (tidak ada arah yang jelas).",
    };
  }
  return {
    label: "Consensus too weak",
    detail: `Sinyal ditolak karena konsensus para agen terlalu lemah. Kekuatan konsensus hanya ${consensusPct}%, padahal minimal dibutuhkan ${thresholdPct}%.`,
  };
};
