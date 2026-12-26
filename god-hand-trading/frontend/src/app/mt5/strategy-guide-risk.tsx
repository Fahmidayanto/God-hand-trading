import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";
import MT5Footer from "./components/MT5Footer";
import { FilterEntryMotionChart } from "./components/FilterEntryMotionChart";
import { getFilterCandles, type FilterDataset } from "./data/filterLabData";
import {
  getHoldHours,
  getRiskPhases,
  getRiskZoneDataset,
  RISK_ZONE_LABELS,
  RISK_ZONE_ORDER,
  type RiskDirection,
  type RiskStructure,
  type RiskZoneKey,
} from "./data/riskLabData";

export default function StrategyGuideRiskPage() {
  const navigate = useNavigate();
  const [structure, setStructure] = useState<RiskStructure>("CHoCH");
  const [direction, setDirection] = useState<RiskDirection>("BUY");
  const [zoneKey, setZoneKey] = useState<RiskZoneKey>("z2_pure");
  const [phaseStep, setPhaseStep] = useState<1 | 2 | 3>(1);
  const [livePlayIdx, setLivePlayIdx] = useState<number>(0);

  const dataset = useMemo(
    () => getRiskZoneDataset(structure, direction, zoneKey),
    [structure, direction, zoneKey],
  );
  const zoneMeta = RISK_ZONE_LABELS[zoneKey];
  const candles = useMemo(
    () => (dataset ? getFilterCandles(dataset as unknown as FilterDataset) : []),
    [dataset],
  );
  const phases = useMemo(() => (dataset ? getRiskPhases(dataset) : []), [dataset]);
  const currentPhase = phases.find((p) => p.step === phaseStep) ?? phases[0];

  const goBack = useCallback(() => {
    navigate("/mt5/strategy-guide");
  }, [navigate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") goBack();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goBack]);

  const slideIndex = RISK_ZONE_ORDER.indexOf(zoneKey) + 1;
  const slideCount = RISK_ZONE_ORDER.length;
  const gotoSlide = (dir: 1 | -1) => {
    const i = RISK_ZONE_ORDER.indexOf(zoneKey);
    setZoneKey(RISK_ZONE_ORDER[(i + dir + slideCount) % slideCount]);
    setPhaseStep(1);
  };

  const openTrades = () => {
    if (dataset) navigate(`/mt5/trades?date=${dataset.tradesDate}`);
  };

  const isBull = direction === "BUY";

  const livePnlInfo = useMemo(() => {
    if (!dataset) return { value: 0, isFloating: false, started: false };
    const eIdx = dataset.events.entry;
    const xIdx = dataset.candles.findIndex((c) => c.time === dataset.risk.exitTime);
    const maxI = dataset.candles.length - 1;
    const curI = Math.max(0, Math.min(maxI, livePlayIdx));
    if (curI < eIdx) return { value: 0, isFloating: false, started: false };
    if (xIdx >= 0 ? curI < xIdx : curI < maxI) {
      const c = dataset.candles[curI].close;
      const diff = isBull ? c - dataset.entryPrice : dataset.entryPrice - c;
      return { value: diff * dataset.risk.lotSize * 100, isFloating: true, started: true };
    }
    return { value: dataset.netProfit ?? 0, isFloating: false, started: true };
  }, [dataset, livePlayIdx, isBull]);

  return (
    <div
      className="relative min-h-screen w-full overflow-auto"
      style={{ background: "var(--bg-deepspace)" }}
    >
      <div
        className="relative z-10 w-full"
        style={{
          paddingLeft: "var(--sidebar-offset, 250px)",
          transition: "padding-left 0.3s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 md:px-8">
          {/* Header */}
          <div className="glass-card mb-5 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={goBack}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 text-xs transition-colors hover:border-[var(--neon-blue)] hover:text-[var(--neon-blue)]"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                Back
              </button>
              <div>
                <h1 className="font-bold text-[var(--text-primary)] text-lg leading-tight sm:text-2xl">
                  Risk &amp; Exit — Hybrid SL / TP Real 2026
                </h1>
                <p className="font-mono text-[11px] text-[var(--text-tertiary)]">
                  12 contoh real (CHoCH/BoS x BUY/SELL x 3 zona) + 1 catatan MinSL (0 kasus 2026) = 13 slot
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={goBack}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100"
              aria-label="Tutup halaman"
              title="Tutup (Esc)"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          {/* Structure Tab (CHoCH | BoS) + Direction Toggle (BUY | SELL) */}
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="glass-card flex min-w-[220px] flex-1 gap-1.5 p-1.5">
              {(["CHoCH", "BoS"] as const).map((s) => {
                const active = s === structure;
                return (
                  <button
                    type="button"
                    key={s}
                    onClick={() => {
                      setStructure(s);
                      setPhaseStep(1);
                    }}
                    className={cn(
                      "flex-1 cursor-pointer rounded-lg px-3 py-2 font-bold text-xs transition-colors",
                      active
                        ? "text-white shadow-sm"
                        : "text-[var(--text-secondary)] hover:bg-blue-50/70 hover:text-[var(--neon-blue)]",
                    )}
                    style={active ? { background: "var(--white-gradient-btn)" } : undefined}
                  >
                    Tab {s}
                  </button>
                );
              })}
            </div>
            <div className="glass-card flex min-w-[200px] gap-1.5 p-1.5">
              {(["BUY", "SELL"] as const).map((d) => {
                const active = d === direction;
                return (
                  <button
                    type="button"
                    key={d}
                    onClick={() => {
                      setDirection(d);
                      setPhaseStep(1);
                    }}
                    className={cn(
                      "min-w-[90px] flex-1 cursor-pointer rounded-lg px-3 py-2 font-bold text-xs transition-colors",
                      active
                        ? d === "BUY"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "bg-red-600 text-white shadow-sm"
                        : "text-[var(--text-secondary)] hover:bg-slate-100",
                    )}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4 SL Distance Zone Selector */}
          <div className="glass-card mb-4 flex flex-wrap gap-1.5 p-1.5">
            {RISK_ZONE_ORDER.map((zk) => {
              const active = zk === zoneKey;
              return (
                <button
                  type="button"
                  key={zk}
                  onClick={() => {
                    setZoneKey(zk);
                    setPhaseStep(1);
                  }}
                  className={cn(
                    "min-w-[160px] flex-1 cursor-pointer rounded-lg border px-3 py-2 font-bold text-xs transition-colors",
                    active
                      ? zk === "z1_min"
                        ? "border-amber-400 bg-amber-50 text-amber-800"
                        : "border-blue-500 bg-blue-50 text-blue-800"
                      : "border-transparent text-[var(--text-secondary)] hover:bg-slate-50",
                  )}
                >
                  {RISK_ZONE_LABELS[zk].short}
                </button>
              );
            })}
          </div>

          {dataset ? (
            <>
              {/* Phase stepper */}
              <div className="glass-card mb-4 p-3 sm:p-4">
                <div className="flex flex-wrap gap-1.5">
                  {phases.map((p) => {
                    const active = p.step === phaseStep;
                    return (
                      <button
                        type="button"
                        key={p.step}
                        onClick={() => setPhaseStep(p.step)}
                        className={cn(
                          "min-w-[160px] flex-1 cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors",
                          active
                            ? "border-blue-500 bg-blue-50 text-blue-800"
                            : "border-slate-200 bg-white text-slate-600 hover:border-blue-300",
                        )}
                      >
                        <div className="font-bold font-mono text-[9.5px] uppercase tracking-wider">
                          Fase {p.step}
                        </div>
                        <div className="font-bold text-[11.5px]">{p.label}</div>
                      </button>
                    );
                  })}
                </div>
                {currentPhase ? (
                  <>
                    <p className="mt-2 text-[11px] text-[var(--text-secondary)] leading-snug">
                      {currentPhase.note}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {Object.entries(currentPhase.flags).map(([key, val]) => (
                        <span
                          key={key}
                          className="rounded border border-[rgba(var(--neon-blue-rgb),0.2)] bg-[rgba(var(--neon-blue-rgb),0.07)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--text-tertiary)]"
                        >
                          {key} = {typeof val === "boolean" ? String(val) : val}
                        </span>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>

              {/* Chart card */}
              <div className="glass-card mb-4 p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-[var(--text-primary)] text-sm sm:text-base">
                      {structure} {direction} — {zoneMeta.short} ({dataset.entryTime})
                    </h2>
                    <span
                      className={cn(
                        "rounded-md border px-2 py-0.5 font-bold font-mono text-[10px]",
                        isBull
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : "border-red-300 bg-red-50 text-red-700",
                      )}
                    >
                      {isBull ? "BULLISH" : "BEARISH"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={openTrades}
                      className="mr-1 flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-700 text-xs transition-colors hover:bg-emerald-100"
                      title={`Buka chart Trades di tanggal ${dataset.tradesDate}`}
                    >
                      <ExternalLink size={12} aria-hidden="true" />
                      Trades {dataset.tradesDate}
                    </button>
                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 font-mono text-[11px]">
                      <button
                        type="button"
                        onClick={() => gotoSlide(-1)}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                        aria-label="Slide sebelumnya"
                      >
                        <ChevronLeft size={14} aria-hidden="true" />
                      </button>
                      <span className="px-1.5 font-bold text-slate-700">
                        {slideIndex} / {slideCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => gotoSlide(1)}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                        aria-label="Slide berikutnya"
                      >
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                <FilterEntryMotionChart
                  candles={candles}
                  events={dataset.events}
                  priorEvents={dataset.priorEvents}
                  emaM15={dataset.emaM15}
                  emaH1={dataset.emaH1}
                  emaH4={dataset.emaH4}
                  gapThreshold={dataset.gapThreshold}
                  entryPrice={dataset.entryPrice}
                  entryStructure={dataset.entryStructure}
                  status={dataset.status}
                  rejectReason={dataset.rejectReason}
                  netProfit={dataset.netProfit}
                  direction={dataset.direction}
                  resultBadge={isBull ? "BULLISH" : "BEARISH"}
                  activePhase={phaseStep}
                  phases={phases}
                  slTpOverlay={dataset.risk}
                  hideGateHeader
                  replayAtTop
                  onPlayIdxChange={setLivePlayIdx}
                  simpleExplanation={[
                    `Bot masuk ${direction} di harga ${dataset.entryPrice.toFixed(2)} (${dataset.entryTime}) setelah sinyal ${structure}.`,
                    `Titik ${dataset.risk.swingLabel} terdekat ada di ${dataset.risk.swingPrice.toFixed(2)}, jaraknya ${dataset.risk.swingDistPts} pts dari harga masuk.`,
                    dataset.zoneKey === "z2_pure"
                      ? `Karena jaraknya masih aman (antara 1000..4000 x ratio), bot menambah ruang aman (buffer) ${dataset.risk.bufferPts} pts. Jadi SL awal dipasang di ${dataset.risk.initialSL.toFixed(2)} (${dataset.risk.actualSlPts} pts).`
                      : dataset.zoneKey === "z2_clamped"
                        ? `Kalau ditambah ruang aman ${dataset.risk.bufferPts} pts, SL-nya jadi terlalu lebar (${dataset.risk.swingDistPts + dataset.risk.bufferPts} pts > batas maksimal ${dataset.risk.maxSlPts} pts). Jadi bot memotong SL awal tepat di ${dataset.risk.initialSL.toFixed(2)} (${dataset.risk.actualSlPts} pts).`
                        : `Karena ${dataset.risk.swingLabel} terlalu jauh (${dataset.risk.swingDistPts} pts > batas maksimal ${dataset.risk.maxSlPts} pts), bot tidak pakai buffer dan langsung memasang SL awal di ${dataset.risk.initialSL.toFixed(2)} (${dataset.risk.actualSlPts} pts).`,
                    `Target untung awal (TP) dipasang di ${dataset.risk.initialTP.toFixed(2)} (${dataset.risk.actualTpPts} pts). Selama transaksi berjalan, SL ikut bergeser ${dataset.risk.trailingCount}x ke ${dataset.risk.finalSL.toFixed(2)} dan TP diperluas ${dataset.risk.tpExpandCount}x ke ${dataset.risk.finalTP.toFixed(2)}.`,
                    `Hasil akhir: posisi ditutup ${dataset.risk.closeType} di harga ${dataset.risk.exitPrice.toFixed(2)} setelah ditahan ${getHoldHours(dataset.entryTime, dataset.risk.exitTime)} jam (${dataset.risk.closeType === "24H_FORCE" ? "terkena aturan tutup paksa maksimal 24 jam / 24H_FORCE" : "aturan tutup paksa bot aktif di maksimal 24 jam / 24H_FORCE"}) dengan Net_Profit ${(dataset.netProfit ?? 0) >= 0 ? "+" : ""}${(dataset.netProfit ?? 0).toFixed(2)} USD.`,
                  ]}
                  onOpenDate={(dateStr) => navigate(`/mt5/trades?date=${dateStr}`)}
                />
              </div>

              {/* Proof summary table */}
              <div className="glass-card p-4 sm:p-5">
                <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">{zoneMeta.title}</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse font-mono text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">
                        <th className="py-1.5 pr-3 font-bold">ratio</th>
                        <th className="py-1.5 pr-3 font-bold">{dataset.risk.swingLabel}</th>
                        <th className="py-1.5 pr-3 font-bold">Jarak</th>
                        <th className="py-1.5 pr-3 font-bold">Buffer</th>
                        <th className="py-1.5 pr-3 font-bold">Initial SL</th>
                        <th className="py-1.5 pr-3 font-bold">Final SL</th>
                        <th className="py-1.5 pr-3 font-bold">Initial TP</th>
                        <th className="py-1.5 pr-3 font-bold">Final TP</th>
                        <th className="py-1.5 font-bold">Net_Profit</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-100">
                        <td className="py-1.5 pr-3 text-slate-700">{dataset.risk.ratio.toFixed(4)}</td>
                        <td className="py-1.5 pr-3 text-blue-700">{dataset.risk.swingPrice.toFixed(2)}</td>
                        <td className="py-1.5 pr-3 font-bold text-slate-700">{dataset.risk.swingDistPts} pts</td>
                        <td className="py-1.5 pr-3 text-slate-600">{dataset.risk.bufferPts} pts</td>
                        <td className="py-1.5 pr-3 text-red-700">
                          {dataset.risk.initialSL.toFixed(2)} ({dataset.risk.actualSlPts})
                        </td>
                        <td className="py-1.5 pr-3 font-bold text-red-700">
                          {dataset.risk.finalSL.toFixed(2)} ({dataset.risk.trailingCount}x)
                        </td>
                        <td className="py-1.5 pr-3 text-emerald-700">
                          {dataset.risk.initialTP.toFixed(2)} ({dataset.risk.actualTpPts})
                        </td>
                        <td className="py-1.5 pr-3 font-bold text-emerald-700">
                          {dataset.risk.finalTP.toFixed(2)} ({dataset.risk.tpExpandCount}x)
                        </td>
                        <td
                          className={cn(
                            "py-1.5 font-bold",
                            !livePnlInfo.started
                              ? "text-slate-400"
                              : livePnlInfo.value >= 0
                                ? "text-emerald-700"
                                : "text-red-700",
                          )}
                        >
                          {!livePnlInfo.started
                            ? "—"
                            : `${livePnlInfo.value >= 0 ? "+" : ""}${livePnlInfo.value.toFixed(2)}${livePnlInfo.isFloating ? " (float)" : ""}`}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    <div className="mb-1 font-bold text-[11.5px] text-slate-800">
                      Tanpa Base Reference (Entry 1000, LL 970)
                    </div>
                    <p>
                      Jarak ke LL = <strong>3000 pts</strong>. Karena angka kaku, bot tetap mengurangi buffer 2000 pts:{" "}
                      <strong>970 - 20 = 950.00 (5000 pts)</strong> — kelebaran. Lot tetap <strong>0.05</strong>, risiko
                      maksimal 250 USD.
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/55 p-3 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    <div className="mb-1 font-bold text-[11.5px] text-emerald-800">
                      Pakai Base Reference 4500 (Aktif di Bot)
                    </div>
                    <p>
                      Ratio = 1000 / 4500 = <strong>0.2222x</strong>, MaxSL mengecil jadi <strong>1333 pts</strong> dan
                      lot naik jadi <strong>0.23</strong>. Karena jarak ke LL (3000) &gt; 1333, LL diabaikan dan SL
                      dipotong di <strong>986.67 (1333 pts)</strong> (~300 USD).
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="glass-card border-amber-300/60 p-6">
              <div className="flex items-start gap-3">
                <Info size={20} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
                <div>
                  <h2 className="font-bold text-[var(--text-primary)] text-base">{zoneMeta.title}</h2>
                  <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{zoneMeta.rule}</p>
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 font-mono text-[11.5px] text-amber-800">
                    Data real MinIO 2026 (105 trade EXECUTED): 0 kasus untuk {structure} {direction}.
                    Pada 2026, volatilitas emas lebar sehingga jarak Entry ke LL/HH + buffer selalu &gt;= 3000 x ratio.
                  </p>
                  <p className="mt-2 text-[11.5px] text-[var(--text-tertiary)]">
                    Contoh simulasi (tanpa scaling): Entry = 1000.00, LL = 995.00 (jarak 500 pts) -&gt; 500 + 2000 buffer = 2500 pts &lt; 3000 -&gt; dilebarkan ke SL 970.00 (3000 pts).
                  </p>
                </div>
              </div>
            </div>
          )}

          <MT5Footer />
        </div>
      </div>
    </div>
  );
}
