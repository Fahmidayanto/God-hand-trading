import { useEffect, useRef, useState } from "react";
import { ChevronRight, Radar, Shield, Target, X } from "lucide-react";

import type { ProbabilityEngineSnapshot } from "./probability-engine";

export function TargetRadarHud({ snapshot }: { snapshot: ProbabilityEngineSnapshot }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const bullish = snapshot.bias.direction === "BULLISH";
  const bearish = snapshot.bias.direction === "BEARISH";
  const biasColor = bullish ? "text-sky-300" : bearish ? "text-fuchsia-300" : "text-amber-300";
  const biasDotColor = bullish ? "bg-sky-400" : bearish ? "bg-fuchsia-400" : "bg-amber-400";

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  // Publish bottom edge of active left-side element (tab or open panel) so Tools docks adaptively right below it.
  useEffect(() => {
    const parent = containerRef.current?.parentElement;
    if (!parent) return;

    const updateOffset = () => {
      const activeEl = isOpen ? panelRef.current : tabRef.current;
      if (!activeEl) return;
      const nextTop = Math.round(activeEl.offsetTop + activeEl.offsetHeight + 12);
      parent.style.setProperty("--radar-next-top", `${nextTop}px`);
    };

    updateOffset();
    const ro = new ResizeObserver(updateOffset);
    if (tabRef.current) ro.observe(tabRef.current);
    if (panelRef.current) ro.observe(panelRef.current);

    return () => {
      ro.disconnect();
    };
  }, [isOpen]);

  useEffect(() => {
    const parent = containerRef.current?.parentElement;
    return () => {
      parent?.style.removeProperty("--radar-next-top");
    };
  }, []);

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-y-0 left-0 z-30 w-[340px] overflow-hidden">
      {/* Docked left-edge trigger tab */}
      <button
        ref={tabRef}
        type="button"
        onClick={() => setIsOpen(true)}
        aria-expanded={isOpen}
        aria-controls="target-radar-panel"
        aria-label="Buka Target Radar"
        title="Buka Target Radar"
        className={`pointer-events-auto absolute left-0 top-[64px] flex flex-col items-center gap-2 rounded-r-xl border border-l-0 border-slate-700/80 bg-slate-950/92 px-2 py-3 text-slate-200 shadow-[6px_12px_28px_rgba(2,6,23,0.45)] backdrop-blur-md transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-cyan-400/60 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer ${
          isOpen ? "-translate-x-full opacity-0 pointer-events-none" : "translate-x-0 opacity-100"
        }`}
      >
        <Radar size={15} className="text-cyan-300 shrink-0" aria-hidden="true" />
        <span className={`h-1.5 w-1.5 rounded-full ${biasDotColor}`} aria-hidden="true" />
        <span
          className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-200 select-none"
          style={{ writingMode: "vertical-rl" }}
        >
          Radar
        </span>
        <ChevronRight size={12} className="text-slate-400 shrink-0" aria-hidden="true" />
      </button>

      {/* Slide-out drawer panel */}
      <aside
        ref={panelRef}
        id="target-radar-panel"
        aria-label="Probability Engine Target Radar"
        aria-hidden={!isOpen}
        className={`pointer-events-auto absolute left-0 top-14 w-[300px] overflow-hidden rounded-r-2xl border border-l-0 border-slate-700/80 bg-slate-950/95 text-slate-100 shadow-[12px_18px_44px_rgba(2,6,23,0.55)] backdrop-blur-xl transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen ? "translate-x-0 opacity-100" : "-translate-x-full opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em]">
            <Radar size={15} className="text-cyan-300 shrink-0" aria-hidden="true" />
            <span>Target Radar</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
              {snapshot.observerOnly ? "OBSERVER" : "ACTIVE"}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Tutup Target Radar"
              title="Tutup Target Radar (Esc)"
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="space-y-3 p-3.5">
          <section aria-label="Directional bias">
            <div className="mb-1.5 flex items-end justify-between">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Directional Bias</div>
                <div className={`text-lg font-black leading-tight ${biasColor}`}>{snapshot.bias.direction}</div>
              </div>
              <div className="text-right font-mono text-[10px] text-slate-300">
                <div>Bull {snapshot.bias.bullishShare}% / Bear {snapshot.bias.bearishShare}%</div>
                <div className="text-slate-400">Evidence {snapshot.bias.evidenceCoverage}%</div>
              </div>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-slate-800">
              <div className="bg-sky-400 transition-[width]" style={{ width: `${snapshot.bias.bullishShare}%` }} />
              <div className="bg-fuchsia-400 transition-[width]" style={{ width: `${snapshot.bias.bearishShare}%` }} />
            </div>
          </section>

          <section aria-label="Target probability queue">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Target Queue</span>
              <span className="font-mono text-[10px] text-slate-400">{snapshot.timeframe} · ATR {snapshot.atr.toFixed(2)}</span>
            </div>
            <div className="space-y-1.5">
              {snapshot.targets.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-[11px] text-slate-400">
                  Belum ada magnet fresh yang searah bias.
                </div>
              ) : snapshot.targets.slice(0, 3).map((target, index) => (
                <div key={target.id} className="grid grid-cols-[18px_1fr_auto] items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/75 px-2.5 py-2">
                  <span className="font-mono text-[10px] font-black text-slate-400">{index + 1}</span>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-bold text-slate-100">{target.label}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {target.price.toFixed(2)} · {target.distanceAtr.toFixed(2)} x ATR
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-[11px] font-black text-cyan-300">
                      {target.sampleSufficient ? `${target.targetProbability}%` : "N/A"}
                    </div>
                    <div className="text-[10px] text-rose-300">SL {target.sampleSufficient ? `${target.stopProbability}%` : "N/A"}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-2 text-[10px] leading-relaxed text-slate-300">
            {snapshot.trailingStop ? <Shield size={12} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" /> : <Target size={12} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />}
            <span>
              {snapshot.trailingStop
                ? `${snapshot.trailingStop.action}: SL ${snapshot.trailingStop.recommendedStop.toFixed(2)}. ${snapshot.trailingStop.reason}`
                : snapshot.modelStatus === "EMPIRICAL"
                  ? "Probability berasal dari barrier hit-rate historis sebelum playhead."
                  : "Sampel historis belum cukup; probability tidak ditampilkan."}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}

