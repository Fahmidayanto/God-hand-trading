import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { cn } from "@/lib/utils";
import MT5Footer from "./components/MT5Footer";
import { ChochMotionChart } from "./components/ChochMotionChart";
import {
  CHOCH_DATASETS,
  CHOCH_META,
  CHOCH_MODE_ORDER,
  getChochCandles,
  getChochPhases,
  type ChochMode,
} from "./data/chochLabData";

export default function StrategyGuideChochPage() {
  const navigate = useNavigate();
  const [modeId, setModeId] = useState<ChochMode>("bull");
  const [phaseStep, setPhaseStep] = useState(1);

  const dataset = CHOCH_DATASETS[modeId];
  const meta = CHOCH_META[modeId];
  const candles = useMemo(() => getChochCandles(dataset), [dataset]);
  const phases = useMemo(() => getChochPhases(modeId, dataset), [modeId, dataset]);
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

  const switchMode = (next: ChochMode) => {
    setModeId(next);
    setPhaseStep(1);
  };

  const slideIndex = CHOCH_MODE_ORDER.indexOf(modeId) + 1;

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
                  CHoCH — Change of Character
                </h1>
                <p className="font-mono text-[11px] text-[var(--text-tertiary)]">
                  {meta.lineRef} | {meta.dateLabel} | Total {dataset.totalBars} bar M15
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

          {/* Mode Toggle */}
          <div className="glass-card mb-4 flex flex-wrap gap-1.5 p-1.5">
            {CHOCH_MODE_ORDER.map((m) => {
              const active = m === modeId;
              return (
                <button
                  type="button"
                  key={m}
                  onClick={() => switchMode(m)}
                  className={cn(
                    "min-w-[180px] flex-1 cursor-pointer rounded-lg px-3 py-2 font-bold text-xs transition-colors",
                    active
                      ? "text-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:bg-blue-50/70 hover:text-[var(--neon-blue)]",
                  )}
                  style={active ? { background: "var(--white-gradient-btn)" } : undefined}
                >
                  {CHOCH_META[m].label}
                </button>
              );
            })}
          </div>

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
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-bold text-[var(--text-primary)] text-sm sm:text-base">{meta.label}</h2>
                  <span
                    className={cn(
                      "rounded-md border px-2 py-0.5 font-bold font-mono text-[10px]",
                      meta.trendBadge === "BEARISH"
                        ? "border-red-300 bg-red-50 text-red-700"
                        : "border-emerald-300 bg-emerald-50 text-emerald-700",
                    )}
                  >
                    {meta.trendBadge}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[var(--text-tertiary)]">{meta.lineRef}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => navigate(`/mt5/trades?date=${dataset.tradesDate}`)}
                  className="mr-1 flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-700 text-xs transition-colors hover:bg-emerald-100"
                  title={`Buka chart Trades di tanggal ${dataset.tradesDate}`}
                >
                  <ExternalLink size={12} aria-hidden="true" />
                  Trades {dataset.tradesDate}
                </button>
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() => switchMode(modeId === "bull" ? "bear" : "bull")}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                    aria-label="Slide sebelumnya"
                    title="Slide sebelumnya"
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                  </button>
                  <span className="px-1.5 font-bold text-slate-700">
                    {slideIndex} / {CHOCH_MODE_ORDER.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => switchMode(modeId === "bull" ? "bear" : "bull")}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                    aria-label="Slide berikutnya"
                    title="Slide berikutnya"
                  >
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <ChochMotionChart
              candles={candles}
              events={dataset.events}
              priorEvents={dataset.priorEvents}
              totalBars={dataset.totalBars}
              trendBadge={meta.trendBadge}
              activePhase={phaseStep}
              phases={phases}
              onOpenDate={(dateStr) => navigate(`/mt5/trades?date=${dateStr}`)}
            />
          </div>

          {/* Summary */}
          <div className="glass-card p-4 sm:p-5">
            <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">{meta.summary}</p>
            <div className="mt-2 font-mono text-[10px] text-[var(--text-muted)]">{meta.lineRef}</div>
          </div>

          <MT5Footer />
        </div>
      </div>
    </div>
  );
}
