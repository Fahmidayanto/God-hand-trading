import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Shield, Target, X } from "lucide-react";
import type { LiquidityTradeSnapshot } from "./liquidity-target-engine.ts";

interface LiquidityEngineHudProps {
  snapshot: LiquidityTradeSnapshot | null;
}

function confidence(value: number | null): string {
  return value === null ? "N/A" : `${value}%`;
}

export function LiquidityEngineHud({ snapshot }: LiquidityEngineHudProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [isOpen]);

  if (!snapshot) return null;
  const targets = snapshot.initialTargets;
  const hitCount = snapshot.initialTargets.filter((target) => target.status === "HIT").length;
  const directionDotColor = snapshot.direction === "BUY" ? "bg-emerald-400" : "bg-rose-400";

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-y-0 right-0 z-20 w-[350px] overflow-hidden">
      {/* Docked right-edge trigger tab (positioned below Target Radar tab) */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-expanded={isOpen}
        aria-controls="liquidity-engine-panel"
        aria-label="Buka Engine Liquidity"
        title="Buka Engine Liquidity"
        className={`pointer-events-auto absolute right-0 top-[216px] flex flex-col items-center gap-2 rounded-l-xl border border-r-0 border-cyan-900/80 bg-slate-950/92 px-2 py-3 text-slate-200 shadow-[-6px_12px_28px_rgba(2,6,23,0.45)] backdrop-blur-md transition-[transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-cyan-400/60 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer ${
          isOpen ? "translate-x-full opacity-0 pointer-events-none" : "translate-x-0 opacity-100"
        }`}
      >
        <Target size={15} className="text-cyan-300 shrink-0" aria-hidden="true" />
        <span className={`h-1.5 w-1.5 rounded-full ${directionDotColor}`} aria-hidden="true" />
        <span
          className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-200 select-none"
          style={{ writingMode: "vertical-rl" }}
        >
          Liquidity
        </span>
        <ChevronLeft size={12} className="text-slate-400 shrink-0" aria-hidden="true" />
      </button>

      {/* Slide-out drawer panel */}
      <aside
        id="liquidity-engine-panel"
        aria-label="Liquidity engine target information"
        aria-hidden={!isOpen}
        className={`pointer-events-auto absolute right-0 top-14 w-[330px] overflow-hidden rounded-l-2xl border border-r-0 border-cyan-900/80 bg-slate-950/95 text-slate-100 shadow-[-12px_18px_44px_rgba(2,6,23,0.55)] backdrop-blur-xl transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen ? "translate-x-0 opacity-100" : "translate-x-full opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Target className="size-4 text-cyan-300 shrink-0" aria-hidden="true" />
            <h3 className="text-xs font-black uppercase tracking-[0.12em]">Engine Liquidity</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-md bg-cyan-950 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
              {snapshot.direction}
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Tutup Engine Liquidity"
              title="Tutup Engine Liquidity (Esc)"
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-3.5">
          <dl className="grid grid-cols-2 gap-2 text-[10px]">
            <div className="rounded-lg bg-slate-900 px-2.5 py-1.5">
              <dt className="text-slate-400">Initial SL</dt>
              <dd className="mt-0.5 font-mono font-bold text-rose-200">{snapshot.initialStop.toFixed(2)}</dd>
            </div>
            <div className="rounded-lg bg-slate-900 px-2.5 py-1.5">
              <dt className="text-slate-400">Target HIT</dt>
              <dd className="mt-0.5 font-mono font-bold text-emerald-200">{hitCount} / {snapshot.initialTargets.length}</dd>
            </div>
          </dl>

          <ol className="mt-3 max-h-52 divide-y divide-slate-800 overflow-y-auto rounded-lg border border-slate-800" aria-label="Initial liquidity targets">
            {targets.length === 0 ? (
              <li className="px-2.5 py-2 text-[11px] text-slate-400">Tidak ada target valid saat entry.</li>
            ) : targets.map((target) => (
              <li key={target.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[10px]"
                title={`TARGET_FIRST ${target.targetFirstCount} | SL_FIRST ${target.stopFirstCount} | NEITHER ${target.neitherCount} | AMBIGUOUS ${target.ambiguousCount}`}>
                <span className="min-w-0 truncate font-semibold text-slate-100">TP{target.ordinal} {target.label}</span>
                <span className="shrink-0 text-right font-mono text-cyan-200">
                  {target.price.toFixed(2)} {confidence(target.entryConfidence)} n={target.sampleCount} {target.status}
                </span>
              </li>
            ))}
          </ol>

          <p className="mt-3 flex gap-1.5 text-[10px] leading-relaxed text-slate-300">
            <Shield className="mt-0.5 size-3 shrink-0 text-amber-300" aria-hidden="true" />
            Target bersifat observasional. Garis HIT tidak menutup posisi; keputusan close manual atau protektif tetap berada pada lifecycle replay.
          </p>
        </div>
      </aside>
    </div>
  );
}

