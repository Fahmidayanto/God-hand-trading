import { memo, type Dispatch, type SetStateAction } from "react";
import { Bot, Brain, Scale, Settings, Tag, Target, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { EntryFilterParams, StrategyParams } from "../types";
import { EntryToggle, StrategyTooltip, StructureSchemaMap } from "./OriginalPrimitives";

export interface OriginalStrategySettingsPanelProps {
  isStrategyPanelOpen: boolean;
  setIsStrategyPanelOpen: Dispatch<SetStateAction<boolean>>;
  entryFilterParams: EntryFilterParams;
  setEntryFilterParams: Dispatch<SetStateAction<EntryFilterParams>>;
  isAutoDecisionActive: boolean;
  maxBosCycleInput: string;
  setMaxBosCycleInput: Dispatch<SetStateAction<string>>;
  decisionEngine: "rule" | "llm" | "off";
  setDecisionEngine: Dispatch<SetStateAction<"rule" | "llm" | "off">>;
  useLLMSetup: boolean;
  onToggleUseLLMSetup: () => void;
  strategyParams: StrategyParams;
  setStrategyParams: Dispatch<SetStateAction<StrategyParams>>;
  onToggleSupplyDemand: () => void;
  onToggleLiquidityPools: () => void;
  isMa20Visible: boolean;
  onToggleMa20: () => void;
  isMa50Visible: boolean;
  onToggleMa50: () => void;
  initialBalanceInput: string;
  setInitialBalanceInput: Dispatch<SetStateAction<string>>;
  lotSizeInput: string;
  setLotSizeInput: Dispatch<SetStateAction<string>>;
  profitTargetExitInput: string;
  setProfitTargetExitInput: Dispatch<SetStateAction<string>>;
  initialTpDistInput: string;
  setInitialTpDistInput: Dispatch<SetStateAction<string>>;
  slSafetyBufferInput: string;
  setSlSafetyBufferInput: Dispatch<SetStateAction<string>>;
  minSlDistInput: string;
  setMinSlDistInput: Dispatch<SetStateAction<string>>;
  maxSlDistInput: string;
  setMaxSlDistInput: Dispatch<SetStateAction<string>>;
  trailingDistanceInput: string;
  setTrailingDistanceInput: Dispatch<SetStateAction<string>>;
  tpTriggerInput: string;
  setTpTriggerInput: Dispatch<SetStateAction<string>>;
  tpEkspansiInput: string;
  setTpEkspansiInput: Dispatch<SetStateAction<string>>;
  maxEkspansiInput: string;
  setMaxEkspansiInput: Dispatch<SetStateAction<string>>;
  beTriggerInput: string;
  setBeTriggerInput: Dispatch<SetStateAction<string>>;
  beBufferInput: string;
  setBeBufferInput: Dispatch<SetStateAction<string>>;
  baseRefPriceInput: string;
  setBaseRefPriceInput: Dispatch<SetStateAction<string>>;
  atrPeriodInput: string;
  setAtrPeriodInput: Dispatch<SetStateAction<string>>;
  atrSlMultInput: string;
  setAtrSlMultInput: Dispatch<SetStateAction<string>>;
  atrTpMultInput: string;
  setAtrTpMultInput: Dispatch<SetStateAction<string>>;
}

function OriginalStrategySettingsPanelInner({
  isStrategyPanelOpen,
  setIsStrategyPanelOpen,
  entryFilterParams,
  setEntryFilterParams,
  isAutoDecisionActive,
  maxBosCycleInput,
  setMaxBosCycleInput,
  decisionEngine,
  setDecisionEngine,
  useLLMSetup,
  onToggleUseLLMSetup,
  strategyParams,
  setStrategyParams,
  onToggleSupplyDemand,
  onToggleLiquidityPools,
  isMa20Visible,
  onToggleMa20,
  isMa50Visible,
  onToggleMa50,
  initialBalanceInput,
  setInitialBalanceInput,
  lotSizeInput,
  setLotSizeInput,
  profitTargetExitInput,
  setProfitTargetExitInput,
  initialTpDistInput,
  setInitialTpDistInput,
  slSafetyBufferInput,
  setSlSafetyBufferInput,
  minSlDistInput,
  setMinSlDistInput,
  maxSlDistInput,
  setMaxSlDistInput,
  trailingDistanceInput,
  setTrailingDistanceInput,
  tpTriggerInput,
  setTpTriggerInput,
  tpEkspansiInput,
  setTpEkspansiInput,
  maxEkspansiInput,
  setMaxEkspansiInput,
  beTriggerInput,
  setBeTriggerInput,
  beBufferInput,
  setBeBufferInput,
  baseRefPriceInput,
  setBaseRefPriceInput,
  atrPeriodInput,
  setAtrPeriodInput,
  atrSlMultInput,
  setAtrSlMultInput,
  atrTpMultInput,
  setAtrTpMultInput,
}: OriginalStrategySettingsPanelProps) {
  return (
    <section className="flex-shrink-0 rounded-xl border border-blue-200/80 bg-white/70 p-5 shadow-[0_8px_32px_rgba(0,0,0,.28)]">
      <button
        type="button"
        onClick={() => setIsStrategyPanelOpen((open) => !open)}
        aria-expanded={isStrategyPanelOpen}
        className="flex w-full cursor-pointer items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
      >
        <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-cyan-500/25 bg-cyan-500/10 text-cyan-400">
            <Settings className="h-4 w-4" />
          </span>
          Strategy Settings &amp; Parameters
        </span>
        <span className="rounded border border-blue-200 bg-[#F0F6FF]/60 px-2 py-1 text-[10px] font-semibold text-slate-500">
          {isStrategyPanelOpen ? "Tutup Panel ▲" : "Buka Panel ▼"}
        </span>
      </button>

      {isStrategyPanelOpen && (
        <div className="mt-5 border-t border-blue-200/70 pt-5">
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 border-b border-blue-200/50 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <Target className="h-3.5 w-3.5 text-fuchsia-400" />
              Trend &amp; Cycle Schema Map
            </div>
            <StructureSchemaMap params={entryFilterParams} />
            <div className="grid border-t border-blue-200/50 lg:grid-cols-2">
              {/* KOLOM KIRI: ENTRY, FILTER & AI ANALYSIS */}
              <div className="divide-y divide-slate-800/50 py-2 lg:pr-5">
                {/* 1. Entry Settings & Structure */}
                <div className="px-1 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Entry Settings &amp; Structure
                </div>
                <EntryToggle
                  label="CHoCH Entries"
                  description="Change of Character patterns"
                  checked={entryFilterParams.entry_choch}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, entry_choch: !prev.entry_choch }))}
                  disabled={isAutoDecisionActive}
                  disabledReason={isAutoDecisionActive ? "Nonaktif — LLM auto-thinking aktif" : undefined}
                />
                <EntryToggle
                  label="BOS Cycle 1 Entries"
                  description="First BOS after CHoCH"
                  checked={entryFilterParams.entry_bos}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, entry_bos: !prev.entry_bos }))}
                  disabled={isAutoDecisionActive}
                  disabledReason={isAutoDecisionActive ? "Nonaktif — LLM auto-thinking aktif" : undefined}
                />
                <EntryToggle
                  label="BOS Cycle 2+ Entries"
                  description="Second and subsequent BOS cycles"
                  checked={entryFilterParams.entry_bos_cycle_2_plus}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, entry_bos_cycle_2_plus: !prev.entry_bos_cycle_2_plus }))}
                  disabled={isAutoDecisionActive}
                  disabledReason={isAutoDecisionActive ? "Nonaktif — LLM auto-thinking aktif" : undefined}
                />
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">Max Cycle BOS</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">0 means unlimited cycles</span>
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    aria-label="Max Cycle BOS"
                    value={maxBosCycleInput}
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, "");
                      const normalized = digits === "" ? "" : String(Number(digits));
                      setMaxBosCycleInput(normalized);
                      if (normalized === "") return;
                      const value = Number(normalized);
                      setEntryFilterParams((prev) => ({ ...prev, max_bos_cycle: value }));
                    }}
                    onBlur={() => {
                      if (maxBosCycleInput !== "") return;
                      setMaxBosCycleInput("0");
                      setEntryFilterParams((prev) => ({ ...prev, max_bos_cycle: 0 }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>

                {/* 2. EA Trend & Entry Filters */}
                <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  EA Trend &amp; Entry Filters
                </div>
                <EntryToggle
                  label="H1 EMA200 Filter"
                  description="H1 close must be above/below EMA200 by trade direction"
                  checked={entryFilterParams.h1_ema200_filter}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, h1_ema200_filter: !prev.h1_ema200_filter }))}
                />
                <EntryToggle
                  label="H4 EMA Filter"
                  description="H4 EMA trend with EA gap threshold"
                  checked={entryFilterParams.h4_ema_filter}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, h4_ema_filter: !prev.h4_ema_filter }))}
                />
                <EntryToggle
                  label="EMA Slope Filter"
                  description="M15 EMA200 must move in the trade direction"
                  checked={entryFilterParams.ema_slope_filter}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, ema_slope_filter: !prev.ema_slope_filter }))}
                />
                <EntryToggle
                  label="Body Ratio Filter"
                  description="M15 candle body must be at least 40% of its range"
                  checked={entryFilterParams.body_ratio_filter}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, body_ratio_filter: !prev.body_ratio_filter }))}
                />
                <EntryToggle
                  label="Session Filter"
                  description="Block entries recorded at 01:00 UTC"
                  checked={entryFilterParams.session_filter}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, session_filter: !prev.session_filter }))}
                />
                <EntryToggle
                  label=" EMA Stretch Filter"
                  description="Peringatkan/HOLD jika jarak harga >3.5x ATR dari M15 EMA200"
                  checked={entryFilterParams.ema_stretch_filter}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, ema_stretch_filter: !prev.ema_stretch_filter }))}
                />
                <EntryToggle
                  label=" BOS Cycle Stage Filter"
                  description="Peringatkan/HOLD jika sudah mencapai BOS ke-4+ berturut-turut tanpa pullback"
                  checked={entryFilterParams.bos_cycle_filter}
                  onChange={() => setEntryFilterParams((prev) => ({ ...prev, bos_cycle_filter: !prev.bos_cycle_filter }))}
                />

                {/* 3. Mesin Keputusan & AI Analysis */}
                <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Mesin Keputusan &amp; AI Analysis
                </div>
                <div className="flex items-center justify-between gap-4 px-1 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center text-xs font-semibold text-cyan-300">
                      <Settings size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />SmartRule Engine
                      <StrategyTooltip
                        fungsi="Menggunakan aturan baku Smart Money Concepts (SMC) dan filter teknikal deterministik secara instan tanpa memanggil AI."
                        contoh="Entry otomatis dievaluasi berdasarkan break struktur CHoCH/BOS dan filter EMA200."
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      Eksekusi deterministik cepat berbasis aturan indikator &amp; filter
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={decisionEngine === "rule"}
                    aria-label="Aktifkan SmartRule Engine"
                    onClick={() => {
                      setDecisionEngine((prev) => (prev === "rule" ? "off" as any : "rule"));
                    }}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
                      decisionEngine === "rule" ? "border-cyan-400/50 bg-cyan-500/25" : "border-blue-300 bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                        decisionEngine === "rule" ? "translate-x-4 bg-cyan-300" : "translate-x-0 bg-slate-500"
                      )}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 px-1 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center text-xs font-semibold text-purple-300">
                      <Brain size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />LLM 7-Step Reasoning
                      <StrategyTooltip
                        fungsi="AI melakukan analisis kontekstual mendalam melalui 7 tahapan: Regime, Structure, Catalyst, Risk Asymmetry, Path Dependency, Decision, & Invalidation."
                        contoh="Menganalisis multi-timeframe M15/H1/H4 dan memberikan justifikasi komprehensif sebelum merumuskan trade setup."
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      Analisis institusional mendalam 7 langkah berbasis AI multi-tier
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={decisionEngine === "llm"}
                    aria-label="Aktifkan LLM 7-Step Reasoning"
                    onClick={() => {
                      setDecisionEngine((prev) => (prev === "llm" ? "off" as any : "llm"));
                    }}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/70",
                      decisionEngine === "llm" ? "border-purple-400/50 bg-purple-500/25" : "border-blue-300 bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                        decisionEngine === "llm" ? "translate-x-4 bg-purple-300" : "translate-x-0 bg-slate-500"
                      )}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 px-1 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center text-xs font-semibold text-purple-300">
                      <Bot size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Gunakan LLM untuk SL/TP/Lot
                      <StrategyTooltip
                        fungsi="Saat terdeteksi struktur CHoCH atau BOS, AI langsung menganalisis dan memunculkan kartu rekomendasi setup posisi (Signal, SL, TP, & Lot) di Daftar Posisi dengan tombol Eksekusi dan Tolak."
                        contoh="Struktur CHoCH muncul → LLM thinking → Muncul kartu rekomendasi BUY, SL $4419.70, TP $4509.60, Lot 0.01 → Anda klik 'Eksekusi' untuk membuka posisi atau 'Tolak'."
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      Auto-thinking saat CHoCH/BOS dengan kartu rekomendasi SL, TP, &amp; Lot
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={useLLMSetup}
                    aria-label="Gunakan LLM untuk SL/TP/Lot"
                    onClick={onToggleUseLLMSetup}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/70",
                      useLLMSetup ? "border-purple-400/50 bg-purple-500/25" : "border-blue-300 bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                        useLLMSetup ? "translate-x-4 bg-purple-300" : "translate-x-0 bg-slate-500"
                      )}
                    />
                  </button>
                </div>

                {/* 4. Chart Visuals & SMC Elements */}
                <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Chart Visuals &amp; SMC Elements
                </div>
                <div className="flex items-center justify-between gap-4 px-1 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center text-xs font-semibold text-purple-300">
                      <Tag size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Visual Supply &amp; Demand
                      <StrategyTooltip
                        fungsi="Menampilkan zona Order Block / Resistance (Ungu) dan Support (Emas) berdasarkan struktur pasar secara visual di grafik tanpa bertubrukan dengan warna SL (Merah) dan TP (Hijau)."
                        contoh="Puncak swing high membentuk kotak Ungu Supply Zone. Lembah swing low membentuk kotak Emas Demand Zone."
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      Kotak Supply / Resistance (Ungu) &amp; Demand / Support (Emas)
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={strategyParams.show_supply_demand}
                    aria-label="Tampilkan Visual Supply & Demand"
                    onClick={onToggleSupplyDemand}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400/70",
                      strategyParams.show_supply_demand ? "border-purple-400/50 bg-purple-500/25" : "border-blue-300 bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                        strategyParams.show_supply_demand ? "translate-x-4 bg-purple-300" : "translate-x-0 bg-slate-500"
                      )}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 px-1 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center text-xs font-semibold text-sky-300">
                      <Target size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Visual Liquidity Pools (BSL / SSL)
                      <StrategyTooltip
                        fungsi="Menampilkan garis level likuiditas Buy-Side (Cyan / Equal Highs) dan Sell-Side (Orange / Equal Lows) tempat target perburuan likuiditas dan Stop Loss pasar terkumpul."
                        contoh="Garis Cyan BSL di atas puncak swing high. Garis Orange SSL di bawah lembah swing low. Garis otomatis berubah menjadi (Swept) jika telah tertembus harga."
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      Garis target likuiditas BSL (Cyan) &amp; SSL (Orange)
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={strategyParams.show_liquidity_pools}
                    aria-label="Tampilkan Visual Liquidity Pools"
                    onClick={onToggleLiquidityPools}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70",
                      strategyParams.show_liquidity_pools ? "border-sky-400/50 bg-sky-500/25" : "border-blue-300 bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                        strategyParams.show_liquidity_pools ? "translate-x-4 bg-sky-300" : "translate-x-0 bg-slate-500"
                      )}
                    />
                  </button>
                </div>

                <EntryToggle
                  label="MA 20"
                  description="20-period simple moving average"
                  checked={isMa20Visible}
                  onChange={onToggleMa20}
                />
                <EntryToggle
                  label="MA 50"
                  description="50-period simple moving average"
                  checked={isMa50Visible}
                  onChange={onToggleMa50}
                />
              </div>

              {/* KOLOM KANAN: POSITION, SL/TP, TRAILING, BE & SCALING */}
              <div className="divide-y divide-slate-800/50 border-t border-blue-200/50 py-2 lg:border-l lg:border-t-0 lg:pl-5">
                {/* 1. Position & Account Sizing */}
                <div className="px-1 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Position &amp; Account Sizing
                </div>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">Initial Balance ($)</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">Modal awal akun replay</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Initial Balance"
                    value={initialBalanceInput}
                    onChange={(event) => {
                      const nextValue = event.target.value.replace(",", ".");
                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                      setInitialBalanceInput(nextValue);
                      if (nextValue === "" || nextValue === ".") return;
                      const balance = Number(nextValue);
                      if (!Number.isFinite(balance) || balance < 0) return;
                      setStrategyParams((prev) => ({ ...prev, initial_balance: balance }));
                    }}
                    onBlur={() => {
                      const balance = Math.max(0, Number(initialBalanceInput) || 1000);
                      setInitialBalanceInput(String(balance));
                      setStrategyParams((prev) => ({ ...prev, initial_balance: balance }));
                    }}
                    className="h-8 w-24 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">Lot Size</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">0 = Auto Risk Manager</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Lot Size"
                    value={lotSizeInput}
                    onChange={(event) => {
                      const nextValue = event.target.value.replace(",", ".");
                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                      setLotSizeInput(nextValue);
                      if (nextValue === "" || nextValue === ".") return;
                      const lotSize = Math.min(50, Number(nextValue));
                      if (!Number.isFinite(lotSize)) return;
                      setStrategyParams((prev) => ({ ...prev, lot_override: lotSize }));
                    }}
                    onBlur={() => {
                      const lotSize = Math.min(50, Math.max(0, Number(lotSizeInput) || 0));
                      setLotSizeInput(String(lotSize));
                      setStrategyParams((prev) => ({ ...prev, lot_override: lotSize }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <EntryToggle
                  label="Force 24h Close"
                  description="Automatically close open trades after 24 hours"
                  checked={strategyParams.force_24h_close}
                  onChange={() => setStrategyParams((prev) => ({ ...prev, force_24h_close: !prev.force_24h_close }))}
                />
                <EntryToggle
                  label="Profit Target Exit (USD)"
                  description="Tutup posisi otomatis saat floating profit mencapai target nominal USD"
                  checked={strategyParams.enable_profit_target_exit}
                  onChange={() => setStrategyParams((prev) => ({ ...prev, enable_profit_target_exit: !prev.enable_profit_target_exit }))}
                />
                {strategyParams.enable_profit_target_exit && (
                  <label className="flex items-center justify-between gap-4 px-1 py-3 bg-white/50 rounded-md border border-blue-200 my-1">
                    <span>
                      <span className="block text-xs font-semibold text-emerald-300">Target Profit Amount ($)</span>
                      <span className="mt-0.5 block text-[10px] text-slate-500">Nominal profit untuk auto-close (USD)</span>
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Profit Target Exit Amount"
                      value={profitTargetExitInput}
                      onChange={(event) => {
                        const nextValue = event.target.value.replace(",", ".");
                        if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                        setProfitTargetExitInput(nextValue);
                        if (nextValue === "" || nextValue === ".") return;
                        const val = Math.max(1, Number(nextValue));
                        setStrategyParams((prev) => ({ ...prev, profit_target_exit_usd: val }));
                      }}
                      onBlur={() => {
                        const val = Math.max(1, Number(profitTargetExitInput) || 300);
                        setProfitTargetExitInput(String(val));
                        setStrategyParams((prev) => ({ ...prev, profit_target_exit_usd: val }));
                      }}
                      className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-emerald-300 outline-none focus:border-emerald-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                  </label>
                )}

                {/* 2. Custom SL, TP & Trailing Stop */}
                <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Custom SL, TP &amp; Trailing Stop
                </div>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">Initial TP Distance ($)</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">Target Profit awal (30 USD = 3000 poin)</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Initial TP Distance"
                    value={initialTpDistInput}
                    onChange={(event) => {
                      const nextValue = event.target.value.replace(",", ".");
                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                      setInitialTpDistInput(nextValue);
                      if (nextValue === "" || nextValue === ".") return;
                      const val = Math.max(1, Number(nextValue));
                      setStrategyParams((prev) => ({ ...prev, initial_tp_dist: val }));
                    }}
                    onBlur={() => {
                      const val = Math.max(1, Number(initialTpDistInput) || 30);
                      setInitialTpDistInput(String(val));
                      setStrategyParams((prev) => ({ ...prev, initial_tp_dist: val }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-emerald-300 outline-none focus:border-emerald-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">SL Safety Buffer ($)</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">Jarak aman di luar LL/HH (10 USD = 1000 poin)</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="SL Safety Buffer"
                    value={slSafetyBufferInput}
                    onChange={(event) => {
                      const nextValue = event.target.value.replace(",", ".");
                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                      setSlSafetyBufferInput(nextValue);
                      if (nextValue === "" || nextValue === ".") return;
                      const val = Math.max(0, Number(nextValue));
                      setStrategyParams((prev) => ({ ...prev, sl_safety_buffer: val }));
                    }}
                    onBlur={() => {
                      const val = Math.max(0, Number(slSafetyBufferInput) || 10);
                      setSlSafetyBufferInput(String(val));
                      setStrategyParams((prev) => ({ ...prev, sl_safety_buffer: val }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-rose-300 outline-none focus:border-rose-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">Min SL Distance ($)</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">Batas minimum jarak SL (15 USD = 1500 poin)</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Min SL Distance"
                    value={minSlDistInput}
                    onChange={(event) => {
                      const nextValue = event.target.value.replace(",", ".");
                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                      setMinSlDistInput(nextValue);
                      if (nextValue === "" || nextValue === ".") return;
                      const val = Math.max(1, Number(nextValue));
                      setStrategyParams((prev) => ({ ...prev, min_sl_dist: val }));
                    }}
                    onBlur={() => {
                      const val = Math.max(1, Number(minSlDistInput) || 15);
                      setMinSlDistInput(String(val));
                      setStrategyParams((prev) => ({ ...prev, min_sl_dist: val }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-amber-300 outline-none focus:border-amber-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">Max SL Distance ($)</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">Batas maksimum jarak SL (30 USD = 3000 poin)</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Max SL Distance"
                    value={maxSlDistInput}
                    onChange={(event) => {
                      const nextValue = event.target.value.replace(",", ".");
                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                      setMaxSlDistInput(nextValue);
                      if (nextValue === "" || nextValue === ".") return;
                      const val = Math.max(1, Number(nextValue));
                      setStrategyParams((prev) => ({ ...prev, max_sl_dist: val }));
                    }}
                    onBlur={() => {
                      const val = Math.max(1, Number(maxSlDistInput) || 30);
                      setMaxSlDistInput(String(val));
                      setStrategyParams((prev) => ({ ...prev, max_sl_dist: val }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-rose-400 outline-none focus:border-rose-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">Trailing SL Distance ($)</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">Jarak Dynamic Trailing Stop (30 USD = 3000 poin)</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Trailing Distance"
                    value={trailingDistanceInput}
                    onChange={(event) => {
                      const nextValue = event.target.value.replace(",", ".");
                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                      setTrailingDistanceInput(nextValue);
                      if (nextValue === "" || nextValue === ".") return;
                      const val = Math.max(1, Number(nextValue));
                      setStrategyParams((prev) => ({ ...prev, trailing_distance: val }));
                    }}
                    onBlur={() => {
                      const val = Math.max(1, Number(trailingDistanceInput) || 30);
                      setTrailingDistanceInput(String(val));
                      setStrategyParams((prev) => ({ ...prev, trailing_distance: val }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">TP Expansion Trigger ($)</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">Sisa jarak ke TP untuk melebarkan target ($10)</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="TP Trigger"
                    value={tpTriggerInput}
                    onChange={(event) => {
                      const nextValue = event.target.value.replace(",", ".");
                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                      setTpTriggerInput(nextValue);
                      if (nextValue === "" || nextValue === ".") return;
                      const val = Math.max(1, Number(nextValue));
                      setStrategyParams((prev) => ({ ...prev, tp_trigger: val }));
                    }}
                    onBlur={() => {
                      const val = Math.max(1, Number(tpTriggerInput) || 10);
                      setTpTriggerInput(String(val));
                      setStrategyParams((prev) => ({ ...prev, tp_trigger: val }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-amber-300 outline-none focus:border-amber-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">TP Expansion Amount ($)</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">Tambahan jarak saat TP diperlebar ($20)</span>
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="TP Ekspansi"
                    value={tpEkspansiInput}
                    onChange={(event) => {
                      const nextValue = event.target.value.replace(",", ".");
                      if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                      setTpEkspansiInput(nextValue);
                      if (nextValue === "" || nextValue === ".") return;
                      const val = Math.max(1, Number(nextValue));
                      setStrategyParams((prev) => ({ ...prev, tp_ekspansi: val }));
                    }}
                    onBlur={() => {
                      const val = Math.max(1, Number(tpEkspansiInput) || 20);
                      setTpEkspansiInput(String(val));
                      setStrategyParams((prev) => ({ ...prev, tp_ekspansi: val }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-amber-300 outline-none focus:border-amber-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-4 px-1 py-3">
                  <span>
                    <span className="block text-xs font-semibold text-slate-800">Max TP Expansion Count</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">0 = Unlimited expansion</span>
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    aria-label="Max Ekspansi"
                    value={maxEkspansiInput}
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, "");
                      setMaxEkspansiInput(digits);
                      if (digits === "") return;
                      const val = Number(digits);
                      setStrategyParams((prev) => ({ ...prev, max_ekspansi: val }));
                    }}
                    onBlur={() => {
                      const val = Number(maxEkspansiInput) || 0;
                      setMaxEkspansiInput(String(val));
                      setStrategyParams((prev) => ({ ...prev, max_ekspansi: val }));
                    }}
                    className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-slate-600 outline-none focus:border-slate-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>

                {/* 3. Break-Even Protection */}
                <div className="flex items-center justify-between gap-4 px-1 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center text-xs font-semibold text-slate-800">
                      Break-Even (BE) Lock
                      <StrategyTooltip
                        fungsi="Mengunci SL ke atas harga entry saat running profit telah mencapai target trigger, melindungi posisi dari pembalikan arah."
                        contoh="Profit sudah mencapai $15.00 → SL otomatis digeser ke Entry + $1.00."
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      Kunci SL ke harga entry saat profit tertentu tercapai
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={strategyParams.enable_breakeven}
                    aria-label="Aktifkan Break-Even Lock"
                    onClick={() => setStrategyParams((prev) => ({ ...prev, enable_breakeven: !prev.enable_breakeven }))}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
                      strategyParams.enable_breakeven ? "border-cyan-400/50 bg-cyan-500/25" : "border-blue-300 bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                        strategyParams.enable_breakeven ? "translate-x-4 bg-cyan-300" : "translate-x-0 bg-slate-500"
                      )}
                    />
                  </button>
                </div>

                {strategyParams.enable_breakeven && (
                  <>
                    <label className="flex items-center justify-between gap-4 px-1 py-3">
                      <span>
                        <span className="block text-xs font-semibold text-slate-800">BE Trigger Profit ($)</span>
                        <span className="mt-0.5 block text-[10px] text-slate-500">Jarak profit running untuk memicu BE ($15)</span>
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="BE Trigger"
                        value={beTriggerInput}
                        onChange={(event) => {
                          const nextValue = event.target.value.replace(",", ".");
                          if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                          setBeTriggerInput(nextValue);
                          if (nextValue === "" || nextValue === ".") return;
                          const val = Math.max(1, Number(nextValue));
                          setStrategyParams((prev) => ({ ...prev, breakeven_trigger: val }));
                        }}
                        onBlur={() => {
                          const val = Math.max(1, Number(beTriggerInput) || 15);
                          setBeTriggerInput(String(val));
                          setStrategyParams((prev) => ({ ...prev, breakeven_trigger: val }));
                        }}
                        className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-4 px-1 py-3">
                      <span>
                        <span className="block text-xs font-semibold text-slate-800">BE Buffer Profit ($)</span>
                        <span className="mt-0.5 block text-[10px] text-slate-500">Jarak aman SL di atas entry ($1.00)</span>
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="BE Buffer"
                        value={beBufferInput}
                        onChange={(event) => {
                          const nextValue = event.target.value.replace(",", ".");
                          if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                          setBeBufferInput(nextValue);
                          if (nextValue === "" || nextValue === ".") return;
                          const val = Math.max(0, Number(nextValue));
                          setStrategyParams((prev) => ({ ...prev, breakeven_buffer: val }));
                        }}
                        onBlur={() => {
                          const val = Math.max(0, Number(beBufferInput) || 1);
                          setBeBufferInput(String(val));
                          setStrategyParams((prev) => ({ ...prev, breakeven_buffer: val }));
                        }}
                        className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                    </label>
                  </>
                )}

                {/* 4. Price-Ratio Scaling */}
                <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Price-Ratio Scaling (Multi-Price Level)
                </div>
                <div className="flex items-center justify-between gap-4 px-1 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center text-xs font-semibold text-emerald-300">
                      <Scale size={13} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" />Price-Ratio Dynamic Scaling (Opsi 1)
                      <StrategyTooltip
                        fungsi="Menyesuaikan jarak SL, TP, buffer ayunan struktur, dan ukuran lot secara proporsional dari harga patokan dasar (mis. 2000 USD). Menjaga risiko dolar ($) tetap konstan di semua era harga Gold (1000 vs 2000 vs 5000 USD) tanpa lagging indikator."
                        contoh="Harga Emas $5000 (2.5x dari $2000) → SL & TP otomatis melebar 2.5x ($75), lot mengecil dari 0.05 ke 0.02 → Total risiko kerugian tetap konstan $150 USD."
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      Skalakan SL, TP &amp; Lot proporsional terhadap harga pasar (Risiko $ konstan)
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={strategyParams.use_price_ratio_scaling}
                    aria-label="Gunakan Price-Ratio Dynamic Scaling"
                    onClick={() => setStrategyParams((prev) => ({ ...prev, use_price_ratio_scaling: !prev.use_price_ratio_scaling }))}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70",
                      strategyParams.use_price_ratio_scaling ? "border-emerald-400/50 bg-emerald-500/25" : "border-blue-300 bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                        strategyParams.use_price_ratio_scaling ? "translate-x-4 bg-emerald-300" : "translate-x-0 bg-slate-500"
                      )}
                    />
                  </button>
                </div>
                {strategyParams.use_price_ratio_scaling && (
                  <>
                    <label className="flex items-center justify-between gap-4 px-1 py-3">
                      <span>
                        <span className="block text-xs font-semibold text-slate-800">Base Reference Price ($)</span>
                        <span className="mt-0.5 block text-[10px] text-slate-500">Harga patokan dasar (1.0x skala, default 2000)</span>
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Base Reference Price"
                        value={baseRefPriceInput}
                        onChange={(event) => {
                          const nextValue = event.target.value.replace(",", ".");
                          if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                          setBaseRefPriceInput(nextValue);
                          if (nextValue === "" || nextValue === ".") return;
                          const val = Math.max(100, Number(nextValue));
                          setStrategyParams((prev) => ({ ...prev, base_reference_price: val }));
                        }}
                        onBlur={() => {
                          const val = Math.max(100, Number(baseRefPriceInput) || 2000);
                          setBaseRefPriceInput(String(val));
                          setStrategyParams((prev) => ({ ...prev, base_reference_price: val }));
                        }}
                        className="h-8 w-24 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-emerald-300 outline-none focus:border-emerald-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                    </label>

                    {/* Quick Presets Range Harga XAUUSD */}
                    <div className="mt-1 mb-3 rounded-xl border border-cyan-500/25 bg-cyan-950/20 p-2.5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                          <Zap size={13} className="inline mr-1 -mt-px" aria-hidden="true" />Quick Presets Range Emas (Data Teruji)
                        </span>
                        <span className="text-[9px] text-slate-500">Auto-fill SL, TP &amp; Lot</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {[
                          {
                            key: "1500-2000",
                            label: "1.500 - 2.000",
                            sub: "Era 2020-21",
                            base: 1650,
                            lot: 0.05,
                            tp: 25,
                            slMin: 12,
                            slMax: 25,
                            trail: 25,
                            buf: 8,
                            trig: 8,
                            exp: 15,
                            badge: "+1.3k$",
                          },
                          {
                            key: "2000",
                            label: "2.000 (Standard)",
                            sub: "Universal",
                            base: 2000,
                            lot: 0.05,
                            tp: 40,
                            slMin: 15,
                            slMax: 30,
                            trail: 30,
                            buf: 10,
                            trig: 10,
                            exp: 20,
                            badge: "+5.9k$",
                          },
                          {
                            key: "3500",
                            label: "3.500 (Mid)",
                            sub: "Era 2024-25",
                            base: 3500,
                            lot: 0.05,
                            tp: 45,
                            slMin: 22,
                            slMax: 45,
                            trail: 45,
                            buf: 15,
                            trig: 15,
                            exp: 30,
                            badge: "+12k$",
                          },
                          {
                            key: "4500",
                            label: "4.500 (Juara 1)",
                            sub: "Era 2026",
                            base: 4500,
                            lot: 0.05,
                            tp: 60,
                            slMin: 30,
                            slMax: 60,
                            trail: 60,
                            buf: 20,
                            trig: 20,
                            exp: 40,
                            badge: " +15.3k$",
                          },
                        ].map((preset) => {
                          const isCurrent = strategyParams.base_reference_price === preset.base &&
                            strategyParams.initial_tp_dist === preset.tp &&
                            strategyParams.min_sl_dist === preset.slMin;
                          return (
                            <button
                              key={preset.key}
                              type="button"
                              onClick={() => {
                                setBaseRefPriceInput(String(preset.base));
                                setLotSizeInput(String(preset.lot));
                                setInitialTpDistInput(String(preset.tp));
                                setSlSafetyBufferInput(String(preset.buf));
                                setMinSlDistInput(String(preset.slMin));
                                setMaxSlDistInput(String(preset.slMax));
                                setTrailingDistanceInput(String(preset.trail));
                                setTpTriggerInput(String(preset.trig));
                                setTpEkspansiInput(String(preset.exp));

                                setStrategyParams((prev) => ({
                                  ...prev,
                                  base_reference_price: preset.base,
                                  lot_override: preset.lot,
                                  initial_tp_dist: preset.tp,
                                  sl_safety_buffer: preset.buf,
                                  min_sl_dist: preset.slMin,
                                  max_sl_dist: preset.slMax,
                                  trailing_distance: preset.trail,
                                  tp_trigger: preset.trig,
                                  tp_ekspansi: preset.exp,
                                }));
                              }}
                              className={cn(
                                "group relative flex flex-col items-start rounded-lg border p-2 text-left transition-all cursor-pointer",
                                isCurrent
                                  ? "border-cyan-400/80 bg-cyan-500/20 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.25)]"
                                  : "border-blue-200 bg-white/85 text-slate-600 hover:border-blue-300 hover:bg-[#BFDBFE]/80"
                              )}
                            >
                              <div className="flex w-full items-center justify-between gap-1">
                                <span className="font-mono text-xs font-bold">{preset.label}</span>
                                {preset.badge && (
                                  <span className={cn(
                                    "rounded px-1 py-0.5 text-[9px] font-bold font-mono",
                                    preset.key === "4500"
                                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                                      : "bg-emerald-500/15 text-emerald-300"
                                  )}>
                                    {preset.badge}
                                  </span>
                                )}
                              </div>
                              <span className="mt-0.5 text-[9px] text-slate-500">{preset.sub}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {/* 5. ATR Adaptive SL/TP (Alternatif) */}
                <div className="px-1 pt-4 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  ATR Adaptive SL/TP (Alternatif)
                </div>
                <div className="flex items-center justify-between gap-4 px-1 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center text-xs font-semibold text-slate-800">
                      Gunakan ATR untuk SL/TP
                      <StrategyTooltip
                        fungsi="Jarak SL/TP dihitung dari ATR (Average True Range) sehingga menyesuaikan volatilitas pasar. Saat harga tinggi (mis. 5000), SL/TP otomatis lebih lebar; saat harga rendah (mis. 1000), SL/TP lebih ketat. Ini mencegah SL/TP terlalu sempit di harga tinggi."
                        contoh="Entry $5000, ATR $40 → SL = 40 × 1.5 = $60 (600 pips), TP = 40 × 2.0 = $80 (800 pips). Entry $1000, ATR $8 → SL = 8 × 1.5 = $12 (120 pips), TP = 8 × 2.0 = $16 (160 pips)."
                      />
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      Jarak SL/TP menyesuaikan volatilitas (ATR), proporsional di harga 1000 maupun 5000
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={strategyParams.use_atr_sltp}
                    aria-label="Gunakan ATR untuk SL/TP"
                    onClick={() => setStrategyParams((prev) => ({ ...prev, use_atr_sltp: !prev.use_atr_sltp }))}
                    className={cn(
                      "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
                      strategyParams.use_atr_sltp ? "border-cyan-400/50 bg-cyan-500/25" : "border-blue-300 bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
                        strategyParams.use_atr_sltp ? "translate-x-4 bg-cyan-300" : "translate-x-0 bg-slate-500"
                      )}
                    />
                  </button>
                </div>
                {strategyParams.use_atr_sltp && (
                  <>
                    <label className="flex items-center justify-between gap-4 px-1 py-3">
                      <span>
                        <span className="block text-xs font-semibold text-slate-800">ATR Period</span>
                        <span className="mt-0.5 block text-[10px] text-slate-500">Jumlah candle untuk hitung ATR</span>
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        aria-label="ATR Period"
                        value={atrPeriodInput}
                        onChange={(event) => {
                          const digits = event.target.value.replace(/\D/g, "");
                          setAtrPeriodInput(digits);
                          if (digits === "") return;
                          const value = Math.max(2, Number(digits));
                          setStrategyParams((prev) => ({ ...prev, atr_period: value }));
                        }}
                        onBlur={() => {
                          const value = Math.max(2, Number(atrPeriodInput) || 14);
                          setAtrPeriodInput(String(value));
                          setStrategyParams((prev) => ({ ...prev, atr_period: value }));
                        }}
                        className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-4 px-1 py-3">
                      <span>
                        <span className="block text-xs font-semibold text-slate-800">SL Multiplier</span>
                        <span className="mt-0.5 block text-[10px] text-slate-500">SL = ATR × pengali (default 1.5)</span>
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="ATR SL Multiplier"
                        value={atrSlMultInput}
                        onChange={(event) => {
                          const nextValue = event.target.value.replace(",", ".");
                          if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                          setAtrSlMultInput(nextValue);
                          if (nextValue === "" || nextValue === ".") return;
                          const value = Math.max(0.1, Number(nextValue));
                          setStrategyParams((prev) => ({ ...prev, atr_sl_multiplier: value }));
                        }}
                        onBlur={() => {
                          const value = Math.max(0.1, Number(atrSlMultInput) || 1.5);
                          setAtrSlMultInput(String(value));
                          setStrategyParams((prev) => ({ ...prev, atr_sl_multiplier: value }));
                        }}
                        className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-4 px-1 py-3">
                      <span>
                        <span className="block text-xs font-semibold text-slate-800">TP Multiplier</span>
                        <span className="mt-0.5 block text-[10px] text-slate-500">TP = ATR × pengali (default 2.0)</span>
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="ATR TP Multiplier"
                        value={atrTpMultInput}
                        onChange={(event) => {
                          const nextValue = event.target.value.replace(",", ".");
                          if (!/^\d*(\.\d{0,2})?$/.test(nextValue)) return;
                          setAtrTpMultInput(nextValue);
                          if (nextValue === "" || nextValue === ".") return;
                          const value = Math.max(0.1, Number(nextValue));
                          setStrategyParams((prev) => ({ ...prev, atr_tp_multiplier: value }));
                        }}
                        onBlur={() => {
                          const value = Math.max(0.1, Number(atrTpMultInput) || 2.0);
                          setAtrTpMultInput(String(value));
                          setStrategyParams((prev) => ({ ...prev, atr_tp_multiplier: value }));
                        }}
                        className="h-8 w-20 appearance-none rounded-md border border-blue-300 bg-white/80 px-2 text-center font-mono text-xs text-cyan-300 outline-none focus:border-cyan-500/60 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                    </label>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export const OriginalStrategySettingsPanel = memo(OriginalStrategySettingsPanelInner);
