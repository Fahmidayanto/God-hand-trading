import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMt5Symbol, type Mt5Symbol } from "../useMt5Symbol";

interface InstrumentOption {
  value: Mt5Symbol;
  ticker: string;
  name: string;
  category: string;
  dotColor: string;
  badgeBg: string;
  badgeText: string;
}

const INSTRUMENT_OPTIONS: ReadonlyArray<InstrumentOption> = [
  {
    value: "XAUUSD",
    ticker: "XAUUSD",
    name: "Gold Spot",
    category: "Metal",
    dotColor: "#d97706",
    badgeBg: "rgba(217, 119, 6, 0.12)",
    badgeText: "#b45309",
  },
  {
    value: "EURUSD",
    ticker: "EURUSD",
    name: "Euro / US Dollar",
    category: "Forex",
    dotColor: "#2563eb",
    badgeBg: "rgba(37, 99, 235, 0.12)",
    badgeText: "#1d4ed8",
  },
];

const DROPDOWN_EASE = [0.22, 1, 0.36, 1] as const;

interface InstrumentSelectorProps {
  className?: string;
  align?: "left" | "right";
  fullWidth?: boolean;
  compact?: boolean;
}

export default function InstrumentSelector({
  className,
  align = "right",
  fullWidth = false,
  compact = false,
}: InstrumentSelectorProps) {
  const { symbol, setSymbol } = useMt5Symbol();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, INSTRUMENT_OPTIONS.findIndex((o) => o.value === symbol))
  );
  const containerRef = useRef<HTMLDivElement>(null);

  const selected =
    INSTRUMENT_OPTIONS.find((o) => o.value === symbol) ?? INSTRUMENT_OPTIONS[0];

  useEffect(() => {
    const idx = INSTRUMENT_OPTIONS.findIndex((o) => o.value === symbol);
    if (idx >= 0) setActiveIndex(idx);
  }, [symbol]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleSelect = (val: Mt5Symbol) => {
    setSymbol(val);
    setOpen(false);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const delta = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex(
        (prev) => (prev + delta + INSTRUMENT_OPTIONS.length) % INSTRUMENT_OPTIONS.length
      );
    } else if (e.key === "Enter" || e.key === " ") {
      if (open) {
        e.preventDefault();
        handleSelect(INSTRUMENT_OPTIONS[activeIndex].value);
      }
    }
  };

  return (
    <div ref={containerRef} className={cn("relative inline-flex items-center", fullWidth && "w-full", className)}>
      <motion.button
        type="button"
        data-testid="instrument-select"
        aria-label="Pilih Instrumen"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
        whileHover={{ y: -1 }}
        whileTap={{ scale: 0.985 }}
        transition={{ type: "spring", stiffness: 460, damping: 30 }}
        className={cn(
          "group inline-flex items-center gap-2.5 rounded-xl text-left cursor-pointer",
          fullWidth ? "w-full justify-between px-3.5 py-2.5" : "px-3 py-1.5",
          "bg-white/92 hover:bg-white border border-blue-200/90 hover:border-blue-400/80",
          "shadow-[0_4px_14px_-4px_rgba(37,99,235,0.16),0_1px_2px_rgba(15,23,42,0.04)]",
          "hover:shadow-[0_8px_20px_-6px_rgba(37,99,235,0.24)]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/45 focus-visible:ring-offset-1",
          "transition-colors duration-150"
        )}
      >
        <span className="inline-flex items-center gap-2.5 min-w-0">
          <span
            className="h-2 w-2 rounded-full flex-shrink-0"
            style={{
              backgroundColor: selected.dotColor,
              boxShadow: `0 0 0 3px ${selected.badgeBg}`,
            }}
            aria-hidden="true"
          />
          <span className="flex items-baseline gap-1.5 leading-none truncate">
            <span className="text-xs font-bold tracking-tight text-slate-900">
              {selected.ticker}
            </span>
            {!compact && (
              <span className="hidden sm:inline text-[11px] font-medium text-slate-500 truncate">
                {selected.name}
              </span>
            )}
          </span>
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2, ease: DROPDOWN_EASE }}
          className="ml-0.5 text-slate-500 group-hover:text-blue-600 flex items-center flex-shrink-0"
        >
          <ChevronDown size={14} strokeWidth={2.2} aria-hidden="true" />
        </motion.span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="instrument-menu"
            role="listbox"
            aria-label="Daftar Instrumen"
            initial={{ opacity: 0, y: -6, scale: 0.97, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -4, scale: 0.98, filter: "blur(3px)" }}
            transition={{ duration: 0.18, ease: DROPDOWN_EASE }}
            className={cn(
              "absolute top-[calc(100%+8px)] z-50 w-56",
              align === "left" ? "left-0 origin-top-left" : "right-0 origin-top-right",
              "rounded-2xl border border-blue-200/85 bg-white/96 p-1.5 backdrop-blur-xl",
              "shadow-[0_18px_40px_-12px_rgba(15,23,42,0.18),0_4px_12px_-4px_rgba(37,99,235,0.12)]"
            )}
          >
            <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Instrumen Pasar
            </div>
            <div className="flex flex-col gap-0.5">
              {INSTRUMENT_OPTIONS.map((opt, idx) => {
                const isSelected = opt.value === symbol;
                const isHighlighted = idx === activeIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(opt.value)}
                    className={cn(
                      "relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left cursor-pointer",
                      "transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40",
                      isHighlighted && !isSelected ? "bg-slate-100/80" : ""
                    )}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="mt5-instrument-active-pill"
                        transition={{ type: "spring", stiffness: 500, damping: 36 }}
                        className="absolute inset-0 rounded-xl bg-blue-50/95 border border-blue-200/80"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full flex-shrink-0"
                        style={{
                          backgroundColor: opt.dotColor,
                          boxShadow: `0 0 0 3px ${opt.badgeBg}`,
                        }}
                        aria-hidden="true"
                      />
                      <span className="flex flex-col min-w-0">
                        <span className="text-xs font-bold tracking-tight text-slate-900 leading-tight">
                          {opt.ticker}
                        </span>
                        <span className="text-[11px] font-medium text-slate-500 truncate leading-tight mt-0.5">
                          {opt.name}
                        </span>
                      </span>
                    </span>
                    <span className="relative z-10 flex items-center gap-1.5 flex-shrink-0">
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: opt.badgeBg,
                          color: opt.badgeText,
                        }}
                      >
                        {opt.category}
                      </span>
                      {isSelected && (
                        <motion.span
                          initial={{ scale: 0.6, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: 0.14, ease: DROPDOWN_EASE }}
                          className="text-blue-600 flex items-center"
                        >
                          <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                        </motion.span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
