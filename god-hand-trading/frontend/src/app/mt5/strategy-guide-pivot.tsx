import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import MT5Footer from "./components/MT5Footer";
import { PivotMotionChart } from "./components/PivotMotionChart";
import { STRUCTURE_RULES } from "./data/vibraniumBlueprint";
import {
  PIVOT_MODES,
  WINDOW_SIZE,
  buildLHModeMeta,
  buildPivotCandles,
  getActiveScanIndices,
  type PivotMode,
} from "./data/pivotLabData";

const SCAN_INTERVAL_MS = 140;

export default function StrategyGuidePivotPage() {
  const navigate = useNavigate();
  const [modeId, setModeId] = useState<PivotMode>("combined");
  const [playing, setPlaying] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [phaseStep, setPhaseStep] = useState(1);
  const [lhSlideIdx, setLhSlideIdx] = useState<0 | 1>(0);

  const mode = useMemo(() => {
    const base = PIVOT_MODES.find((m) => m.id === modeId) ?? PIVOT_MODES[0];
    return modeId === "lh" ? buildLHModeMeta(base, lhSlideIdx) : base;
  }, [modeId, lhSlideIdx]);
  const candles = useMemo(() => buildPivotCandles(modeId, lhSlideIdx), [modeId, lhSlideIdx]);
  const scanIndices = useMemo(() => getActiveScanIndices(mode), [mode]);
  const flowPhases = mode.flowPhases;
  const currentPhase = flowPhases?.find((p) => p.step === phaseStep) ?? flowPhases?.[0];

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

  useEffect(() => {
    if (!playing) return;
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setScanStep(scanIndices.length);
      setPlaying(false);
      return;
    }

    const timer = window.setInterval(() => {
      setScanStep((prev) => {
        if (prev >= scanIndices.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, SCAN_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [playing, scanIndices.length]);

  const switchMode = (next: PivotMode) => {
    setModeId(next);
    setPlaying(false);
    setScanStep(0);
    setPhaseStep(1);
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (flowPhases) setPhaseStep(4);
    if (scanStep >= scanIndices.length) setScanStep(0);
    setPlaying(true);
  };

  const jumpPhase = (step: number) => {
    setPlaying(false);
    setPhaseStep(step);
    setScanStep(0);
  };

  const stepForward = () => {
    setPlaying(false);
    if (flowPhases && phaseStep < 4) {
      setPhaseStep(phaseStep + 1);
      return;
    }
    setScanStep((s) => Math.min(scanIndices.length, s + 1));
  };

  const stepBackward = () => {
    setPlaying(false);
    if (flowPhases && scanStep <= 0 && phaseStep > 1) {
      setPhaseStep(phaseStep - 1);
      return;
    }
    setScanStep((s) => Math.max(0, s - 1));
  };

  const resetScan = () => {
    setPlaying(false);
    setScanStep(0);
    if (flowPhases) setPhaseStep(1);
  };

  const jumpToTradesDate =
    modeId === "hl"
      ? "2026-09-21"
      : modeId === "lh"
        ? lhSlideIdx === 1
          ? "2026-11-19"
          : "2026-10-23"
        : null;

  const progressPct =
    scanIndices.length > 0 ? Math.round((scanStep / scanIndices.length) * 100) : 0;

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
          {/* Header with Back & Close */}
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
                  Swing Pivot HH / LL — Simulasi 25 Bar
                </h1>
                <p className="font-mono text-[11px] text-[var(--text-tertiary)]">
                  WindowSize_M15 = {WINDOW_SIZE} |{" "}
                  {mode.pivots.map((p) => `${p.label} @ bar ${p.index}`).join(" | ")} | Total = {mode.totalBars} Bar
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
            {PIVOT_MODES.map((m) => {
              const active = m.id === modeId;
              return (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => switchMode(m.id)}
                  className={cn(
                    "min-w-[140px] flex-1 cursor-pointer rounded-lg px-3 py-2 font-bold text-xs transition-colors",
                    active
                      ? "text-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:bg-blue-50/70 hover:text-[var(--neon-blue)]",
                  )}
                  style={active ? { background: "var(--white-gradient-btn)" } : undefined}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Motion Chart Card */}
          {flowPhases ? (
            <div className="glass-card mb-4 p-3 sm:p-4">
              <div className="flex flex-wrap gap-1.5">
                {flowPhases.map((p) => {
                  const active = p.step === phaseStep;
                  return (
                    <button
                      type="button"
                      key={p.step}
                      onClick={() => jumpPhase(p.step)}
                      className={cn(
                        "min-w-[150px] flex-1 cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors",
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
          ) : null}

          <div className="glass-card mb-4 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-bold text-[var(--text-primary)] text-sm sm:text-base">
                    {mode.title}
                  </h2>
                  <span
                    className={cn(
                      "rounded-md border px-2 py-0.5 font-bold font-mono text-[10px]",
                      mode.trendBadge === "BEARISH"
                        ? "border-red-300 bg-red-50 text-red-700"
                        : mode.trendBadge === "BULLISH"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                          : "border-slate-300 bg-slate-50 text-slate-600",
                    )}
                  >
                    {mode.trendBadge}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[var(--text-tertiary)]">{mode.lineRef}</p>
              </div>

              <div className="flex items-center gap-1.5">
                {jumpToTradesDate ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/mt5/trades?date=${jumpToTradesDate}`)}
                    className="mr-1 flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-700 text-xs transition-colors hover:bg-emerald-100"
                    title={`Buka chart Trades di tanggal ${jumpToTradesDate}`}
                  >
                    <ExternalLink size={12} aria-hidden="true" />
                    Trades {jumpToTradesDate}
                  </button>
                ) : null}
                {modeId === "lh" ? (
                  <div className="mr-1.5 flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setLhSlideIdx((s) => (s === 0 ? 1 : 0));
                        setPlaying(false);
                        setScanStep(0);
                      }}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                      aria-label="Contoh LH sebelumnya"
                      title="Slide LH sebelumnya"
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                    </button>
                    <span className="px-1.5 font-bold text-slate-700">
                      {lhSlideIdx === 0 ? "1 / 2" : "2 / 2"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLhSlideIdx((s) => (s === 0 ? 1 : 0));
                        setPlaying(false);
                        setScanStep(0);
                      }}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-white text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                      aria-label="Contoh LH berikutnya"
                      title="Slide LH berikutnya"
                    >
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={togglePlay}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-bold text-white text-xs transition-colors hover:bg-blue-700"
                >
                  {playing ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                  {playing ? "Pause" : scanStep >= scanIndices.length ? "Ulang" : "Play Scan"}
                </button>
                <button
                  type="button"
                  onClick={stepBackward}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  aria-label="Step mundur"
                  title="Step mundur"
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={stepForward}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  aria-label="Step maju"
                  title="Step maju"
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={resetScan}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  aria-label="Reset scan"
                  title="Reset scan"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                </button>
              </div>
            </div>

            <PivotMotionChart
              candles={candles}
              mode={mode}
              scanStep={scanStep}
              scanIndices={scanIndices}
              activePhase={flowPhases ? phaseStep : undefined}
            />

            <div className="mt-3 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{
                    width: `${progressPct}%`,
                    transition: "width 140ms linear",
                  }}
                />
              </div>
              <span className="font-mono font-semibold text-[11px] text-slate-600">
                {scanStep} / {scanIndices.length} bar dicek ({progressPct}%)
              </span>
            </div>
          </div>

          {/* Rules Summary */}
          <div className="glass-card p-4 sm:p-5">
            <p className="mb-2 text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
              {mode.summary}
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11.5px] text-slate-800">
              {mode.condition}
            </div>
            <ul className="mt-3 space-y-1.5">
              {(STRUCTURE_RULES.find((card) => card.id === "struct-pivot")?.points ?? []).map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2 text-[11.5px] text-[var(--text-secondary)] leading-snug"
                >
                  <ChevronRight size={12} className="mt-0.5 flex-shrink-0 text-[var(--neon-blue)]" aria-hidden="true" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            {STRUCTURE_RULES.find((card) => card.id === "struct-pivot")?.lineRef ? (
              <div className="mt-3 border-slate-200/70 border-t pt-2 font-mono text-[10px] text-[var(--text-muted)]">
                {STRUCTURE_RULES.find((card) => card.id === "struct-pivot")?.lineRef}
              </div>
            ) : null}
            {scanStep === scanIndices.length ? (
              <p className="mt-2.5 font-semibold text-emerald-700 text-xs">
                Scan selesai: seluruh {scanIndices.length} bar pembanding lolos ({mode.shortLabel} VALID).
              </p>
            ) : null}
          </div>

          <MT5Footer />
        </div>
      </div>
    </div>
  );
}
