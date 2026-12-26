// Memoized UI primitives for the MT5 Replay module (moved verbatim from replay.tsx).
import { memo, useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, Target } from "lucide-react";
import { cn } from "@/lib/utils";
import type { EntryFilterParams } from "../../replay-engine";
import { SELECT_ACCENTS } from "../constants";
import type {
  CustomSelectProps,
  EntryToggleProps,
  SlideOnOffToggleProps,
  StrategyTooltipProps,
} from "../types";

function EntryToggleInner({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  disabledReason,
}: EntryToggleProps) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 px-1 py-3 transition-opacity",
        disabled && "opacity-50"
      )}
      title={disabled ? disabledReason : undefined}
    >
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-800">{label}</div>
        {description && <div className="mt-0.5 text-[10px] text-slate-500">{description}</div>}
        {disabled && disabledReason && (
          <div className="mt-0.5 text-[9px] text-amber-400/80"><AlertTriangle size={10} className="inline mr-1 -mt-px shrink-0" aria-hidden="true" /> {disabledReason}</div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onChange}
        disabled={disabled}
        className={cn(
          "relative h-5 w-9 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
          checked ? "border-cyan-400/50 bg-cyan-500/25" : "border-blue-300 bg-white",
          disabled && "cursor-not-allowed"
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform",
            checked ? "translate-x-4 bg-cyan-300" : "translate-x-0 bg-slate-500",
            disabled && "bg-slate-700"
          )}
        />
      </button>
    </div>
  );
}
export const EntryToggle = memo(EntryToggleInner);

function SlideOnOffToggleInner({
  label,
  description,
  checked,
  onChange,
  accent = "cyan",
  badgeText,
  disabled = false,
  tooltipFungsi,
  tooltipContoh,
}: SlideOnOffToggleProps) {
  const accentConfig = {
    sky: {
      activeTrack: "border-sky-400/60 bg-sky-500/25",
      activeKnob: "translate-x-5 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.6)]",
      badgeOn: "bg-sky-50 text-sky-700 border-sky-300",
      focusRing: "focus-visible:ring-sky-400/70",
      iconColor: "text-sky-500",
    },
    purple: {
      activeTrack: "border-purple-400/60 bg-purple-500/25",
      activeKnob: "translate-x-5 bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.6)]",
      badgeOn: "bg-purple-50 text-purple-700 border-purple-300",
      focusRing: "focus-visible:ring-purple-400/70",
      iconColor: "text-purple-500",
    },
    amber: {
      activeTrack: "border-amber-400/60 bg-amber-500/25",
      activeKnob: "translate-x-5 bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.6)]",
      badgeOn: "bg-amber-50 text-amber-700 border-amber-300",
      focusRing: "focus-visible:ring-amber-400/70",
      iconColor: "text-amber-500",
    },
    cyan: {
      activeTrack: "border-cyan-400/60 bg-cyan-500/25",
      activeKnob: "translate-x-5 bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.6)]",
      badgeOn: "bg-cyan-50 text-cyan-700 border-cyan-300",
      focusRing: "focus-visible:ring-cyan-400/70",
      iconColor: "text-cyan-500",
    },
  }[accent];

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-lg border transition-all",
        checked ? "bg-white border-slate-300/80 shadow-xs" : "bg-slate-50/50 border-transparent hover:bg-slate-50",
        disabled && "opacity-50"
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center text-xs font-bold text-slate-800">
          <Target size={13} className={cn("inline mr-1.5 -mt-px shrink-0", accentConfig.iconColor)} aria-hidden="true" />
          <span className="truncate">{label}</span>
          {badgeText && (
            <span className={cn("ml-2 px-1.5 py-0.2 text-[9px] font-extrabold uppercase rounded border", accentConfig.badgeOn)}>
              {badgeText}
            </span>
          )}
          {tooltipFungsi && (
            <StrategyTooltip fungsi={tooltipFungsi} contoh={tooltipContoh ?? ""} />
          )}
        </div>
        {description && <div className="mt-0.5 text-[10px] text-slate-500 leading-relaxed">{description}</div>}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span
          className={cn(
            "font-mono text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border transition-colors",
            checked
              ? accentConfig.badgeOn
              : "bg-slate-100 text-slate-400 border-slate-200"
          )}
        >
          {checked ? "ON" : "OFF"}
        </span>

        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={`Toggle ${label}`}
          onClick={onChange}
          disabled={disabled}
          className={cn(
            "relative h-5 w-10 shrink-0 cursor-pointer rounded-full border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2",
            checked
              ? accentConfig.activeTrack
              : "border-slate-300 bg-slate-200/90 hover:bg-slate-300",
            accentConfig.focusRing,
            disabled && "cursor-not-allowed"
          )}
        >
          <span
            className={cn(
              "absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full transition-transform duration-200 ease-out",
              checked
                ? accentConfig.activeKnob
                : "translate-x-0 bg-white shadow-xs border border-slate-300"
            )}
          />
        </button>
      </div>
    </div>
  );
}
export const SlideOnOffToggle = memo(SlideOnOffToggleInner);

function StructureSchemaMapInner({ params }: { params: EntryFilterParams }) {
  const nodes = [
    { label: "CHoCH", x: 48, y: 24, active: params.entry_choch },
    { label: "BOS 1", x: 104, y: 20, active: params.entry_bos },
    { label: "BOS 2", x: 160, y: 20, active: params.entry_bos_cycle_2_plus && (params.max_bos_cycle === 0 || params.max_bos_cycle >= 2) },
    { label: "BOS 3+", x: 216, y: 20, active: params.entry_bos_cycle_2_plus && (params.max_bos_cycle === 0 || params.max_bos_cycle >= 3) },
  ];

  return (
    <div className="relative h-28 overflow-hidden rounded-lg border border-blue-200/80 bg-[#F0F6FF]/90">
      <div className="absolute inset-x-0 bottom-0 h-16 opacity-50 [background-image:linear-gradient(rgba(30,41,59,.55)_1px,transparent_1px),linear-gradient(90deg,rgba(30,41,59,.55)_1px,transparent_1px)] [background-size:28px_16px] [transform:perspective(180px)_rotateX(58deg)] [transform-origin:bottom]" />
      <svg viewBox="0 0 320 82" className="absolute left-1/2 top-3 h-[74px] w-[290px] -translate-x-1/2" aria-hidden="true">
        <path d="M20 58 L48 24 L76 48 L104 20 L132 46 L160 20 L188 46 L216 20 L244 46 L272 20" fill="none" stroke="rgb(51 65 85)" strokeWidth="1.5" />
        {nodes.map((node) => (
          <g key={node.label}>
            <text x={node.x} y="8" textAnchor="middle" className={cn("text-[8px] font-bold uppercase", node.active ? "fill-cyan-300" : "fill-slate-600")}>
              {node.label}
            </text>
            <circle cx={node.x} cy={node.y} r="4" className={node.active ? "fill-cyan-400" : "fill-slate-700"} />
            {node.active && <circle cx={node.x} cy={node.y} r="7" fill="none" stroke="rgb(34 211 238 / .22)" strokeWidth="3" />}
          </g>
        ))}
      </svg>
    </div>
  );
}
export const StructureSchemaMap = memo(StructureSchemaMapInner);

function StrategyTooltipInner({ fungsi, contoh }: StrategyTooltipProps) {
  return (
    <div className="group relative inline-block ml-1.5 align-middle cursor-help">
      <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-[#BFDBFE] text-[10px] text-slate-500 font-bold border border-blue-300/75 hover:bg-slate-700 hover:text-cyan-400 transition-colors">
        ?
      </span>
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3 hidden group-hover:block bg-white/95 border border-blue-200 rounded-xl text-[11px] text-slate-600 shadow-2xl backdrop-blur-md z-30 transition-all pointer-events-none">
        <div className="font-bold text-cyan-400 mb-1">Fungsi:</div>
        <div className="mb-2 leading-relaxed text-slate-800">{fungsi}</div>
        <div className="font-bold text-purple-400 mb-0.5">Contoh:</div>
        <div className="leading-relaxed text-slate-500">{contoh}</div>
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-950/95" />
      </div>
    </div>
  );
}
export const StrategyTooltip = memo(StrategyTooltipInner);

function CustomSelectInner<T extends string | number>({
  value,
  onChange,
  options,
  getLabel,
  accent = "blue",
  className,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const c = (accent && SELECT_ACCENTS[accent]) || SELECT_ACCENTS.blue;

  return (
    <div ref={containerRef} className={cn("relative select-none z-[100] group", className)}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "inline-flex items-center gap-1.5 px-2.5 py-1.5 border rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap outline-none shadow-sm",
          className ? "w-full justify-between" : ""
        )}
        style={{
          backgroundColor: c.bg,
          borderColor: c.border,
          color: c.text,
          boxShadow: `0 1px 4px ${c.shadow}`,
        }}
      >
        <span>{getLabel(value)}</span>
        <ChevronDown size={12} className={cn("transition-transform duration-200", isOpen && "rotate-180")} style={{ color: c.text }} />
      </button>

      {isOpen && (
        <div
          className="absolute top-[calc(100%+6px)] right-0 min-w-[140px] bg-white border border-slate-200/90 rounded-[10px] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.15)] z-[110]"
        >
          {options.map((opt) => {
            const active = opt === value;
            return (
              <div
                key={opt}
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                className={cn(
                  "px-2.5 py-2 rounded-md border border-transparent text-xs transition-all cursor-pointer",
                  active ? "font-semibold" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
                style={
                  active
                    ? {
                      backgroundColor: c.bg,
                      borderColor: c.border,
                      color: c.text,
                      boxShadow: `0 1px 4px ${c.shadow}`,
                    }
                    : undefined
                }
              >
                {getLabel(opt)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
export const CustomSelect = memo(CustomSelectInner) as typeof CustomSelectInner;
