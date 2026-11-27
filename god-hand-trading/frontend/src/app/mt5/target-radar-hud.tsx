import { useState, useEffect, useRef, useCallback } from "react";
import { GripVertical, Radar, RotateCcw, Shield, Target } from "lucide-react";

import type { ProbabilityEngineSnapshot } from "./probability-engine";

export function TargetRadarHud({ snapshot }: { snapshot: ProbabilityEngineSnapshot }) {
  const bullish = snapshot.bias.direction === "BULLISH";
  const bearish = snapshot.bias.direction === "BEARISH";
  const biasColor = bullish ? "text-sky-300" : bearish ? "text-fuchsia-300" : "text-amber-300";

  // Drag state with localStorage persistence
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("target_radar_hud_pos");
        if (saved) return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to load TargetRadarHud position:", e);
      }
    }
    return { x: 0, y: 0 };
  });

  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number } | null>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only primary mouse button
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: position.x,
      initialY: position.y,
    };
  }, [position]);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const newPos = {
        x: dragRef.current.initialX + dx,
        y: dragRef.current.initialY + dy,
      };
      setPosition(newPos);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      dragRef.current = null;
      setPosition((latestPos) => {
        try {
          localStorage.setItem("target_radar_hud_pos", JSON.stringify(latestPos));
        } catch (e) {
          console.error("Failed to save TargetRadarHud position:", e);
        }
        return latestPos;
      });
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging]);

  const handleResetPosition = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPosition({ x: 0, y: 0 });
    try {
      localStorage.removeItem("target_radar_hud_pos");
    } catch (err) {
      console.error("Failed to clear TargetRadarHud position:", err);
    }
  };

  return (
    <aside
      aria-label="Probability Engine Target Radar"
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
      }}
      className={`pointer-events-auto absolute right-7 top-6 z-20 w-[300px] overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950/90 text-slate-100 shadow-[0_18px_50px_rgba(2,6,23,0.55)] backdrop-blur-xl transition-shadow ${
        isDragging ? "shadow-[0_0_30px_rgba(56,189,248,0.35)] ring-2 ring-cyan-400/60 cursor-grabbing select-none" : ""
      }`}
    >
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={handleResetPosition}
        title="Klik & tahan untuk menggeser kartu, Double-click untuk reset posisi"
        className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5 cursor-grab active:cursor-grabbing select-none bg-slate-900/50 hover:bg-slate-900/80 transition-colors"
      >
        <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.14em]">
          <GripVertical size={14} className="text-slate-500 shrink-0" aria-hidden="true" />
          <Radar size={15} className="text-cyan-300 shrink-0" aria-hidden="true" />
          Target Radar
        </div>
        <div className="flex items-center gap-1.5">
          {(position.x !== 0 || position.y !== 0) && (
            <button
              type="button"
              onClick={handleResetPosition}
              title="Reset Posisi Kartu"
              className="p-1 rounded text-slate-500 hover:text-cyan-300 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw size={11} />
            </button>
          )}
          <span className="rounded-md border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[9px] text-slate-400">
            {snapshot.observerOnly ? "OBSERVER" : "ACTIVE"}
          </span>
        </div>
      </div>

      <div className="space-y-3 p-3.5">
        <section aria-label="Directional bias">
          <div className="mb-1.5 flex items-end justify-between">
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Directional Bias</div>
              <div className={`text-lg font-black ${biasColor}`}>{snapshot.bias.direction}</div>
            </div>
            <div className="text-right font-mono text-[10px] text-slate-400">
              <div>Bull {snapshot.bias.bullishShare}% / Bear {snapshot.bias.bearishShare}%</div>
              <div>Evidence {snapshot.bias.evidenceCoverage}%</div>
            </div>
          </div>
          <div className="flex h-2 overflow-hidden rounded-full bg-slate-800">
            <div className="bg-sky-400 transition-[width]" style={{ width: `${snapshot.bias.bullishShare}%` }} />
            <div className="bg-fuchsia-400 transition-[width]" style={{ width: `${snapshot.bias.bearishShare}%` }} />
          </div>
        </section>

        <section aria-label="Target probability queue">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Target Queue</span>
            <span className="font-mono text-[9px] text-slate-500">{snapshot.timeframe} · ATR {snapshot.atr.toFixed(2)}</span>
          </div>
          <div className="space-y-1.5">
            {snapshot.targets.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-[10px] text-slate-500">
                Belum ada magnet fresh yang searah bias.
              </div>
            ) : snapshot.targets.slice(0, 3).map((target, index) => (
              <div key={target.id} className="grid grid-cols-[18px_1fr_auto] items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/75 px-2.5 py-2">
                <span className="font-mono text-[10px] font-black text-slate-500">{index + 1}</span>
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-bold text-slate-200">{target.label}</div>
                  <div className="font-mono text-[9px] text-slate-500">
                    {target.price.toFixed(2)} · {target.distanceAtr.toFixed(2)} x ATR
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-[11px] font-black text-cyan-300">
                    {target.sampleSufficient ? `${target.targetProbability}%` : "N/A"}
                  </div>
                  <div className="text-[8px] text-rose-300">SL {target.sampleSufficient ? `${target.stopProbability}%` : "N/A"}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-2 text-[9px] leading-relaxed text-slate-400">
          {snapshot.trailingStop ? <Shield size={12} className="mt-0.5 shrink-0 text-amber-300" /> : <Target size={12} className="mt-0.5 shrink-0 text-slate-500" />}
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
  );
}

