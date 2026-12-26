import { memo } from "react";
import { motion } from "framer-motion";
import { Settings, Target, Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import { StrategyTooltip } from "./SimulationPrimitives";
import {
  MarketStructure3DVisualizer,
  VetoConsensus3DVisualizer,
} from "./Simulation3DVisualizers";

export interface SimulationStrategyPanelProps {
  isStrategyPanelOpen: boolean;
  onToggleStrategyPanel: () => void;
  allowChochEntry: boolean;
  onToggleChochEntry: () => void;
  allowBosCycle1: boolean;
  onToggleBosCycle1: () => void;
  allowBosCycle2: boolean;
  onToggleBosCycle2: () => void;
  allowBosCycle3Plus: boolean;
  onToggleBosCycle3Plus: () => void;
  force24hClose: boolean;
  onToggleForce24hClose: () => void;
  vetoMode: "hard" | "soft" | "none";
  onChangeVetoMode: (mode: "hard" | "soft" | "none") => void;
}

export const SimulationStrategyPanel = memo(function SimulationStrategyPanel({
  isStrategyPanelOpen,
  onToggleStrategyPanel,
  allowChochEntry,
  onToggleChochEntry,
  allowBosCycle1,
  onToggleBosCycle1,
  allowBosCycle2,
  onToggleBosCycle2,
  allowBosCycle3Plus,
  onToggleBosCycle3Plus,
  force24hClose,
  onToggleForce24hClose,
  vetoMode,
  onChangeVetoMode,
}: SimulationStrategyPanelProps) {
  return (
    <div
      className="rounded-xl p-5 border transition-all duration-300 flex-shrink-0"
      style={{
        background: "rgba(15, 23, 42, 0.45)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderColor: "rgba(255, 255, 255, 0.06)",
        boxShadow: "0 8px 32px 0 rgba(0, 0, 0, 0.37)",
      }}
    >
      <button
        onClick={onToggleStrategyPanel}
        className="w-full flex items-center justify-between text-base font-bold text-slate-900 hover:text-white transition-colors focus:outline-none cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/25">
            <Settings size={14} aria-hidden="true" />
          </span>
          <span>Strategy Settings & Parameters</span>
        </div>
        <span className="text-slate-400 text-xs font-semibold px-2 py-1 rounded bg-[#DBEAFE]/60 border border-blue-200/80">
          {isStrategyPanelOpen ? "Tutup Panel ▲" : "Buka Panel ▼"}
        </span>
      </button>

      {isStrategyPanelOpen && (
        <div className="mt-5 space-y-6">
          {/* Emil Kowalski style overrides block for layout hover glows */}
          <style>{`
            .filter-card {
              transition: border-color 200ms ease-out, background-color 200ms ease-out !important;
            }
            .filter-card:hover {
              border-color: rgba(6, 182, 212, 0.2) !important;
              background-color: rgba(255, 255, 255, 0.03) !important;
            }
            .premium-switch-bullet {
              transition: width 150ms cubic-bezier(0.23, 1, 0.32, 1) !important;
            }
            .premium-switch:active .premium-switch-bullet {
              width: 24px !important;
            }
          `}</style>

          {/* Section C & D Consolidated: Strategy Settings Split Layout */}
          <div className="p-5 rounded-xl bg-[#F0F6FF]/70 border border-blue-200/60">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Left Column: Trend & Cycle Schema Map */}
              <div className="space-y-4">
                <div className="flex items-center gap-1.5 border-b border-blue-200/50 pb-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider select-none inline-flex items-center gap-1"><Target size={11} aria-hidden="true" /> Trend &amp; Cycle Schema Map</span>
                </div>

                <MarketStructure3DVisualizer
                  allowChoch={allowChochEntry}
                  allowBos1={allowBosCycle1}
                  allowBos2={allowBosCycle2}
                  allowBos3Plus={allowBosCycle3Plus}
                />

                {/* Toggle Filters List */}
                <div className="flex flex-col divide-y divide-blue-200/50 text-xs border-t border-blue-200/50">
                  {/* CHoCH Toggle */}
                  <div className="flex items-center justify-between py-3 filter-card px-1">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-slate-800">CHoCH Entries</span>
                      <span className="text-[10px] text-slate-500">Change of Character patterns</span>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      onClick={onToggleChochEntry}
                      className={cn(
                        "w-11 h-6 rounded-full p-[2.5px] focus:outline-none cursor-pointer premium-switch relative flex items-center bg-[#DBEAFE] border transition-colors duration-300",
                        allowChochEntry ? "border-cyan-500/30" : "border-blue-200/70"
                      )}
                    >
                      <motion.div
                        className="absolute inset-0 bg-cyan-500/10 pointer-events-none rounded-full"
                        initial={false}
                        animate={{ opacity: allowChochEntry ? 1 : 0 }}
                        transition={{ duration: 0.25 }}
                      />
                      <motion.div
                        className="w-4 h-4 rounded-full premium-switch-bullet shadow-[0_1.5px_3px_rgba(0,0,0,0.5)]"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                          mass: 0.8,
                        }}
                        animate={{
                          x: allowChochEntry ? 20 : 0,
                          backgroundColor: allowChochEntry ? "#06b6d4" : "#475569",
                          boxShadow: allowChochEntry ? "0 0 8px rgba(6, 182, 212, 0.6)" : "none",
                        }}
                      />
                    </motion.button>
                  </div>

                  {/* Cycle 1 Toggle */}
                  <div className="flex items-center justify-between py-3 filter-card px-1">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-slate-800">BOS Cycle 1 Entries</span>
                      <span className="text-[10px] text-slate-500">First BOS after CHoCH</span>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      onClick={onToggleBosCycle1}
                      className={cn(
                        "w-11 h-6 rounded-full p-[2.5px] focus:outline-none cursor-pointer premium-switch relative flex items-center bg-[#DBEAFE] border transition-colors duration-300",
                        allowBosCycle1 ? "border-cyan-500/30" : "border-blue-200/70"
                      )}
                    >
                      <motion.div
                        className="absolute inset-0 bg-cyan-500/10 pointer-events-none rounded-full"
                        initial={false}
                        animate={{ opacity: allowBosCycle1 ? 1 : 0 }}
                        transition={{ duration: 0.25 }}
                      />
                      <motion.div
                        className="w-4 h-4 rounded-full premium-switch-bullet shadow-[0_1.5px_3px_rgba(0,0,0,0.5)]"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                          mass: 0.8,
                        }}
                        animate={{
                          x: allowBosCycle1 ? 20 : 0,
                          backgroundColor: allowBosCycle1 ? "#06b6d4" : "#475569",
                          boxShadow: allowBosCycle1 ? "0 0 8px rgba(6, 182, 212, 0.6)" : "none",
                        }}
                      />
                    </motion.button>
                  </div>

                  {/* Cycle 2 Toggle */}
                  <div className="flex items-center justify-between py-3 filter-card px-1">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-slate-800">BOS Cycle 2 Entries</span>
                      <span className="text-[10px] text-slate-500">Second BOS after CHoCH</span>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      onClick={onToggleBosCycle2}
                      className={cn(
                        "w-11 h-6 rounded-full p-[2.5px] focus:outline-none cursor-pointer premium-switch relative flex items-center bg-[#DBEAFE] border transition-colors duration-300",
                        allowBosCycle2 ? "border-cyan-500/30" : "border-blue-200/70"
                      )}
                    >
                      <motion.div
                        className="absolute inset-0 bg-cyan-500/10 pointer-events-none rounded-full"
                        initial={false}
                        animate={{ opacity: allowBosCycle2 ? 1 : 0 }}
                        transition={{ duration: 0.25 }}
                      />
                      <motion.div
                        className="w-4 h-4 rounded-full premium-switch-bullet shadow-[0_1.5px_3px_rgba(0,0,0,0.5)]"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                          mass: 0.8,
                        }}
                        animate={{
                          x: allowBosCycle2 ? 20 : 0,
                          backgroundColor: allowBosCycle2 ? "#06b6d4" : "#475569",
                          boxShadow: allowBosCycle2 ? "0 0 8px rgba(6, 182, 212, 0.6)" : "none",
                        }}
                      />
                    </motion.button>
                  </div>

                  {/* Cycle 3+ Toggle */}
                  <div className="flex items-center justify-between py-3 filter-card px-1">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-slate-800">BOS Cycle 3+ Entries</span>
                      <span className="text-[10px] text-slate-500">Subsequent BOS cycles</span>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      onClick={onToggleBosCycle3Plus}
                      className={cn(
                        "w-11 h-6 rounded-full p-[2.5px] focus:outline-none cursor-pointer premium-switch relative flex items-center bg-[#DBEAFE] border transition-colors duration-300",
                        allowBosCycle3Plus ? "border-cyan-500/30" : "border-blue-200/70"
                      )}
                    >
                      <motion.div
                        className="absolute inset-0 bg-cyan-500/10 pointer-events-none rounded-full"
                        initial={false}
                        animate={{ opacity: allowBosCycle3Plus ? 1 : 0 }}
                        transition={{ duration: 0.25 }}
                      />
                      <motion.div
                        className="w-4 h-4 rounded-full premium-switch-bullet shadow-[0_1.5px_3px_rgba(0,0,0,0.5)]"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                          mass: 0.8,
                        }}
                        animate={{
                          x: allowBosCycle3Plus ? 20 : 0,
                          backgroundColor: allowBosCycle3Plus ? "#06b6d4" : "#475569",
                          boxShadow: allowBosCycle3Plus ? "0 0 8px rgba(6, 182, 212, 0.6)" : "none",
                        }}
                      />
                    </motion.button>
                  </div>

                  {/* Force 24h Close Toggle */}
                  <div className="flex items-center justify-between py-3 filter-card px-1 border-t border-blue-200/50">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-slate-800">Force 24h Close</span>
                      <span className="text-[10px] text-slate-500">Automatically close any open trades after 24 hours</span>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      onClick={onToggleForce24hClose}
                      className={cn(
                        "w-11 h-6 rounded-full p-[2.5px] focus:outline-none cursor-pointer premium-switch relative flex items-center bg-[#DBEAFE] border transition-colors duration-300",
                        force24hClose ? "border-cyan-500/30" : "border-blue-200/70"
                      )}
                    >
                      <motion.div
                        className="absolute inset-0 bg-cyan-500/10 pointer-events-none rounded-full"
                        initial={false}
                        animate={{ opacity: force24hClose ? 1 : 0 }}
                        transition={{ duration: 0.25 }}
                      />
                      <motion.div
                        className="w-4 h-4 rounded-full premium-switch-bullet shadow-[0_1.5px_3px_rgba(0,0,0,0.5)]"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                          mass: 0.8,
                        }}
                        animate={{
                          x: force24hClose ? 20 : 0,
                          backgroundColor: force24hClose ? "#06b6d4" : "#475569",
                          boxShadow: force24hClose ? "0 0 8px rgba(6, 182, 212, 0.6)" : "none",
                        }}
                      />
                    </motion.button>
                  </div>
                </div>
              </div>

              {/* Right Column: Veto Mode & Consensus Map */}
              <div className="space-y-4">
                <div className="flex items-center gap-1.5 border-b border-blue-200/50 pb-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider select-none flex items-center gap-1">
                    <Shield size={13} className="inline shrink-0" aria-hidden="true" /> Veto Mode &amp; Consensus Map
                    <StrategyTooltip fungsi="Menentukan tingkat toleransi terhadap Veto dari Market Structure Agent saat H1/H4 EMA tidak selaras." contoh="Hard Veto -> Menolak sepenuhnya (HOLD). Soft Veto -> Meloloskan jika ML Expected R:R &gt;= 1.35. No Veto -> Mengikuti voting demokratis." />
                  </span>
                </div>

                <VetoConsensus3DVisualizer vetoMode={vetoMode} />

                {/* Veto Radio-Toggles List */}
                <div className="flex flex-col divide-y divide-blue-200/50 text-xs border-t border-blue-200/50">
                  {/* Hard Veto Toggle */}
                  <div className="flex items-center justify-between py-3 filter-card px-1">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-slate-800">Hard Veto (Default)</span>
                      <span className="text-[10px] text-slate-500">Menolak sepenuhnya sinyal jika EMA H1/H4 tidak selaras</span>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      onClick={() => onChangeVetoMode("hard")}
                      className={cn(
                        "w-11 h-6 rounded-full p-[2.5px] focus:outline-none cursor-pointer premium-switch relative flex items-center bg-[#DBEAFE] border transition-colors duration-300",
                        vetoMode === "hard" ? "border-cyan-500/30" : "border-blue-200/70"
                      )}
                    >
                      <motion.div
                        className="absolute inset-0 bg-cyan-500/10 pointer-events-none rounded-full"
                        initial={false}
                        animate={{ opacity: vetoMode === "hard" ? 1 : 0 }}
                        transition={{ duration: 0.25 }}
                      />
                      <motion.div
                        className="w-4 h-4 rounded-full premium-switch-bullet shadow-[0_1.5px_3px_rgba(0,0,0,0.5)]"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                          mass: 0.8,
                        }}
                        animate={{
                          x: vetoMode === "hard" ? 20 : 0,
                          backgroundColor: vetoMode === "hard" ? "#06b6d4" : "#475569",
                          boxShadow: vetoMode === "hard" ? "0 0 8px rgba(6, 182, 212, 0.6)" : "none",
                        }}
                      />
                    </motion.button>
                  </div>

                  {/* Soft Veto Toggle */}
                  <div className="flex items-center justify-between py-3 filter-card px-1">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-slate-800">Soft Veto (Conditional)</span>
                      <span className="text-[10px] text-slate-500">Meloloskan jika rasio ML Expected R:R &gt;= 1.35</span>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      onClick={() => onChangeVetoMode("soft")}
                      className={cn(
                        "w-11 h-6 rounded-full p-[2.5px] focus:outline-none cursor-pointer premium-switch relative flex items-center bg-[#DBEAFE] border transition-colors duration-300",
                        vetoMode === "soft" ? "border-cyan-500/30" : "border-blue-200/70"
                      )}
                    >
                      <motion.div
                        className="absolute inset-0 bg-cyan-500/10 pointer-events-none rounded-full"
                        initial={false}
                        animate={{ opacity: vetoMode === "soft" ? 1 : 0 }}
                        transition={{ duration: 0.25 }}
                      />
                      <motion.div
                        className="w-4 h-4 rounded-full premium-switch-bullet shadow-[0_1.5px_3px_rgba(0,0,0,0.5)]"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                          mass: 0.8,
                        }}
                        animate={{
                          x: vetoMode === "soft" ? 20 : 0,
                          backgroundColor: vetoMode === "soft" ? "#06b6d4" : "#475569",
                          boxShadow: vetoMode === "soft" ? "0 0 8px rgba(6, 182, 212, 0.6)" : "none",
                        }}
                      />
                    </motion.button>
                  </div>

                  {/* No Veto Toggle */}
                  <div className="flex items-center justify-between py-3 filter-card px-1">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-slate-800">No Veto (Democratic)</span>
                      <span className="text-[10px] text-slate-500">Mengikuti keputusan voting mayoritas konsensus agen</span>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      onClick={() => onChangeVetoMode("none")}
                      className={cn(
                        "w-11 h-6 rounded-full p-[2.5px] focus:outline-none cursor-pointer premium-switch relative flex items-center bg-[#DBEAFE] border transition-colors duration-300",
                        vetoMode === "none" ? "border-cyan-500/30" : "border-blue-200/70"
                      )}
                    >
                      <motion.div
                        className="absolute inset-0 bg-cyan-500/10 pointer-events-none rounded-full"
                        initial={false}
                        animate={{ opacity: vetoMode === "none" ? 1 : 0 }}
                        transition={{ duration: 0.25 }}
                      />
                      <motion.div
                        className="w-4 h-4 rounded-full premium-switch-bullet shadow-[0_1.5px_3px_rgba(0,0,0,0.5)]"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 30,
                          mass: 0.8,
                        }}
                        animate={{
                          x: vetoMode === "none" ? 20 : 0,
                          backgroundColor: vetoMode === "none" ? "#06b6d4" : "#475569",
                          boxShadow: vetoMode === "none" ? "0 0 8px rgba(6, 182, 212, 0.6)" : "none",
                        }}
                      />
                    </motion.button>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
});
