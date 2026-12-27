// Floating Position Planner toolbar, HUD card, chart drag overlays, and Cut-to-Bar overlay
// (moved verbatim from replay.tsx). Presentational only: all state and handlers live in ReplayTrades.
import {
  memo,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MouseEvent,
  type SetStateAction,
} from "react";
import {
  ChevronRight,
  Clock3,
  GripVertical,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Move,
  Scissors,
  Shield,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReplayCandle, StrategyParams } from "../../replay-engine";
import type { PositionPlanner } from "../types";

export type PlannerTool = "none" | "long" | "short";
export type PlannerDragTarget = "none" | "tp" | "sl" | "entry" | "width" | "move";

export interface PositionPlannerOverlayProps {
  plannerTool: PlannerTool;
  setPlannerTool: Dispatch<SetStateAction<PlannerTool>>;
  selectedRrRatio: number;
  setSelectedRrRatio: Dispatch<SetStateAction<number>>;
  activePlanner: PositionPlanner | null;
  setActivePlanner: Dispatch<SetStateAction<PositionPlanner | null>>;
  isCutMode: boolean;
  setIsCutMode: Dispatch<SetStateAction<boolean>>;
  cutHoverInfo: { x: number; time: number; index: number; formattedTime: string } | null;
  toolbarPos: { x: number; y: number };
  hudCardPos: { x: number; y: number };
  isHudMinimized: boolean;
  setIsHudMinimized: Dispatch<SetStateAction<boolean>>;
  plannerEntryInput: string;
  setPlannerEntryInput: Dispatch<SetStateAction<string>>;
  plannerTpInput: string;
  setPlannerTpInput: Dispatch<SetStateAction<string>>;
  plannerSlInput: string;
  setPlannerSlInput: Dispatch<SetStateAction<string>>;
  plannerLotInput: string;
  setPlannerLotInput: Dispatch<SetStateAction<string>>;
  plannerRiskInput: string;
  setPlannerRiskInput: Dispatch<SetStateAction<string>>;
  strategyParams: StrategyParams;
  dragMode: PlannerDragTarget;
  hoveredDragTarget: PlannerDragTarget;
  currentCandle: ReplayCandle | undefined;
  handleToolbarMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  handleHudMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  updatePlannerEntry: (newEntry: number) => void;
  updatePlannerTPPrice: (newTP: number) => void;
  updatePlannerSLPrice: (newSL: number) => void;
  adjustPlannerTPDistance: (deltaUsd: number) => void;
  adjustPlannerSLDistance: (deltaUsd: number) => void;
  updatePlannerLot: (lot: number) => void;
  updatePlannerRiskAmount: (riskUsd: number) => void;
  snapPlannerStructure: () => void;
  togglePlannerType: () => void;
  positionManagementMode: "original" | "three-brain" | "liquidity";
  setPositionManagementMode: Dispatch<SetStateAction<"original" | "three-brain" | "liquidity">>;
}

export const PositionPlannerOverlay = memo(function PositionPlannerOverlay({
  plannerTool,
  setPlannerTool,
  selectedRrRatio,
  setSelectedRrRatio,
  activePlanner,
  setActivePlanner,
  isCutMode,
  setIsCutMode,
  cutHoverInfo,
  hudCardPos,
  isHudMinimized,
  setIsHudMinimized,
  plannerEntryInput,
  setPlannerEntryInput,
  plannerTpInput,
  setPlannerTpInput,
  plannerSlInput,
  setPlannerSlInput,
  plannerLotInput,
  setPlannerLotInput,
  plannerRiskInput,
  setPlannerRiskInput,
  strategyParams,
  dragMode,
  hoveredDragTarget,
  currentCandle,
  handleHudMouseDown,
  updatePlannerEntry,
  updatePlannerTPPrice,
  updatePlannerSLPrice,
  adjustPlannerTPDistance,
  adjustPlannerSLDistance,
  updatePlannerLot,
  updatePlannerRiskAmount,
  snapPlannerStructure,
  togglePlannerType,
  positionManagementMode,
  setPositionManagementMode,
}: PositionPlannerOverlayProps) {
  const [isToolbarOpen, setIsToolbarOpen] = useState(false);
  const [isModeOpen, setIsModeOpen] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isToolbarOpen && !isModeOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsToolbarOpen(false);
        setIsModeOpen(false);
      }
    };

    const handlePointerDown = (e: globalThis.MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setIsToolbarOpen(false);
        setIsModeOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [isToolbarOpen, isModeOpen]);

  const activeModeMeta =
    positionManagementMode === "three-brain"
      ? { label: "3-Brain", dot: "bg-violet-500", ring: "ring-violet-400/70" }
      : positionManagementMode === "liquidity"
        ? { label: "Liquidity", dot: "bg-cyan-500", ring: "ring-cyan-400/70" }
        : { label: "Original", dot: "bg-slate-800", ring: "ring-slate-500/70" };

  const activeToolDot =
    plannerTool === "long"
      ? "bg-emerald-500"
      : plannerTool === "short"
        ? "bg-rose-500"
        : isCutMode
          ? "bg-amber-500"
          : "bg-cyan-500";

  return (
    <>
          {/* Left-edge docked Long / Short / Jump Bar / RR toolbar */}
          <div
            ref={toolbarRef}
            className={cn(
              "pointer-events-none absolute inset-y-0 left-0 z-20",
              isToolbarOpen || isModeOpen ? "w-max max-w-[calc(100%-8px)] overflow-visible" : "w-[110px] overflow-visible"
            )}
          >
            {/* Docked trigger tab (below Target Radar tab) */}
            <button
              type="button"
              onClick={() => {
                setIsModeOpen(false);
                setIsToolbarOpen(true);
              }}
              aria-expanded={isToolbarOpen}
              aria-controls="replay-tools-panel"
              aria-label="Buka Position Tools"
              title="Buka Long / Short / Jump Bar / RR"
              style={{ top: "var(--radar-next-top, 64px)" }}
              className={cn(
                "pointer-events-auto absolute left-0 flex flex-col items-center gap-2 rounded-r-xl border border-l-0 border-blue-300/80 bg-white/95 px-2 py-3 text-slate-700 shadow-[6px_12px_28px_rgba(15,23,42,0.16)] backdrop-blur-md transition-[top,transform,opacity,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-cyan-500/60 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer",
                isToolbarOpen ? "-translate-x-full opacity-0 pointer-events-none" : "translate-x-0 opacity-100"
              )}
            >
              <SlidersHorizontal size={15} className="text-cyan-600 shrink-0" aria-hidden="true" />
              <span className={cn("h-1.5 w-1.5 rounded-full", activeToolDot)} aria-hidden="true" />
              <span
                className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-700 select-none"
                style={{ writingMode: "vertical-rl" }}
              >
                Tools
              </span>
              <ChevronRight size={12} className="text-slate-400 shrink-0" aria-hidden="true" />
            </button>

            {/* Quick Mode trigger + 3-branch radial bubbles beside Tools tab */}
            <div
              style={{ top: "calc(var(--radar-next-top, 64px) + 34px)" }}
              className={cn(
                "pointer-events-none absolute left-[46px] flex items-center transition-[top,opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                isToolbarOpen ? "opacity-0 -translate-x-4 pointer-events-none" : "opacity-100 translate-x-0"
              )}
            >
              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => setIsModeOpen((open) => !open)}
                  aria-expanded={isModeOpen}
                  aria-label={`Mode saat ini: ${activeModeMeta.label}. Klik untuk pilih mode`}
                  title={`Mode: ${activeModeMeta.label}`}
                  className={cn(
                    "pointer-events-auto flex items-center gap-1.5 rounded-full border border-blue-300/80 bg-white/95 px-2.5 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-700 shadow-[6px_12px_28px_rgba(15,23,42,0.16)] backdrop-blur-md transition-all hover:border-cyan-500/60 hover:bg-white cursor-pointer",
                    isModeOpen && `ring-2 ${activeModeMeta.ring}`
                  )}
                >
                  <Layers size={13} className="text-slate-700 shrink-0" aria-hidden="true" />
                  <span className={cn("h-2 w-2 rounded-full shrink-0", activeModeMeta.dot)} aria-hidden="true" />
                  <span>Mode</span>
                </button>

                {/* 3-branch connector lines */}
                <svg
                  width="64"
                  height="112"
                  viewBox="0 0 64 112"
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute left-full -top-[39px] transition-opacity duration-200",
                    isModeOpen ? "opacity-100" : "opacity-0"
                  )}
                >
                  <path d="M 0 56 C 24 56, 20 14, 52 14" fill="none" stroke="rgb(100 116 139 / 0.55)" strokeWidth="1.5" />
                  <path d="M 0 56 L 56 56" fill="none" stroke="rgb(100 116 139 / 0.55)" strokeWidth="1.5" />
                  <path d="M 0 56 C 24 56, 20 98, 52 98" fill="none" stroke="rgb(100 116 139 / 0.55)" strokeWidth="1.5" />
                </svg>

                {/* 3 Mode Bubbles */}
                {[
                  {
                    id: "original" as const,
                    label: "Original",
                    posClass: "-top-[38px] left-[calc(100%+48px)]",
                    activeClass: "bg-slate-900 text-white border-slate-900 shadow-slate-900/35",
                    idleClass: "bg-white/95 text-slate-700 border-slate-300 hover:bg-slate-100",
                    dot: "bg-slate-400",
                  },
                  {
                    id: "three-brain" as const,
                    label: "Three-Brain",
                    posClass: "top-[2px] left-[calc(100%+56px)]",
                    activeClass: "bg-violet-600 text-white border-violet-600 shadow-violet-600/35",
                    idleClass: "bg-white/95 text-violet-700 border-violet-300 hover:bg-violet-50",
                    dot: "bg-violet-500",
                  },
                  {
                    id: "liquidity" as const,
                    label: "Liquidity",
                    posClass: "top-[42px] left-[calc(100%+48px)]",
                    activeClass: "bg-cyan-600 text-white border-cyan-600 shadow-cyan-600/35",
                    idleClass: "bg-white/95 text-cyan-700 border-cyan-300 hover:bg-cyan-50",
                    dot: "bg-cyan-500",
                  },
                ].map((m) => {
                  const isActive = positionManagementMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setPositionManagementMode(m.id);
                        setIsModeOpen(false);
                      }}
                      className={cn(
                        "absolute flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11px] font-bold shadow-lg backdrop-blur-md transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer",
                        m.posClass,
                        isActive ? m.activeClass : m.idleClass,
                        isModeOpen
                          ? "pointer-events-auto scale-100 opacity-100"
                          : "pointer-events-none scale-75 -translate-x-4 opacity-0"
                      )}
                    >
                      <span
                        className={cn("h-2 w-2 rounded-full shrink-0", isActive ? "bg-white" : m.dot)}
                        aria-hidden="true"
                      />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Slide-out toolbar pill */}
            <div
              id="replay-tools-panel"
              aria-label="Position planner toolbar"
              aria-hidden={!isToolbarOpen}
              style={{ top: "var(--radar-next-top, 64px)" }}
              className={cn(
                "pointer-events-auto absolute left-0 flex items-center gap-1.5 rounded-r-xl border border-l-0 border-blue-300/75 bg-white/95 px-2.5 py-1.5 backdrop-blur-xl shadow-[10px_14px_36px_rgba(15,23,42,0.2)] select-none transition-[top,transform,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]",
                isToolbarOpen ? "translate-x-0 opacity-100" : "-translate-x-full opacity-0 pointer-events-none"
              )}
            >
              {/* Long Tool Button */}
              <button
                type="button"
                id="btn-long-tool"
                onClick={() => {
                  setPlannerTool((prev) => (prev === "long" ? "none" : "long"));
                  if (isCutMode) setIsCutMode(false);
                }}
                title="Long Position Tool (Klik pada chart untuk meletakkan posisi Buy)"
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer",
                  plannerTool === "long"
                    ? "bg-emerald-500 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.5)] border border-emerald-400"
                    : "text-emerald-600 hover:bg-emerald-500/15 border border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50"
                )}
              >
                <TrendingUp size={14} className={plannerTool === "long" ? "text-slate-950 stroke-[2.5]" : "text-emerald-600"} />
                <span>Long</span>
              </button>

              {/* Short Tool Button */}
              <button
                type="button"
                id="btn-short-tool"
                onClick={() => {
                  setPlannerTool((prev) => (prev === "short" ? "none" : "short"));
                  if (isCutMode) setIsCutMode(false);
                }}
                title="Short Position Tool (Klik pada chart untuk meletakkan posisi Sell)"
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer",
                  plannerTool === "short"
                    ? "bg-rose-500 text-slate-950 shadow-[0_0_16px_rgba(244,63,94,0.5)] border border-rose-400"
                    : "text-rose-600 hover:bg-rose-500/15 border border-rose-500/30 bg-rose-500/5 hover:border-rose-500/50"
                )}
              >
                <TrendingDown size={14} className={plannerTool === "short" ? "text-slate-950 stroke-[2.5]" : "text-rose-600"} />
                <span>Short</span>
              </button>

              {/* Jump to Bar (TradingView Bar Replay ) */}
              <button
                type="button"
                id="btn-cut-tool"
                onClick={() => {
                  setIsCutMode((prev) => !prev);
                  if (plannerTool !== "none") setPlannerTool("none");
                }}
                title="Jump to Bar (TradingView ) - Klik candle di chart untuk memotong & melompat ke waktu tersebut"
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer",
                  isCutMode
                    ? "bg-amber-500 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.6)] border border-amber-400 animate-pulse"
                    : "text-amber-600 hover:bg-amber-500/15 border border-amber-500/30 bg-amber-500/5 hover:border-amber-500/50"
                )}
              >
                <Scissors size={14} className={isCutMode ? "text-slate-950 stroke-[2.5]" : "text-amber-600"} />
                <span>Jump Bar</span>
              </button>

              {/* Divider */}
              <div className="h-4 w-px bg-slate-300" />

              {/* Target RR Selector */}
              <div className="flex items-center gap-1 text-[11px] font-mono text-slate-600">
                <span className="text-[10px] text-slate-500 uppercase font-semibold">RR</span>
                {[1.0, 1.5, 2.0, 3.0].map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => {
                      setSelectedRrRatio(ratio);
                      if (activePlanner) {
                        const slDist = Math.abs(activePlanner.entryPrice - activePlanner.slPrice);
                        const newTpPrice =
                          activePlanner.type === "long"
                            ? activePlanner.entryPrice + slDist * ratio
                            : activePlanner.entryPrice - slDist * ratio;
                        setActivePlanner((prev) =>
                          prev ? { ...prev, riskRewardRatio: ratio, tpPrice: newTpPrice } : null
                        );
                      }
                    }}
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-bold transition-all cursor-pointer",
                      selectedRrRatio === ratio
                        ? "bg-cyan-400 text-slate-950 shadow-[0_0_10px_rgba(6,182,212,0.4)]"
                        : "text-slate-600 hover:bg-[#BFDBFE] hover:text-slate-800 border border-transparent hover:border-blue-300"
                    )}
                  >
                    1:{ratio}
                  </button>
                ))}
              </div>

              {/* Clear active planner button */}
              {(activePlanner || plannerTool !== "none") && (
                <>
                  <div className="h-4 w-px bg-slate-300" />
                  <button
                    type="button"
                    id="btn-clear-planner"
                    onClick={() => {
                      setActivePlanner(null);
                      setPlannerTool("none");
                    }}
                    title="Hapus Position Tool"
                    className="flex items-center justify-center rounded-lg px-1.5 py-1 text-[10px] font-bold whitespace-nowrap shrink-0 text-rose-500 hover:bg-rose-500/15 hover:text-rose-600 transition-all cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              )}

              {/* Close / Dock button */}
              <div className="h-4 w-px bg-slate-300" />
              <button
                type="button"
                onClick={() => setIsToolbarOpen(false)}
                aria-label="Tutup Position Tools"
                title="Tutup Tools (Esc)"
                className="flex items-center justify-center rounded-lg p-1 text-slate-500 hover:bg-slate-200/80 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 transition-colors cursor-pointer"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* â”€â”€ Position Planner Adaptive & Customizable Control HUD Card â”€â”€ */}
          {activePlanner && (
            <div
              style={{ left: hudCardPos.x, top: hudCardPos.y }}
              className="absolute z-20 w-[380px] rounded-2xl border border-blue-300/75 bg-gradient-to-b from-slate-900/95 via-slate-950/90 to-slate-900/95 p-4 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.1)] font-mono text-xs text-slate-800 select-none hover:border-cyan-500/40 transition-all"
            >
              {/* Header: Grip Handle, Type Toggle, Snap Structure, Minimize, Close */}
              <div className="flex items-center justify-between border-b border-blue-200/80 pb-2.5">
                <div className="flex items-center gap-2">
                  <div
                    onMouseDown={handleHudMouseDown}
                    title="Klik & tahan untuk memindahkan kartu"
                    className="flex items-center justify-center p-1 text-slate-500 hover:text-cyan-400 cursor-grab active:cursor-grabbing rounded hover:bg-[#BFDBFE]/70 transition-colors"
                  >
                    <GripVertical size={14} />
                  </div>

                  <button
                    type="button"
                    onClick={togglePlannerType}
                    title="Klik untuk ubah arah Long â†” Short"
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase transition-all cursor-pointer",
                      activePlanner.type === "long"
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.15)]"
                        : "bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 shadow-[0_0_12px_rgba(244,63,94,0.15)]"
                    )}
                  >
                    {activePlanner.type === "long" ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                    <span>{activePlanner.type === "long" ? "Long" : "Short"}</span>
                    <span className="text-[9px] opacity-60">â‡„</span>
                  </button>

                  <button
                    type="button"
                    onClick={snapPlannerStructure}
                    title="Snap SL otomatis ke Swing High (Short) / Swing Low (Long)"
                    className="flex items-center gap-1 rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/10 px-2 py-1 text-[10px] font-bold text-fuchsia-300 hover:bg-fuchsia-500/20 hover:border-fuchsia-500/50 transition-all cursor-pointer shadow-[0_0_10px_rgba(217,70,239,0.15)]"
                  >
                    <Target size={12} />
                    <span>Snap HH/LL</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-300 border border-cyan-500/25">
                    RR 1:{activePlanner.riskRewardRatio}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsHudMinimized((prev) => !prev)}
                    className="text-slate-500 hover:text-cyan-300 cursor-pointer p-1 rounded hover:bg-[#BFDBFE] transition-colors"
                    title={isHudMinimized ? "Perbesar Panel" : "Perkecil Panel"}
                  >
                    {isHudMinimized ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePlanner(null)}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer p-1 rounded hover:bg-rose-500/20 transition-colors"
                    title="Tutup Planner"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              {isHudMinimized ? (
                <div className="mt-2 flex items-center justify-between text-[11px] font-bold">
                  <span className="text-emerald-400">TP: {activePlanner.tpPrice.toFixed(2)}</span>
                  <span className="text-rose-400">SL: {activePlanner.slPrice.toFixed(2)}</span>
                  <span className="text-cyan-300">
                    +$
                    {(
                      Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) *
                      (activePlanner.lotSize || 0.05) *
                      100
                    ).toFixed(2)}
                  </span>
                </div>
              ) : (
                <>

              {/* Entry Price Row */}
              <div className="mt-3 flex items-center justify-between gap-3 bg-[#F0F6FF]/80 rounded-lg p-2 border border-blue-200/80">
                <span className="text-[10px] font-semibold text-slate-500 uppercase">Entry Price</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    data-planner-input="entry"
                    aria-label="Entry Price"
                    value={plannerEntryInput}
                    onChange={(e) => {
                      setPlannerEntryInput(e.target.value);
                      const val = parseFloat(e.target.value.replace(",", "."));
                      if (!isNaN(val) && val > 0) updatePlannerEntry(val);
                    }}
                    onBlur={() => {
                      if (!plannerEntryInput || isNaN(parseFloat(plannerEntryInput.replace(",", ".")))) {
                        setPlannerEntryInput(activePlanner.entryPrice.toFixed(2));
                      } else {
                        const val = parseFloat(plannerEntryInput.replace(",", "."));
                        setPlannerEntryInput(val.toFixed(2));
                        updatePlannerEntry(val);
                      }
                    }}
                    className="h-6 w-24 rounded border border-blue-300 bg-white px-1.5 text-right font-mono text-xs font-bold text-slate-900 outline-none focus:border-cyan-500"
                  />
                  {currentCandle && (
                    <button
                      type="button"
                      onClick={() => updatePlannerEntry(currentCandle.close)}
                      title="Set Entry ke harga candle replay saat ini"
                      className="rounded border border-blue-300 bg-[#BFDBFE] px-1.5 py-0.5 text-[9px] font-bold text-cyan-400 hover:bg-slate-700 cursor-pointer"
                    >
                      <MapPin size={9} className="inline mr-0.5 -mt-px" aria-hidden="true" />Candle
                    </button>
                  )}
                </div>
              </div>

              {/* Target (TP) Section */}
              <div className="mt-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/25 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-emerald-400">Target (Take Profit)</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => adjustPlannerTPDistance(-10)}
                      title="Kurangi TP $10"
                      className="rounded bg-emerald-900/40 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 hover:bg-emerald-800/50 cursor-pointer"
                    >
                      -$10
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustPlannerTPDistance(10)}
                      title="Tambah TP $10"
                      className="rounded bg-emerald-900/40 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 hover:bg-emerald-800/50 cursor-pointer"
                    >
                      +$10
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <div>
                    <input
                      type="text"
                      inputMode="decimal"
                      data-planner-input="tp"
                      aria-label="TP Price"
                      value={plannerTpInput}
                      onChange={(e) => {
                        setPlannerTpInput(e.target.value);
                        const val = parseFloat(e.target.value.replace(",", "."));
                        if (!isNaN(val) && val > 0) updatePlannerTPPrice(val);
                      }}
                      onBlur={() => {
                        if (!plannerTpInput || isNaN(parseFloat(plannerTpInput.replace(",", ".")))) {
                          setPlannerTpInput(activePlanner.tpPrice.toFixed(2));
                        } else {
                          const val = parseFloat(plannerTpInput.replace(",", "."));
                          setPlannerTpInput(val.toFixed(2));
                          updatePlannerTPPrice(val);
                        }
                      }}
                      className="h-6 w-24 rounded border border-emerald-500/40 bg-white px-1.5 text-left font-mono text-xs font-bold text-emerald-300 outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="text-right text-[10px] text-emerald-400/90 font-medium">
                    +{(Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) * 10).toFixed(1)} Pips (
                    +{(Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) * 100).toFixed(0)} pts)
                  </div>
                </div>

                {/* RR Quick Pills */}
                <div className="mt-2 flex items-center gap-1">
                  <span className="text-[9px] text-slate-500 font-semibold mr-1">R:R</span>
                  {[1.0, 1.5, 2.0, 2.5, 3.0, 4.0].map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => {
                        const slDist = Math.abs(activePlanner.entryPrice - activePlanner.slPrice);
                        const newTP =
                          activePlanner.type === "long"
                            ? activePlanner.entryPrice + slDist * ratio
                            : activePlanner.entryPrice - slDist * ratio;
                        setActivePlanner((prev) =>
                          prev ? { ...prev, riskRewardRatio: ratio, tpPrice: newTP } : null
                        );
                      }}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[9px] font-bold transition-all cursor-pointer",
                        Math.abs(activePlanner.riskRewardRatio - ratio) < 0.05
                          ? "bg-emerald-400 text-slate-950 shadow-sm"
                          : "bg-white/85 text-slate-500 hover:bg-emerald-500/20 hover:text-emerald-300"
                      )}
                    >
                      1:{ratio}
                    </button>
                  ))}
                </div>

                <div className="mt-1.5 text-[10px] font-bold text-emerald-300">
                  Est. Profit: +$
                  {(
                    Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) *
                    (activePlanner.lotSize || 0.05) *
                    100
                  ).toFixed(2)}{" "}
                  <span className="text-emerald-500/70 font-normal">
                    (+
                    {(
                      ((Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) *
                        (activePlanner.lotSize || 0.05) *
                        100) /
                        (strategyParams.initial_balance || 1000)) *
                      100
                    ).toFixed(1)}
                    % modal)
                  </span>
                </div>
              </div>

              {/* Stop Loss (SL) Section */}
              <div className="mt-2.5 rounded-lg bg-rose-950/20 border border-rose-500/25 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-rose-400">Stop Loss (SL)</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => adjustPlannerSLDistance(-5)}
                      title="Rapatkan SL $5"
                      className="rounded bg-rose-900/40 border border-rose-500/30 px-1.5 py-0.5 text-[9px] font-bold text-rose-300 hover:bg-rose-800/50 cursor-pointer"
                    >
                      -$5
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustPlannerSLDistance(5)}
                      title="Lebarkan SL $5"
                      className="rounded bg-rose-900/40 border border-rose-500/30 px-1.5 py-0.5 text-[9px] font-bold text-rose-300 hover:bg-rose-800/50 cursor-pointer"
                    >
                      +$5
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustPlannerSLDistance(10)}
                      title="Lebarkan SL $10"
                      className="rounded bg-rose-900/40 border border-rose-500/30 px-1.5 py-0.5 text-[9px] font-bold text-rose-300 hover:bg-rose-800/50 cursor-pointer"
                    >
                      +$10
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <div>
                    <input
                      type="text"
                      inputMode="decimal"
                      data-planner-input="sl"
                      aria-label="SL Price"
                      value={plannerSlInput}
                      onChange={(e) => {
                        setPlannerSlInput(e.target.value);
                        const val = parseFloat(e.target.value.replace(",", "."));
                        if (!isNaN(val) && val > 0) updatePlannerSLPrice(val);
                      }}
                      onBlur={() => {
                        if (!plannerSlInput || isNaN(parseFloat(plannerSlInput.replace(",", ".")))) {
                          setPlannerSlInput(activePlanner.slPrice.toFixed(2));
                        } else {
                          const val = parseFloat(plannerSlInput.replace(",", "."));
                          setPlannerSlInput(val.toFixed(2));
                          updatePlannerSLPrice(val);
                        }
                      }}
                      className="h-6 w-24 rounded border border-rose-500/40 bg-white px-1.5 text-left font-mono text-xs font-bold text-rose-300 outline-none focus:border-rose-400"
                    />
                  </div>
                  <div className="text-right text-[10px] text-rose-400/90 font-medium">
                    -{(Math.abs(activePlanner.entryPrice - activePlanner.slPrice) * 10).toFixed(1)} Pips (
                    -{(Math.abs(activePlanner.entryPrice - activePlanner.slPrice) * 100).toFixed(0)} pts)
                  </div>
                </div>

                <div className="mt-1.5 text-[10px] font-bold text-rose-300">
                  Risk Loss: -$
                  {(
                    Math.abs(activePlanner.entryPrice - activePlanner.slPrice) *
                    (activePlanner.lotSize || 0.05) *
                    100
                  ).toFixed(2)}{" "}
                  <span className="text-rose-500/70 font-normal">
                    (-
                    {(
                      ((Math.abs(activePlanner.entryPrice - activePlanner.slPrice) *
                        (activePlanner.lotSize || 0.05) *
                        100) /
                        (strategyParams.initial_balance || 1000)) *
                      100
                    ).toFixed(1)}
                    % modal)
                  </span>
                </div>
              </div>

              {/* Lot & Risk Management Footer */}
              <div className="mt-3 border-t border-blue-200/80 pt-2.5">
                <div className="flex items-center justify-between text-[10px]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-semibold">Mode:</span>
                    <button
                      type="button"
                      onClick={() => setActivePlanner((prev) => (prev ? { ...prev, isAutoRisk: false } : null))}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[9px] font-bold transition-all cursor-pointer",
                        !activePlanner.isAutoRisk
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                          : "text-slate-500 hover:text-slate-600"
                      )}
                    >
                      Fixed Lot
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePlannerRiskAmount(activePlanner.riskAmountUsd || 100)}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[9px] font-bold transition-all cursor-pointer",
                        activePlanner.isAutoRisk
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                          : "text-slate-500 hover:text-slate-600"
                      )}
                    >
                      Auto Risk ($)
                    </button>
                  </div>

                  {!activePlanner.isAutoRisk ? (
                    <div className="flex items-center gap-1">
                      <span className="text-slate-500">Lot:</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        data-planner-input="lot"
                        aria-label="Planner Lot Size"
                        value={plannerLotInput}
                        onChange={(e) => {
                          setPlannerLotInput(e.target.value);
                          const val = parseFloat(e.target.value.replace(",", "."));
                          if (!isNaN(val) && val > 0) updatePlannerLot(val);
                        }}
                        onBlur={() => {
                          if (!plannerLotInput || isNaN(parseFloat(plannerLotInput.replace(",", ".")))) {
                            setPlannerLotInput(activePlanner.lotSize.toFixed(2));
                          } else {
                            const val = parseFloat(plannerLotInput.replace(",", "."));
                            setPlannerLotInput(val.toFixed(2));
                            updatePlannerLot(val);
                          }
                        }}
                        className="h-5 w-14 rounded border border-blue-300 bg-[#DBEAFE] px-1 text-center font-mono text-[10px] font-bold text-cyan-300 outline-none focus:border-cyan-500"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <span className="text-slate-500">Risk $:</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        data-planner-input="risk"
                        aria-label="Planner Risk USD"
                        value={plannerRiskInput}
                        onChange={(e) => {
                          setPlannerRiskInput(e.target.value);
                          const val = Number(e.target.value.replace(/\D/g, ""));
                          if (Number.isFinite(val) && val > 0) updatePlannerRiskAmount(val);
                        }}
                        onBlur={() => {
                          if (!plannerRiskInput || isNaN(Number(plannerRiskInput.replace(/\D/g, "")))) {
                            setPlannerRiskInput(String(activePlanner.riskAmountUsd || 100));
                          } else {
                            const val = Math.max(1, Number(plannerRiskInput.replace(/\D/g, "")));
                            setPlannerRiskInput(String(val));
                            updatePlannerRiskAmount(val);
                          }
                        }}
                        className="h-5 w-14 rounded border border-cyan-500/50 bg-[#DBEAFE] px-1 text-center font-mono text-[10px] font-bold text-cyan-300 outline-none focus:border-cyan-400"
                      />
                      <span className="text-[9px] text-cyan-400 font-bold">({activePlanner.lotSize.toFixed(2)}L)</span>
                    </div>
                  )}
                </div>
              </div>
                </>
              )}
            </div>
          )}

          {/* Top Center Non-Obstructive Live HUD Indicator */}
          {(dragMode !== "none" || hoveredDragTarget !== "none") && activePlanner && (
            <div
              className="pointer-events-none absolute top-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-white/95 px-4 py-1.5 font-mono text-xs font-bold shadow-[0_8px_30px_rgba(0,0,0,0.6)] border border-blue-300/80 backdrop-blur-md transition-all select-none animate-in fade-in zoom-in-95"
            >
              {dragMode === "tp" || hoveredDragTarget === "tp" ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-emerald-400">
                    <Target size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" /><span>Target TP:</span>
                    <span className="text-white font-bold">{activePlanner.tpPrice.toFixed(2)}</span>
                    <span className="text-emerald-400/80 font-normal text-[11px]">
                      (+{(Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) * 10).toFixed(1)} pips)
                    </span>
                  </div>
                  <div className="h-3.5 w-px bg-slate-700" />
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-emerald-300">
                      Est. Profit: +$
                      {(
                        Math.abs(activePlanner.tpPrice - activePlanner.entryPrice) *
                        (activePlanner.lotSize || 0.05) *
                        100
                      ).toFixed(2)}
                    </span>
                    <span className="text-cyan-300">RR 1:{activePlanner.riskRewardRatio}</span>
                    <span className="text-slate-500">({activePlanner.lotSize.toFixed(2)} Lot)</span>
                  </div>
                </div>
              ) : dragMode === "sl" || hoveredDragTarget === "sl" ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-rose-400">
                    <Shield size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" /><span>Stop Loss:</span>
                    <span className="text-white font-bold">{activePlanner.slPrice.toFixed(2)}</span>
                    <span className="text-rose-400/80 font-normal text-[11px]">
                      (-{(Math.abs(activePlanner.entryPrice - activePlanner.slPrice) * 10).toFixed(1)} pips)
                    </span>
                  </div>
                  <div className="h-3.5 w-px bg-slate-700" />
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-rose-300">
                      Max Risk: -$
                      {(
                        Math.abs(activePlanner.entryPrice - activePlanner.slPrice) *
                        (activePlanner.lotSize || 0.05) *
                        100
                      ).toFixed(2)}
                    </span>
                    <span className="text-cyan-300">RR 1:{activePlanner.riskRewardRatio}</span>
                    <span className="text-slate-500">({activePlanner.lotSize.toFixed(2)} Lot)</span>
                  </div>
                </div>
              ) : dragMode === "width" || hoveredDragTarget === "width" ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-violet-400">
                    <Clock3 size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" /><span>Lebar Waktu:</span>
                    <span className="text-white font-bold">{activePlanner.durationBars || 15} Candle M15</span>
                  </div>
                  <div className="h-3.5 w-px bg-slate-700" />
                  <div className="text-[11px] text-slate-600 font-normal">
                    Durasi: {Math.floor(((activePlanner.durationBars || 15) * 15) / 60) > 0 ? `${Math.floor(((activePlanner.durationBars || 15) * 15) / 60)} Jam ` : ""}
                    {((activePlanner.durationBars || 15) * 15) % 60} Menit (Tarik ↔ untuk perlebar)
                  </div>
                </div>
              ) : dragMode === "move" || hoveredDragTarget === "move" ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-cyan-400">
                    <Move size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" /><span>Pindah Posisi Bebas:</span>
                    <span className="text-white font-bold">${activePlanner.entryPrice.toFixed(2)}</span>
                  </div>
                  <div className="h-3.5 w-px bg-slate-700" />
                  <div className="text-[11px] text-slate-600 font-normal">
                    Tarik bebas ke Atas/Bawah (Harga) & Kiri/Kanan (Waktu Candle)
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-cyan-400">
                  <span className="text-xs"><MapPin size={11} className="inline mr-0.5 -mt-px" aria-hidden="true" />Entry Level:</span>
                  <span className="text-white font-bold">{activePlanner.entryPrice.toFixed(2)}</span>
                </div>
              )}
            </div>
          )}

          {/* ── TradingView-Style Jump / Cut Line Overlay (✂️ Bar Replay) ── */}
          {isCutMode && cutHoverInfo && (
            <div className="pointer-events-none absolute inset-x-4 top-3 bottom-0 z-30 overflow-hidden select-none">
              {/* Vertical Cut Dotted Line */}
              <div
                className="absolute top-0 bottom-0 w-0 border-l-2 border-dashed border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.7)]"
                style={{ left: `${cutHoverInfo.x}px` }}
              >
                {/* Top Floating Badge with Scissors Icon & Timestamp */}
                <div className="absolute top-4 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 border border-amber-400 text-amber-300 text-xs font-mono font-bold shadow-[0_8px_30px_rgba(0,0,0,0.8)] backdrop-blur-md whitespace-nowrap animate-bounce">
                  <Scissors size={13} className="text-amber-400" />
                  <span>Potong Replay ke: {cutHoverInfo.formattedTime}</span>
                  <span className="text-[10px] text-slate-500 font-normal">
                    (Bar #{cutHoverInfo.index + 1})
                  </span>
                </div>

                {/* Bottom Instruction Pill */}
                <div className="absolute bottom-6 -translate-x-1/2 px-3 py-1 rounded-md bg-amber-950/90 border border-amber-500/80 text-[11px] text-amber-200 font-sans font-semibold shadow-lg whitespace-nowrap">
                  <Scissors size={11} className="inline mr-1 -mt-px" aria-hidden="true" />Klik untuk memotong replay ke titik ini (Esc untuk batal)
                </div>
              </div>
            </div>
          )}
    </>
  );
});
