import { useState, useEffect, useRef, useCallback } from "react";
import { GripVertical, RotateCcw, Shield, Target } from "lucide-react";
import type { LiquidityTradeSnapshot } from "./liquidity-target-engine.ts";

interface LiquidityEngineHudProps {
  snapshot: LiquidityTradeSnapshot | null;
}

function confidence(value: number | null): string {
  return value === null ? "N/A" : `${value}%`;
}

export function LiquidityEngineHud({ snapshot }: LiquidityEngineHudProps) {
  // Drag state with localStorage persistence
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("liquidity_engine_hud_pos");
        if (saved) return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to load LiquidityEngineHud position:", e);
      }
    }
    return { x: 0, y: 0 };
  });

  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number } | null>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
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
          localStorage.setItem("liquidity_engine_hud_pos", JSON.stringify(latestPos));
        } catch (e) {
          console.error("Failed to save LiquidityEngineHud position:", e);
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
      localStorage.removeItem("liquidity_engine_hud_pos");
    } catch (err) {
      console.error("Failed to clear LiquidityEngineHud position:", err);
    }
  };

  if (!snapshot) return null;
  const targets = snapshot.initialTargets;
  const hitCount = snapshot.initialTargets.filter((target) => target.status === "HIT").length;

  return (
    <aside
      aria-label="Liquidity engine target information"
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
      }}
      className={`rounded-lg border border-cyan-900/70 bg-slate-950/90 p-3 text-slate-100 shadow-lg backdrop-blur-xl transition-shadow ${
        isDragging ? "shadow-[0_0_30px_rgba(34,211,238,0.35)] ring-2 ring-cyan-400/60 cursor-grabbing select-none" : ""
      }`}
    >
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={handleResetPosition}
        title="Klik & tahan untuk menggeser kartu, Double-click untuk reset posisi"
        className="flex items-center justify-between gap-3 border-b border-slate-800 pb-2 cursor-grab active:cursor-grabbing select-none hover:bg-slate-900/50 rounded px-1 transition-colors"
      >
        <div className="flex items-center gap-1.5">
          <GripVertical size={14} className="text-slate-500 shrink-0" aria-hidden="true" />
          <Target className="size-4 text-cyan-300 shrink-0" aria-hidden="true" />
          <h3 className="text-xs font-bold">Engine Liquidity</h3>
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
          <span className="rounded bg-cyan-950 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
            {snapshot.direction}
          </span>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-[10px]">
        <div className="rounded bg-slate-900 px-2 py-1.5">
          <dt className="text-slate-400">Initial SL</dt>
          <dd className="mt-0.5 font-mono font-bold text-rose-200">{snapshot.initialStop.toFixed(2)}</dd>
        </div>
        <div className="rounded bg-slate-900 px-2 py-1.5">
          <dt className="text-slate-400">Target HIT</dt>
          <dd className="mt-0.5 font-mono font-bold text-emerald-200">{hitCount} / {snapshot.initialTargets.length}</dd>
        </div>
      </dl>

      <ol className="mt-3 max-h-52 divide-y divide-slate-800 overflow-y-auto rounded border border-slate-800" aria-label="Initial liquidity targets">
        {targets.length === 0 ? (
          <li className="px-2 py-2 text-[10px] text-slate-400">Tidak ada target valid saat entry.</li>
        ) : targets.map((target) => (
          <li key={target.id} className="flex items-center justify-between gap-2 px-2 py-1.5 text-[10px]"
            title={`TARGET_FIRST ${target.targetFirstCount} | SL_FIRST ${target.stopFirstCount} | NEITHER ${target.neitherCount} | AMBIGUOUS ${target.ambiguousCount}`}>
            <span className="min-w-0 truncate font-semibold text-slate-200">TP{target.ordinal} {target.label}</span>
            <span className="shrink-0 text-right font-mono text-cyan-200">
              {target.price.toFixed(2)} {confidence(target.entryConfidence)} n={target.sampleCount} {target.status}
            </span>
          </li>
        ))}
      </ol>

      <p className="mt-3 flex gap-1.5 text-[9px] leading-relaxed text-slate-400">
        <Shield className="mt-0.5 size-3 shrink-0 text-amber-300" aria-hidden="true" />
        Target bersifat observasional. Garis HIT tidak menutup posisi; keputusan close manual atau protektif tetap berada pada lifecycle replay.
      </p>
    </aside>
  );
}

