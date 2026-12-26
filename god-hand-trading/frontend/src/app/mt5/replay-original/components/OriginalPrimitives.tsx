import { memo, useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { SELECT_ACCENTS } from "../constants";
import type { EntryFilterParams, StrategyTooltipProps } from "../types";

interface EntryToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  disabledReason?: string;
}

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
          "relative h-5 w-9 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70",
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
        {contoh ? (
          <>
            <div className="font-bold text-purple-400 mb-0.5">Contoh:</div>
            <div className="leading-relaxed text-slate-500">{contoh}</div>
          </>
        ) : null}
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-950/95" />
      </div>
    </div>
  );
}
export const StrategyTooltip = memo(StrategyTooltipInner);

interface CustomSelectProps<T> {
  value: T;
  onChange: (val: T) => void;
  options: T[];
  getLabel: (val: T) => string;
  accent?: keyof typeof SELECT_ACCENTS;
  className?: string;
}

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
                className="px-2.5 py-2 rounded-md border border-transparent text-xs transition-all cursor-pointer text-[var(--text-secondary,#cbd5e1)] hover:bg-[var(--bg-elevated,rgba(255,255,255,0.05))] hover:text-white"
                style={
                  active
                    ? {
                      backgroundColor: c.bg,
                      borderColor: c.border,
                      color: c.text,
                      boxShadow: `0 0 12px ${c.shadow}`,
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
