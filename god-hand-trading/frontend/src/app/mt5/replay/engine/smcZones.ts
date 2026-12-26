// SMC zones & liquidity levels (moved verbatim from replay.tsx).
import type { ReplayCandle, StructureEvent } from "../../replay-engine";
import type { SupplyDemandZoneItem } from "@/components/valuecell/charts/supply-demand-primitive";
import type { LiquidityPoolItem } from "@/components/valuecell/charts/liquidity-pools-primitive";
import type {
  LiquidityLevelItem,
  LiquidityLevelStatus,
} from "@/components/valuecell/charts/liquidity-levels-primitive";

/**
 * Calculate active and historical Supply & Demand zones from price structure.
 * - Supply Zone: Originates from Swing High (HH/LH) peak or Bearish Displacement base.
 * - Demand Zone: Originates from Swing Low (LL/HL) valley or Bullish Displacement base.
 * Extends forward until mitigated by subsequent price action.
 */
export function calculateSupplyDemandZones(
  candles: ReplayCandle[],
  structures: StructureEvent[],
  currentCandleTime: number,
  lookbackCount: number = 80,
): SupplyDemandZoneItem[] {
  if (!candles || candles.length === 0 || !structures || structures.length === 0) return [];

  const rawZones: SupplyDemandZoneItem[] = [];
  const maxTime = currentCandleTime;

  // Filter structure events up to current time
  const relevantEvents = structures
    .filter((s) => s.time <= maxTime)
    .slice(-lookbackCount);

  for (const s of relevantEvents) {
    const typeUpper = (s.type || "").toUpperCase();
    const dirUpper = (s.direction || "").toUpperCase();

    const isHhLh = typeUpper.includes("HH") || typeUpper.includes("LH");
    const isHlLl = typeUpper.includes("HL") || typeUpper.includes("LL");
    const isChochBos = typeUpper.includes("CHOCH") || typeUpper.includes("BOS");

    if (!isHhLh && !isHlLl && !isChochBos) continue;

    const isSupply = isHhLh || (isChochBos && dirUpper.includes("BEAR"));
    const isDemand = isHlLl || (isChochBos && dirUpper.includes("BULL"));
    if (!isSupply && !isDemand) continue;

    // Find closest origin candle by timestamp using binary search
    let lo = 0, hi = candles.length - 1, candleIdx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (candles[mid].time <= s.time) {
        candleIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (candleIdx < 0 && candles.length > 0) candleIdx = 0;
    const originCandle = candleIdx >= 0 ? candles[candleIdx] : null;

    if (!originCandle) continue;

    const startTime = s.time;
    let topPrice = 0;
    let bottomPrice = 0;
    const type: "SUPPLY" | "DEMAND" = isSupply ? "SUPPLY" : "DEMAND";

    if (isSupply) {
      // Supply Zone: Originates from swing high peak down to candle body
      topPrice = Math.max(originCandle.high, s.price);
      const bodyMax = Math.max(originCandle.open, originCandle.close);
      const zoneThickness = Math.max(1.8, (originCandle.high - originCandle.low) * 0.45);
      bottomPrice = Math.max(originCandle.low, Math.min(bodyMax, topPrice - zoneThickness));
      if (topPrice - bottomPrice < 1.2) bottomPrice = topPrice - 1.8;
    } else {
      // Demand Zone: Originates from swing low valley up to candle body
      bottomPrice = Math.min(originCandle.low, s.price);
      const bodyMin = Math.min(originCandle.open, originCandle.close);
      const zoneThickness = Math.max(1.8, (originCandle.high - originCandle.low) * 0.45);
      topPrice = Math.min(originCandle.high, Math.max(bodyMin, bottomPrice + zoneThickness));
      if (topPrice - bottomPrice < 1.2) topPrice = bottomPrice + 1.8;
    }

    // Check mitigation by subsequent candles up to current playhead
    let isMitigated = false;
    let endTime = maxTime;

    const startScanIdx = candleIdx + 1;
    for (let i = startScanIdx; i < candles.length; i++) {
      const c = candles[i];
      if (c.time > maxTime) break;

      if (isSupply) {
        if (c.high > topPrice) {
          isMitigated = true;
          endTime = c.time;
          break;
        }
      } else {
        if (c.low < bottomPrice) {
          isMitigated = true;
          endTime = c.time;
          break;
        }
      }
    }

    rawZones.push({
      id: `${type}-${startTime}-${topPrice.toFixed(1)}`,
      type,
      topPrice,
      bottomPrice,
      startTime,
      endTime,
      isMitigated,
      label: `${type} [${bottomPrice.toFixed(1)} - ${topPrice.toFixed(1)}]`,
    });
  }

  // De-duplicate overlapping zones at nearly identical price levels (within 0.6 points)
  const uniqueZones: SupplyDemandZoneItem[] = [];
  const sorted = [...rawZones].sort((a, b) => b.startTime - a.startTime); // newest first

  for (const zone of sorted) {
    const isDuplicate = uniqueZones.some(
      (existing) =>
        existing.type === zone.type &&
        Math.abs(existing.topPrice - zone.topPrice) <= 0.6 &&
        Math.abs(existing.bottomPrice - zone.bottomPrice) <= 0.6
    );
    if (!isDuplicate) {
      uniqueZones.push(zone);
    }
  }

  return uniqueZones.reverse();
}

/**
 * Calculate active and swept Buy-Side Liquidity (BSL) and Sell-Side Liquidity (SSL) pools.
 * - BSL: Located at previous Swing Highs (HH/LH) & Equal Highs (EQH) where Buy Stops & Short SLs reside.
 * - SSL: Located at previous Swing Lows (LL/HL) & Equal Lows (EQL) where Sell Stops & Long SLs reside.
 */
export function calculateLiquidityPools(
  candles: ReplayCandle[],
  structures: StructureEvent[],
  currentCandleTime: number,
  lookbackCount: number = 80,
): LiquidityPoolItem[] {
  if (!candles || candles.length === 0 || !structures || structures.length === 0) return [];

  const rawPools: LiquidityPoolItem[] = [];
  const maxTime = currentCandleTime;

  const relevantEvents = structures
    .filter((s) => s.time <= maxTime)
    .slice(-lookbackCount);

  for (let idx = 0; idx < relevantEvents.length; idx++) {
    const s = relevantEvents[idx];
    const typeUpper = (s.type || "").toUpperCase();

    const isHigh = typeUpper.includes("HH") || typeUpper.includes("LH");
    const isLow = typeUpper.includes("LL") || typeUpper.includes("HL");
    if (!isHigh && !isLow) continue;

    const poolType: "BSL" | "SSL" = isHigh ? "BSL" : "SSL";
    const price = s.price;
    const startTime = s.time;

    // Check if there is an Equal High / Equal Low within 0.30 points
    const hasEqualLevel = relevantEvents.some(
      (other, oIdx) =>
        oIdx !== idx &&
        ((isHigh && (other.type?.toUpperCase().includes("HH") || other.type?.toUpperCase().includes("LH"))) ||
         (isLow && (other.type?.toUpperCase().includes("LL") || other.type?.toUpperCase().includes("HL")))) &&
        Math.abs(other.price - price) <= 0.30 &&
        Math.abs(other.time - startTime) > 1800
    );

    // Find candle index where this structure formed using binary search
    let lo = 0, hi = candles.length - 1, candleIdx = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (candles[mid].time <= startTime) {
        candleIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    const startScanIdx = candleIdx >= 0 ? candleIdx + 1 : 0;

    // Check if price has swept this liquidity level
    let isSwept = false;
    let endTime = maxTime;

    for (let i = startScanIdx; i < candles.length; i++) {
      const c = candles[i];
      if (c.time > maxTime) break;

      if (isHigh) {
        if (c.high >= price + 0.15) {
          isSwept = true;
          endTime = c.time;
          break;
        }
      } else {
        if (c.low <= price - 0.15) {
          isSwept = true;
          endTime = c.time;
          break;
        }
      }
    }

    const labelPrefix = hasEqualLevel ? (isHigh ? "EQH" : "EQL") : (isHigh ? "BSL" : "SSL");
    rawPools.push({
      id: `${poolType}-${startTime}-${price.toFixed(2)}`,
      type: poolType,
      price,
      startTime,
      endTime,
      isSwept,
      label: `${labelPrefix} [${price.toFixed(2)}]`,
    });
  }

  // De-duplicate pools within 0.35 points, keeping the most recent
  const uniquePools: LiquidityPoolItem[] = [];
  const sorted = [...rawPools].sort((a, b) => b.startTime - a.startTime);

  for (const pool of sorted) {
    const isDup = uniquePools.some(
      (existing) =>
        existing.type === pool.type &&
        Math.abs(existing.price - pool.price) <= 0.35
    );
    if (!isDup) {
      uniquePools.push(pool);
    }
  }

  return uniquePools.reverse();
}

/**
 * Calculate Previous Day High (PDH) and Previous Day Low (PDL) liquidity levels
 * for all historical days up to the current playhead candle (Option 2: All Historical Days).
 * Each trading day forms a horizontal segment from 00:00 to 23:59 (or playhead time for the active day).
 * - UNTOUCHED (FRESH): Harga intraday pada hari itu belum menyentuh level tersebut
 * - SWEPT ⚡: Wick intraday pada hari itu telah menembus level, namun tidak ada candle yang ditutup (close) di luar level
 * - BROKEN: Ada candle intraday pada hari itu yang ditutup (close) menembus level
 */
export function calculateDailyLiquidityLevels(
  currentCandle: ReplayCandle,
  allCandles: ReplayCandle[],
  d1Candles?: ReplayCandle[]
): LiquidityLevelItem[] {
  if (!currentCandle || !d1Candles || d1Candles.length < 2) return [];

  // 1. Cari index candle D1 hari aktif saat ini (time <= currentCandle.time)
  let todayD1Idx = -1;
  for (let i = d1Candles.length - 1; i >= 0; i--) {
    if (d1Candles[i].time <= currentCandle.time) {
      todayD1Idx = i;
      break;
    }
  }

  if (todayD1Idx < 1) return [];

  const results: LiquidityLevelItem[] = [];
  const totalCandles = allCandles ? allCandles.length : 0;
  let candlePtr = 0;

  // 2. Loop setiap hari dari index 1 hingga todayD1Idx
  for (let dayIdx = 1; dayIdx <= todayD1Idx; dayIdx++) {
    const prevD1 = d1Candles[dayIdx - 1];
    const currentD1 = d1Candles[dayIdx];
    const isCurrentActiveDay = (dayIdx === todayD1Idx);

    const pdhPrice = prevD1.high;
    const pdlPrice = prevD1.low;

    // Majukan pointer candlePtr sampai menemukan time >= prevD1.time
    while (candlePtr < totalCandles && allCandles[candlePtr].time < prevD1.time) {
      candlePtr++;
    }

    // Auto-snap startTime ke candle pertama yang ada di timeframe aktif (misal jam 01:00 di H1/M15)
    let startTime = prevD1.time;
    if (candlePtr < totalCandles && allCandles[candlePtr].time < currentD1.time) {
      startTime = allCandles[candlePtr].time;
    }

    // Batas akhir hari:
    // Jika hari aktif saat ini: sampai currentCandle.time
    // Jika hari lampau: sampai bar terakhir hari tersebut di allCandles
    let endTime: number;
    if (isCurrentActiveDay) {
      endTime = currentCandle.time;
    } else {
      const nextD1 = d1Candles[dayIdx + 1];
      const dayCutoff = nextD1 ? nextD1.time : (currentD1.time + 86400);
      let lastBarTime = currentD1.time;
      let ePtr = candlePtr;
      while (ePtr < totalCandles && allCandles[ePtr].time < dayCutoff) {
        lastBarTime = allCandles[ePtr].time;
        ePtr++;
      }
      endTime = lastBarTime;
    }

    // Evaluasi candle intraday dalam rentang [startTime, endTime]
    let maxHigh = -Infinity;
    let minLow = Infinity;
    let hasBrokenPdh = false;
    let hasBrokenPdl = false;
    let hasCandles = false;

    let scanPtr = candlePtr;
    while (scanPtr < totalCandles && allCandles[scanPtr].time <= endTime) {
      const c = allCandles[scanPtr];
      hasCandles = true;
      if (c.high > maxHigh) maxHigh = c.high;
      if (c.low < minLow) minLow = c.low;
      if (c.close >= pdhPrice) hasBrokenPdh = true;
      if (c.close <= pdlPrice) hasBrokenPdl = true;
      scanPtr++;
    }

    if (!hasCandles && isCurrentActiveDay) {
      maxHigh = currentCandle.high;
      minLow = currentCandle.low;
      if (currentCandle.close >= pdhPrice) hasBrokenPdh = true;
      if (currentCandle.close <= pdlPrice) hasBrokenPdl = true;
    }

    // Status PDH
    let pdhStatus: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenPdh) {
      pdhStatus = "BROKEN";
    } else if (maxHigh >= pdhPrice) {
      pdhStatus = "SWEPT";
    }

    // Status PDL
    let pdlStatus: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenPdl) {
      pdlStatus = "BROKEN";
    } else if (minLow <= pdlPrice) {
      pdlStatus = "SWEPT";
    }

    const dayKey = new Date(currentD1.time * 1000).toISOString().slice(0, 10);
    const dailyPeriodKey = `D_${dayKey}`;

    results.push(
      {
        id: `PDH-${startTime}-${pdhPrice.toFixed(2)}`,
        type: "PDH",
        price: pdhPrice,
        startTime,
        endTime,
        status: pdhStatus,
        label: `PDH ${pdhPrice.toFixed(2)}`,
        periodLabel: dailyPeriodKey,
      },
      {
        id: `PDL-${startTime}-${pdlPrice.toFixed(2)}`,
        type: "PDL",
        price: pdlPrice,
        startTime,
        endTime,
        status: pdlStatus,
        label: `PDL ${pdlPrice.toFixed(2)}`,
        periodLabel: dailyPeriodKey,
      }
    );
  }

  return results;
}

export function calculateWeeklyLiquidityLevels(
  currentCandle: ReplayCandle,
  allCandles: ReplayCandle[],
  w1Candles?: ReplayCandle[]
): LiquidityLevelItem[] {
  if (!currentCandle || !w1Candles || w1Candles.length < 2) return [];

  // 1. Cari index candle W1 minggu aktif saat ini (time <= currentCandle.time)
  let todayW1Idx = -1;
  for (let i = w1Candles.length - 1; i >= 0; i--) {
    if (w1Candles[i].time <= currentCandle.time) {
      todayW1Idx = i;
      break;
    }
  }

  if (todayW1Idx < 1) return [];

  const results: LiquidityLevelItem[] = [];
  const totalCandles = allCandles ? allCandles.length : 0;
  let candlePtr = 0;

  // 2. Loop setiap minggu dari index 1 hingga todayW1Idx
  for (let weekIdx = 1; weekIdx <= todayW1Idx; weekIdx++) {
    const prevW1 = w1Candles[weekIdx - 1];
    const currentW1 = w1Candles[weekIdx];
    const isCurrentActiveWeek = (weekIdx === todayW1Idx);

    const pwhPrice = prevW1.high;
    const pwlPrice = prevW1.low;

    // Majukan pointer candlePtr sampai menemukan time >= prevW1.time
    while (candlePtr < totalCandles && allCandles[candlePtr].time < prevW1.time) {
      candlePtr++;
    }

    // Auto-snap startTime ke candle pertama minggu tersebut di timeframe aktif
    let startTime = prevW1.time;
    if (candlePtr < totalCandles && allCandles[candlePtr].time < currentW1.time) {
      startTime = allCandles[candlePtr].time;
    }

    // Batas akhir minggu:
    // Jika minggu aktif saat ini: sampai currentCandle.time
    // Jika minggu lampau: sampai bar terakhir minggu tersebut di allCandles
    let endTime: number;
    if (isCurrentActiveWeek) {
      endTime = currentCandle.time;
    } else {
      const nextW1 = w1Candles[weekIdx + 1];
      const weekCutoff = nextW1 ? nextW1.time : (currentW1.time + 7 * 86400);
      let lastBarTime = currentW1.time;
      let ePtr = candlePtr;
      while (ePtr < totalCandles && allCandles[ePtr].time < weekCutoff) {
        lastBarTime = allCandles[ePtr].time;
        ePtr++;
      }
      endTime = lastBarTime;
    }

    // Evaluasi candle intraday dalam rentang [startTime, endTime]
    let maxHigh = -Infinity;
    let minLow = Infinity;
    let hasBrokenPwh = false;
    let hasBrokenPwl = false;
    let hasCandles = false;

    let scanPtr = candlePtr;
    while (scanPtr < totalCandles && allCandles[scanPtr].time <= endTime) {
      const c = allCandles[scanPtr];
      hasCandles = true;
      if (c.high > maxHigh) maxHigh = c.high;
      if (c.low < minLow) minLow = c.low;
      if (c.close >= pwhPrice) hasBrokenPwh = true;
      if (c.close <= pwlPrice) hasBrokenPwl = true;
      scanPtr++;
    }

    if (!hasCandles && isCurrentActiveWeek) {
      maxHigh = currentCandle.high;
      minLow = currentCandle.low;
      if (currentCandle.close >= pwhPrice) hasBrokenPwh = true;
      if (currentCandle.close <= pwlPrice) hasBrokenPwl = true;
    }

    // Status PWH
    let pwhStatus: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenPwh) {
      pwhStatus = "BROKEN";
    } else if (maxHigh >= pwhPrice) {
      pwhStatus = "SWEPT";
    }

    // Status PWL
    let pwlStatus: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenPwl) {
      pwlStatus = "BROKEN";
    } else if (minLow <= pwlPrice) {
      pwlStatus = "SWEPT";
    }

    const weekKey = new Date(currentW1.time * 1000).toISOString().slice(0, 10);
    const weeklyPeriodKey = `W_${weekKey}`;

    results.push(
      {
        id: `PWH-${startTime}-${pwhPrice.toFixed(2)}`,
        type: "PWH",
        price: pwhPrice,
        startTime,
        endTime,
        status: pwhStatus,
        label: `PWH ${pwhPrice.toFixed(2)}`,
        periodLabel: weeklyPeriodKey,
      },
      {
        id: `PWL-${startTime}-${pwlPrice.toFixed(2)}`,
        type: "PWL",
        price: pwlPrice,
        startTime,
        endTime,
        status: pwlStatus,
        label: `PWL ${pwlPrice.toFixed(2)}`,
        periodLabel: weeklyPeriodKey,
      }
    );
  }

  return results;
}

export function calculateSessionLiquidityLevels(
  currentCandle: ReplayCandle,
  allCandles: ReplayCandle[]
): LiquidityLevelItem[] {
  if (!currentCandle || !allCandles || allCandles.length === 0) return [];

  // Ambil buffer 7 hari terakhir hingga currentCandle.time untuk efisiensi tinggi (O(k))
  const cutoffTime = currentCandle.time - 7 * 86400;
  
  let startIdx = 0;
  let lo = 0;
  let hi = allCandles.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (allCandles[mid].time >= cutoffTime) {
      startIdx = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  interface SessionBucket {
    session: "ASIA" | "LON" | "NY";
    typeH: "ASIA_H" | "LON_H" | "NY_H";
    typeL: "ASIA_L" | "LON_L" | "NY_L";
    dayKey: string;
    startTime: number;
    highTime: number;
    lowTime: number;
    sessionEndTime: number;
    high: number;
    low: number;
  }

  const sessionBuckets = new Map<string, SessionBucket>();
  let currIdx = startIdx;
  const totalCandles = allCandles.length;

  // 1. Kumpulkan candle per sesi di rentang aktif (Sesuai MT5 Server Time XAUUSD)
  // Asia: Sydney + Tokyo (00:00 s/d 10:00 server)
  // London: London Core (10:00 s/d 15:00 server)
  // New York: US Session (15:00 s/d 24:00 server)
  while (currIdx < totalCandles && allCandles[currIdx].time <= currentCandle.time) {
    const c = allCandles[currIdx];
    const d = new Date(c.time * 1000);
    const hour = d.getUTCHours();
    const dayKey = d.toISOString().slice(0, 10);

    let sess: "ASIA" | "LON" | "NY" | null = null;
    let typeH: "ASIA_H" | "LON_H" | "NY_H" = "ASIA_H";
    let typeL: "ASIA_L" | "LON_L" | "NY_L" = "ASIA_L";

    if (hour >= 1 && hour < 10) {
      sess = "ASIA";
      typeH = "ASIA_H";
      typeL = "ASIA_L";
    } else if (hour >= 10 && hour < 15) {
      sess = "LON";
      typeH = "LON_H";
      typeL = "LON_L";
    } else if (hour >= 15 && hour < 24) {
      sess = "NY";
      typeH = "NY_H";
      typeL = "NY_L";
    }

    if (sess) {
      const bucketKey = `${dayKey}_${sess}`;
      let bucket = sessionBuckets.get(bucketKey);
      if (!bucket) {
        bucket = {
          session: sess,
          typeH,
          typeL,
          dayKey,
          startTime: c.time,
          highTime: c.time,
          lowTime: c.time,
          sessionEndTime: c.time,
          high: c.high,
          low: c.low,
        };
        sessionBuckets.set(bucketKey, bucket);
      } else {
        if (c.high > bucket.high) {
          bucket.high = c.high;
          bucket.highTime = c.time;
        }
        if (c.low < bucket.low) {
          bucket.low = c.low;
          bucket.lowTime = c.time;
        }
        bucket.sessionEndTime = c.time;
      }
    }
    currIdx++;
  }

  // 2. Evaluasi status SWEPT / BROKEN untuk setiap sesi
  const results: LiquidityLevelItem[] = [];

  sessionBuckets.forEach((bucket) => {
    // Tentukan target penutupan resmi sesi (Server Time)
    // Asia: 10:00 UTC | London: 15:00 UTC | NY: 24:00 (00:00 hari berikutnya) UTC
    const closeHour = bucket.session === "ASIA" ? 10 : bucket.session === "LON" ? 15 : 24;
    const sessionTargetCloseTime = Math.floor(Date.parse(`${bucket.dayKey}T00:00:00Z`) / 1000) + closeHour * 3600;

    // Garis sesi terkunci tepat di rentang waktu sesi (mis. Asia 02:00 - 10:00)
    const projEndTime = sessionTargetCloseTime;

    // Evaluasi interaksi candle setelah sesi berakhir s/d candle saat ini
    let maxHighAfter = -Infinity;
    let minLowAfter = Infinity;
    let hasBrokenH = false;
    let hasBrokenL = false;

    let evalIdx = startIdx;
    while (evalIdx < totalCandles && allCandles[evalIdx].time <= currentCandle.time) {
      const ec = allCandles[evalIdx];
      if (ec.time > bucket.sessionEndTime) {
        if (ec.high > maxHighAfter) maxHighAfter = ec.high;
        if (ec.low < minLowAfter) minLowAfter = ec.low;
        if (ec.close >= bucket.high) hasBrokenH = true;
        if (ec.close <= bucket.low) hasBrokenL = true;
      }
      evalIdx++;
    }

    let statusH: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenH) {
      statusH = "BROKEN";
    } else if (maxHighAfter >= bucket.high) {
      statusH = "SWEPT";
    }

    let statusL: LiquidityLevelStatus = "UNTOUCHED";
    if (hasBrokenL) {
      statusL = "BROKEN";
    } else if (minLowAfter <= bucket.low) {
      statusL = "SWEPT";
    }

    const sessionPeriodKey = `${bucket.dayKey}_${bucket.session}`;

    results.push(
      {
        id: `${bucket.typeH}-${bucket.startTime}-${bucket.high.toFixed(2)}`,
        type: bucket.typeH,
        price: bucket.high,
        startTime: bucket.startTime,
        endTime: projEndTime,
        status: statusH,
        label: `${bucket.session} H ${bucket.high.toFixed(2)}`,
        periodLabel: sessionPeriodKey,
      },
      {
        id: `${bucket.typeL}-${bucket.startTime}-${bucket.low.toFixed(2)}`,
        type: bucket.typeL,
        price: bucket.low,
        startTime: bucket.startTime,
        endTime: projEndTime,
        status: statusL,
        label: `${bucket.session} L ${bucket.low.toFixed(2)}`,
        periodLabel: sessionPeriodKey,
      }
    );
  });

  return results;
}
